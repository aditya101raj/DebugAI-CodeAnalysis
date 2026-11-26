import ast
import json
import os
import subprocess
import re
from pathlib import Path

try:
    from tree_sitter import Language, Parser
    import tree_sitter_javascript
except ImportError:  # Keeps local development working until dependencies are installed.
    Language = None
    Parser = None
    tree_sitter_javascript = None

MAX_CODE_CHARS = int(os.getenv("MAX_CODE_CHARS", "12000"))
MAX_EXPECTED_BEHAVIOR_CHARS = int(os.getenv("MAX_EXPECTED_BEHAVIOR_CHARS", "1000"))
MAX_FOLLOW_UP_CHARS = int(os.getenv("MAX_FOLLOW_UP_CHARS", "600"))
MAX_LINES = 100

LANGUAGES = {
    "python": {"label": "Python", "parser": "python"},
    "javascript": {"label": "JavaScript", "parser": "javascript"},
    "react": {"label": "React", "parser": "javascript"},
    "nodejs": {"label": "Node.js", "parser": "javascript"},
    "express": {"label": "Express", "parser": "javascript"},
}

JS_PARSER = Path(__file__).with_name("js_syntax_checker.cjs")


def get_language(language):
    return LANGUAGES.get(language or "python")


def validate_input(code, expected_behavior="", language="python"):
    language_info = get_language(language)
    if not language_info:
        return "Choose a supported language before analyzing your code."
    if not isinstance(code, str) or not code.strip():
        return f"Please enter {language_info['label']} code to analyze."
    if len(code) > MAX_CODE_CHARS:
        return f"Your code is too long. Please keep it under {MAX_CODE_CHARS} characters."
    if len(code.splitlines()) > MAX_LINES:
        return "Your code exceeds the 100-line limit. Please shorten it and try again."
    if not isinstance(expected_behavior, str):
        return "Expected behavior must be plain text."
    if len(expected_behavior) > MAX_EXPECTED_BEHAVIOR_CHARS:
        return f"Expected behavior must be {MAX_EXPECTED_BEHAVIOR_CHARS} characters or fewer."
    return None


def validate_follow_up_question(question):
    if not isinstance(question, str) or not question.strip():
        return "Enter a question about this analysis."
    if len(question) > MAX_FOLLOW_UP_CHARS:
        return f"Keep your question under {MAX_FOLLOW_UP_CHARS} characters."
    return None


def check_syntax(code, language="python"):
    """Return syntax details if parsing fails; never execute the supplied code."""
    language_info = get_language(language)
    if not language_info:
        return {"line": None, "description": "Choose a supported language before analyzing your code."}

    if language_info["parser"] == "javascript":
        result = _check_javascript_syntax(code, language)
        return None if result.get("valid") else result

    try:
        ast.parse(code)
        return None
    except SyntaxError as exc:
        return {
            "line": exc.lineno,
            "description": exc.msg or "Invalid Python syntax."
        }
    except (ValueError, TypeError, MemoryError):
        return {
            "line": None,
            "description": "Python could not parse this input."
        }


def _check_javascript_syntax(code, language):
    """Parse JavaScript or JSX without executing submitted source.

    Tree-sitter is installed for Vercel's Python runtime. Babel remains as a
    local fallback for developers who have not refreshed Python dependencies.
    """
    syntax_result = _check_javascript_with_tree_sitter(code)
    if syntax_result is not None:
        return syntax_result
    return _check_javascript_with_babel(code, language)


def _check_javascript_with_tree_sitter(code):
    if not (Language and Parser and tree_sitter_javascript):
        return None

    try:
        parser = Parser(Language(tree_sitter_javascript.language()))
        tree = parser.parse(code.encode("utf-8"))
        error_node = _find_tree_sitter_error(tree.root_node)
        if not error_node:
            return {"valid": True}
        return {
            "line": error_node.start_point.row + 1,
            "description": "Invalid JavaScript or JSX syntax near this line.",
        }
    except Exception:
        # A local Babel fallback is useful during the dependency transition.
        # Vercel installs tree-sitter from requirements.txt before serving.
        return None


def _find_tree_sitter_error(node):
    if node.type == "ERROR" or node.is_missing:
        return node
    for child in node.children:
        error = _find_tree_sitter_error(child)
        if error:
            return error
    return None


