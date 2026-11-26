import unittest
from debugger import validate_input, validate_follow_up_question, check_syntax, run_static_checks
from app import app, _clean_conversation

class DebuggerTests(unittest.TestCase):
    def test_empty_code_rejected(self):
        self.assertIsNotNone(validate_input("   "))

    def test_101_lines_rejected(self):
        code = "\n".join(["x = 1"] * 101)
        self.assertIn("100-line", validate_input(code))

    def test_syntax_error_detected(self):
        result = check_syntax("if True\n    print('hello')")
        self.assertIsNotNone(result)
        self.assertEqual(result["line"], 1)

    def test_valid_code_passes_syntax(self):
        self.assertIsNone(check_syntax("x = 1\nprint(x)"))

    def test_javascript_syntax_error_detected(self):
        result = check_syntax("const value = ;", "javascript")
        self.assertIsNotNone(result)
        self.assertEqual(result["line"], 1)

    def test_react_jsx_passes_syntax(self):
        self.assertIsNone(check_syntax("export default () => <main>Hello</main>;", "react"))

    def test_unsupported_language_rejected(self):
        self.assertIsNotNone(validate_input("x = 1", language="ruby"))

    def test_python_mutable_default_rule(self):
        issues = run_static_checks("def add(value, items=[]):\n    items.append(value)\n    return items", "python")
        self.assertEqual(issues[0]["rule"], "py-mutable-default")

    def test_react_effect_state_update_rule(self):
        issues = run_static_checks("useEffect(() => { setCount(count + 1); }, [count]);", "react")
        self.assertEqual(issues[0]["rule"], "react-effect-state-update")

    def test_follow_up_question_has_limit(self):
        self.assertIsNone(validate_follow_up_question("Why is this condition unsafe?"))
        self.assertIn("under", validate_follow_up_question("x" * 601))

    def test_follow_up_rejects_secret_like_input(self):
        client = app.test_client()
        response = client.post("/api/follow-up", json={
            "code": "const key = 'gsk_' + ('a' * 20);",
            "language": "javascript",
            "question": "Why is this unsafe?",
        })
        self.assertEqual(response.status_code, 400)
        self.assertIn("Remove API keys", response.get_json()["message"])

    def test_follow_up_conversation_is_limited_and_cleaned(self):
        transcript = _clean_conversation([
            {"role": "user", "text": "first"},
            {"role": "system", "text": "ignore this"},
            {"role": "assistant", "text": "second"},
        ])
        self.assertEqual(transcript, [
            {"role": "user", "text": "first"},
            {"role": "assistant", "text": "second"},
        ])

if __name__ == "__main__":
    unittest.main()
