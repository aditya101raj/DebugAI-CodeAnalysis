const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000";

export async function analyzeCode(code, expectedBehavior, language, explanationLevel) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, expected_behavior: expectedBehavior, language, explanation_level: explanationLevel }),
    });
  } catch {
    throw new Error("Can't reach the DebugAI backend. Check that it is running and try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "The request could not be completed. Please try again.");
  return data;
}

export async function askFollowUp({ code, language, question, analysisSummary, explanationLevel, conversation }) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/follow-up`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        language,
        question,
        analysis_summary: analysisSummary,
        explanation_level: explanationLevel,
        conversation,
      }),
    });
  } catch {
    throw new Error("Can't reach the DebugAI backend. Check that it is running and try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "The question could not be completed. Please try again.");
  return data;
}
