import { useState } from "react";

export default function AnalysisResult({ result, error }) {
  const [copied, setCopied] = useState(false);

  if (!result && !error) {
    return (
      <section className="panel result-panel empty-result">
        <span className="eyebrow">OUTPUT / 02</span>
        <div className="empty-mark" aria-hidden="true">⌁</div>
        <h2>Waiting for input<span className="green-dot">.</span></h2>
        <p>Your analysis will appear here. Submit a Python snippet to begin.</p>
        <div className="result-foot"><span className="status-indicator" /> READY FOR ANALYSIS</div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="panel result-panel">
        <span className="eyebrow">OUTPUT / 02</span>
        <div className="status-title error-title"><span>!</span> Analysis unavailable</div>
        <p className="result-summary">{error}</p>
        <div className="result-foot error-foot"><span className="status-indicator" /> REQUEST FAILED</div>
      </section>
    );
  }

  const isSyntax = result.status === "syntax_error";
  const isFound = result.status === "issues_found";
  const isUnavailable = result.status === "ai_unavailable";
  const issues = Array.isArray(result.issues) ? result.issues : [];
  const label = isSyntax ? "SYNTAX ERROR" : isFound ? "POTENTIAL LOGIC ISSUE" :
    isUnavailable ? "AI UNAVAILABLE" : "NO DEFINITE ISSUE";

  async function copyFix(fix) {
    try {
      await navigator.clipboard.writeText(fix);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="panel result-panel">
      <span className="eyebrow">OUTPUT / 02</span>
      <div className={`status-title ${isSyntax || isFound || isUnavailable ? "error-title" : "success-title"}`}>
        <span>{isSyntax || isFound || isUnavailable ? "!" : "✓"}</span>
        {label}
      </div>
      <p className="result-summary">{result.message || "Analysis complete."}</p>

      {issues.map((issue, index) => (
        <article className="issue-card" key={`${issue.type}-${issue.line}-${index}`}>
          <div className="issue-meta">
            <span>{issue.type === "syntax" ? "PARSER" : "AI REVIEW"}</span>
            {issue.line ? <span>LINE {issue.line}</span> : null}
          </div>
          <p>{issue.description}</p>
          {issue.suggested_fix && (
            <div className="fix-block">
              <div className="fix-heading"><span>SUGGESTED FIX</span>
                <button onClick={() => copyFix(issue.suggested_fix)} className="copy-button">
                  {copied ? "COPIED ✓" : "COPY ↗"}
                </button>
              </div>
              <pre><code>{issue.suggested_fix}</code></pre>
            </div>
          )}
        </article>
      ))}

      {isSyntax && <p className="disclaimer">Fix the syntax error and analyze again. AI analysis was skipped.</p>}
      {!isSyntax && !isUnavailable && (
        <p className="disclaimer">AI findings are suggestions, not guarantees. Review any fix before using it.</p>
      )}
      <div className={`result-foot ${isSyntax || isFound || isUnavailable ? "error-foot" : ""}`}>
        <span className="status-indicator" />
        {isSyntax ? "SYNTAX CHECK COMPLETE" : isUnavailable ? "AI SERVICE UNAVAILABLE" : "ANALYSIS COMPLETE"}
      </div>
    </section>
  );
}