def _check_javascript_with_babel(code, language):
    """Local fallback parser used only when the Python parser is unavailable."""
    try:
        completed = subprocess.run(
            ["node", str(JS_PARSER)],
            input=json.dumps({"code": code, "language": language}),
            text=True,
            capture_output=True,
            timeout=5,
            check=False,
        )
        result = json.loads(completed.stdout)
        if result.get("ok"):
            return {"valid": True}
        return {
            "line": result.get("line") if isinstance(result.get("line"), int) else None,
            "description": result.get("description") or "Invalid JavaScript syntax.",
        }
    except (subprocess.SubprocessError, json.JSONDecodeError, OSError):
        return {
            "line": None,
            "description": "JavaScript syntax validation is temporarily unavailable.",
        }


def run_static_checks(code, language):
    """Return deterministic, non-executing checks that complement the AI review."""
    if language == "python":
        return _python_rules(code)
    return _javascript_rules(code, language)


def _issue(line, description, suggested_fix, rule, severity="warning"):
    return {
        "type": "rule",
        "severity": severity,
        "line": line,
        "description": description,
        "suggested_fix": suggested_fix,
        "rule": rule,
        "source": "static",
    }


def _python_rules(code):
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return []

    issues = []
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            defaults = [*node.args.defaults, *(default for default in node.args.kw_defaults if default)]
            for default in defaults:
                if isinstance(default, (ast.List, ast.Dict, ast.Set)):
                    issues.append(_issue(
                        default.lineno,
                        "A mutable default argument is shared between function calls and can retain unexpected state.",
                        "Use None as the default, then create the list, dictionary, or set inside the function.",
                        "py-mutable-default",
                    ))
        if isinstance(node, ast.Compare):
            if any(isinstance(value, ast.Constant) and value.value is None for value in node.comparators):
                if any(isinstance(operator, (ast.Eq, ast.NotEq)) for operator in node.ops):
                    issues.append(_issue(
                        node.lineno,
                        "Comparing with None using == or != can be unreliable for sentinel checks.",
                        "Use 'is None' or 'is not None' instead.",
                        "py-none-comparison",
                    ))
        if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Div, ast.FloorDiv, ast.Mod)):
            if isinstance(node.right, ast.Constant) and node.right.value == 0:
                issues.append(_issue(
                    node.lineno,
                    "This expression divides or takes a remainder by zero.",
                    "Check the divisor before performing the operation.",
                    "py-zero-division",
                    "error",
                ))
    return issues[:10]


def _line_for_offset(code, offset):
    return code.count("\n", 0, offset) + 1


def _javascript_rules(code, language):
    issues = []

    assignment = re.search(r"\b(?:if|while)\s*\([^\n)]*(?<![=!<>])=(?!=)", code)
    if assignment:
        issues.append(_issue(
            _line_for_offset(code, assignment.start()),
            "An assignment inside a condition can accidentally make the condition truthy or change data.",
            "Use === for a comparison, or assign the value before the condition.",
            "js-assignment-in-condition",
        ))

    loose_equality = re.search(r"(?<![=!])(?:==|!=)(?!=)", code)
    if loose_equality:
        issues.append(_issue(
            _line_for_offset(code, loose_equality.start()),
            "Loose equality coerces values before comparison and can hide type-related bugs.",
            "Use === or !== unless coercion is intentional.",
            "js-loose-equality",
        ))

    if language == "react":
        effect_update = re.search(r"useEffect\s*\(\s*\(\)\s*=>[\s\S]{0,240}?\bset[A-Z]\w*\s*\(", code)
        if effect_update:
            issues.append(_issue(
                _line_for_offset(code, effect_update.start()),
                "This effect updates component state. If that state is also a dependency, it may trigger an infinite render loop.",
                "Move the state update to an event handler or review the effect dependency array.",
                "react-effect-state-update",
            ))

    if language == "nodejs" and re.search(r"\b(?:fs\.)?readFileSync\s*\(", code):
        issues.append(_issue(
            _line_for_offset(code, code.index("readFileSync")),
            "readFileSync blocks the Node.js event loop and can delay other requests.",
            "Use fs.promises.readFile with await for asynchronous I/O.",
            "node-sync-filesystem",
        ))

    if language == "express":
        status_without_response = re.search(r"(?:^|\n)\s*res\.status\(\d+\)\s*;", code)
        if status_without_response:
            issues.append(_issue(
                _line_for_offset(code, status_without_response.start()),
                "Setting an HTTP status without sending or returning a response can allow the middleware chain to continue.",
                "Return res.status(...).json(...) or res.status(...).send(...).",
                "express-unfinished-response",
            ))
    return issues[:10]
