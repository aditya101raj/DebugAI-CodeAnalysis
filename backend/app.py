import os
import re
import time
from collections import defaultdict, deque
from flask import Flask, jsonify, request
from flask_cors import CORS
from dotenv import load_dotenv

from debugger import validate_input, validate_follow_up_question, check_syntax, get_language, run_static_checks
from ai_analyzer import analyze_logic, answer_follow_up, AIAnalysisError

load_dotenv()

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 256 * 1024  # hard request-body ceiling

FOLLOW_UP_WINDOW_SECONDS = 60
MAX_FOLLOW_UPS_PER_WINDOW = 8
follow_up_requests = defaultdict(deque)


def _follow_up_rate_limit(ip_address):
    """Small in-memory limit for local use and warm serverless instances."""
    now = time.monotonic()
    requests = follow_up_requests[ip_address]
    while requests and now - requests[0] >= FOLLOW_UP_WINDOW_SECONDS:
        requests.popleft()
    if len(requests) >= MAX_FOLLOW_UPS_PER_WINDOW:
        return max(1, int(FOLLOW_UP_WINDOW_SECONDS - (now - requests[0])))
    requests.append(now)
    return None


def _contains_likely_secret(value):
    if not isinstance(value, str):
        return False
    patterns = (
        r"\b(?:gsk|sk|pk)_[A-Za-z0-9_-]{16,}\b",
        r"\bAKIA[0-9A-Z]{16}\b",
        r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----",
    )
    return any(re.search(pattern, value) for pattern in patterns)


def _clean_conversation(value):
    """Keep only a small, safe transcript of this browser session."""
    if not isinstance(value, list):
        return []
    clean_messages = []
    for message in value[-6:]:
        if not isinstance(message, dict):
            continue
        role = message.get("role")
        text = message.get("text")
        if role not in {"user", "assistant"} or not isinstance(text, str):
            continue
        clean_messages.append({"role": role, "text": text[:1000]})
    return clean_messages

frontend_origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173,http://127.0.0.1:5173")
CORS(app, resources={r"/api/*": {"origins": [origin.strip() for origin in frontend_origin.split(",")]}})


@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "service": "DebugAI API"}), 200


@app.post("/api/analyze")
def analyze():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({
            "status": "invalid_input",
            "message": "Please send a valid JSON request."
        }), 400

    code = payload.get("code")
    expected_behavior = payload.get("expected_behavior", "")
    language = payload.get("language", "python")
    explanation_level = payload.get("explanation_level", "noob")

    error = validate_input(code, expected_behavior, language)
    if error:
        return jsonify({"status": "invalid_input", "message": error}), 400

    syntax_error = check_syntax(code, language)
    if syntax_error:
        language_info = get_language(language)
        return jsonify({
            "status": "syntax_error",
            "language": language,
            "message": f"{language_info['label']} syntax error detected.",
            "issues": [{
                "type": "syntax",
                "line": syntax_error["line"],
                "description": syntax_error["description"],
                "suggested_fix": None
            }]
        }), 200

    static_issues = run_static_checks(code, language)

    try:
        result = analyze_logic(code, expected_behavior, language, explanation_level)
        if static_issues:
            result["status"] = "issues_found"
            result["issues"] = static_issues + result.get("issues", [])
            result["message"] = f"{len(static_issues)} deterministic check(s) found. {result.get('message', '')}".strip()
        result["language"] = language
        return jsonify(result), 200
    except AIAnalysisError:
        app.logger.exception("AI analysis failed")
        if static_issues:
            return jsonify({
                "status": "issues_found",
                "language": language,
                "message": "Static checks found potential issues. AI analysis is temporarily unavailable.",
                "issues": static_issues,
                "ai_unavailable": True,
            }), 200
        return jsonify({
            "status": "ai_unavailable",
            "message": "AI analysis is temporarily unavailable. Please try again later."
        }), 503
    except Exception:
        app.logger.exception("Unexpected analysis error")
        return jsonify({
            "status": "server_error",
            "message": "Something went wrong while analyzing your code. Please try again."
        }), 500


@app.post("/api/follow-up")
def follow_up():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"message": "Please send a valid JSON request."}), 400

    code = payload.get("code")
    language = payload.get("language", "python")
    question = payload.get("question")
    explanation_level = payload.get("explanation_level", "noob")
    input_error = validate_input(code, language=language)
    question_error = validate_follow_up_question(question)
    if input_error or question_error:
        return jsonify({"message": input_error or question_error}), 400
    if _contains_likely_secret(code) or _contains_likely_secret(question):
        return jsonify({"message": "Remove API keys, passwords, or private keys before using Ask DebugAI."}), 400

    retry_after = _follow_up_rate_limit(request.remote_addr or "unknown")
    if retry_after:
        return jsonify({
            "message": f"Ask DebugAI is limited to {MAX_FOLLOW_UPS_PER_WINDOW} questions per minute. Try again in {retry_after} seconds."
        }), 429

    try:
        answer = answer_follow_up(
            code=code,
            question=question.strip(),
            analysis_summary=payload.get("analysis_summary", ""),
            conversation=_clean_conversation(payload.get("conversation")),
            language=language,
            explanation_level=explanation_level,
        )
        return jsonify({"answer": answer}), 200
    except AIAnalysisError:
        app.logger.exception("AI follow-up failed")
        return jsonify({"message": "AI follow-up is temporarily unavailable. Please try again later."}), 503


@app.errorhandler(413)
def request_too_large(_error):
    return jsonify({
        "status": "invalid_input",
        "message": "Your request is too large. Please shorten the code and try again."
    }), 413


if __name__ == "__main__":
    # Debug mode is for local development only. Use a production WSGI server when deployed.
    app.run(host="127.0.0.1", port=5000, debug=True)
