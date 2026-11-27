import { useEffect, useRef, useState } from "react";
import { analyzeCode, askFollowUp } from "./services/api.js";

const LANGUAGES = [
  {
    id: "python", label: "Python", filename: "main.py", dialect: "Python 3.12",
    expected: "Calculate price multiplied by quantity.",
    sample: "def calculate_total(price, quantity):\n    total = price + quantity\n    return total",
  },
  {
    id: "javascript", label: "JavaScript", filename: "app.js", dialect: "ES2024",
    expected: "Return true only when the user has the admin role.",
    sample: "function canAccess(user) {\n  const hasAccess = user.role = 'admin';\n  return hasAccess;\n}",
  },
  {
    id: "react", label: "React", filename: "App.jsx", dialect: "React / JSX",
    expected: "Update the document title when the count changes.",
    sample: "import { useEffect, useState } from 'react';\n\nexport default function Counter() {\n  const [count, setCount] = useState(0);\n  useEffect(() => setCount(count + 1), [count]);\n  return <button>{count}</button>;\n}",
  },
  {
    id: "nodejs", label: "Node.js", filename: "server.js", dialect: "Node.js 22",
    expected: "Read and parse configuration asynchronously.",
    sample: "const fs = require('fs');\n\nasync function loadSettings(path) {\n  const data = fs.readFileSync(path);\n  return JSON.parse(data);\n}",
  },
  {
    id: "express", label: "Express", filename: "routes.js", dialect: "Express.js",
    expected: "Stop unauthenticated requests before they reach the next middleware.",
    sample: "app.use((req, res, next) => {\n  if (!req.headers.authorization) {\n    res.status(401);\n  }\n  next();\n});",
  },
];

const HISTORY_KEY = "debugai-v2-history";

function lineCount(value) {
  return value ? value.split("\n").length : 0;
}

function getResultTone(result) {
  if (!result) return "ready";
  if (result.status === "syntax_error" || result.status === "issues_found") return "warning";
  if (result.status === "ai_unavailable" || result.status === "server_error") return "error";
  return "success";
}

function isAcknowledgement(message) {
  return /^(?:ok(?:ay)?|got it|understood|thanks|thank you|cool|great)[.!\s]*$/i.test(message);
}

export default function App() {
  const [language, setLanguage] = useState("python");
  const [code, setCode] = useState("");
  const [expectedBehavior, setExpectedBehavior] = useState("");
  const [result, setResult] = useState(null);
  const [activeTab, setActiveTab] = useState("analysis");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [explanationLevel, setExplanationLevel] = useState("noob");
  const [history, setHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch { return []; }
  });
  const [historyOpen, setHistoryOpen] = useState(false);
  const [followUps, setFollowUps] = useState([]);
  const [followUpQuestion, setFollowUpQuestion] = useState("");
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const idleTimer = useRef(null);
  const codeInputRef = useRef(null);

  const selectedLanguage = LANGUAGES.find((item) => item.id === language);
  const lines = lineCount(code);
  const syntaxIssue = result?.issues?.find((issue) => issue.type === "syntax");
  const suggestedFix = result?.issues?.find((issue) => issue.suggested_fix)?.suggested_fix;

  useEffect(() => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  }, [history]);

  function changeLanguage(nextLanguage) {
    setLanguage(nextLanguage);
    setResult(null);
    setActiveTab("analysis");
    setNotice("");
    setFollowUps([]);
  }

  function loadSample() {
    setCode(selectedLanguage.sample);
    setExpectedBehavior(selectedLanguage.expected);
    setResult(null);
    setActiveTab("analysis");
    setNotice(`${selectedLanguage.label} example loaded.`);
    setFollowUps([]);
  }

  function loadSampleFor(item) {
    setLanguage(item.id);
    setCode(item.sample);
    setExpectedBehavior(item.expected);
    setResult(null);
    setActiveTab("analysis");
    setNotice(`${item.label} example loaded.`);
    setFollowUps([]);
  }

  function saveAnalysis(analysis) {
    const record = { id: Date.now(), language, code, expectedBehavior, result: analysis, createdAt: new Date().toISOString() };
    setHistory((current) => [record, ...current].slice(0, 8));
  }

  function loadHistoryItem(item) {
    setLanguage(item.language);
    setCode(item.code);
    setExpectedBehavior(item.expectedBehavior || "");
    setResult(item.result);
    setActiveTab(item.result?.status === "syntax_error" ? "syntax" : "analysis");
    setFollowUps([]);
    setHistoryOpen(false);
  }

  function deleteHistoryItem(id) {
    setHistory((current) => current.filter((item) => item.id !== id));
  }

  function downloadReport() {
    if (!result) return;
    const escape = (value) => String(value || "").replace(/[&<>]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[character]));
    const issueRows = (result.issues || []).map((issue) => `<article><h3>${escape(issue.type === "rule" ? "STATIC CHECK" : issue.type || "ANALYSIS")} ${issue.line ? `· Line ${issue.line}` : ""}</h3><p>${escape(issue.description)}</p>${issue.rule ? `<small>Rule: ${escape(issue.rule)}</small>` : ""}${issue.suggested_fix ? `<pre>${escape(issue.suggested_fix)}</pre>` : ""}</article>`).join("") || "<p>No issues were returned.</p>";
    const report = `<!doctype html><html><head><meta charset="utf-8"><title>DebugAI report</title><style>body{font:16px Arial;color:#172019;max-width:820px;margin:48px auto;padding:0 24px}h1{color:#356f10}article{border:1px solid #d4ded4;border-radius:10px;padding:16px;margin:12px 0}h3{margin:0;color:#8a6700}pre{background:#f4f7f4;padding:14px;white-space:pre-wrap}small{color:#667366}</style></head><body><h1>DebugAI analysis report</h1><p><b>Language:</b> ${escape(selectedLanguage.label)}<br><b>Generated:</b> ${new Date().toLocaleString()}<br><b>Status:</b> ${escape(result.status)}</p><h2>Summary</h2><p>${escape(result.message)}</p><h2>Findings</h2>${issueRows}<h2>Submitted code</h2><pre>${escape(code)}</pre><h2>Expected behavior</h2><p>${escape(expectedBehavior || "Not provided")}</p></body></html>`;
    const url = URL.createObjectURL(new Blob([report], { type: "text/html" }));
    const link = document.createElement("a");
    link.href = url; link.download = `debugai-report-${Date.now()}.html`; link.click();
    URL.revokeObjectURL(url);
  }

  function formatCode() {
    if (!code.trim()) {
      setNotice("Add code before formatting it.");
      return;
    }
    setCode(code.split("\n").map((line) => line.replace(/\s+$/g, "").replace(/\t/g, "  ")).join("\n").trim());
    setNotice("Whitespace normalized.");
  }

  function clearInputs() {
    setCode("");
    setExpectedBehavior("");
    setResult(null);
    setActiveTab("analysis");
    setNotice("");
    setFollowUps([]);
    setFollowUpQuestion("");
  }

  function clearFollowUps() {
    setFollowUps([]);
    setFollowUpQuestion("");
  }

  function jumpToLine(line) {
    if (!line || !codeInputRef.current) return;
    const sourceLines = code.split("\n");
    const start = sourceLines.slice(0, line - 1).reduce((length, sourceLine) => length + sourceLine.length + 1, 0);
    const end = start + (sourceLines[line - 1]?.length || 0);
    codeInputRef.current.focus();
    codeInputRef.current.setSelectionRange(start, end);
    setNotice(`Selected line ${line} in the editor.`);
  }

  async function handleAnalyze() {
    setNotice("");
    setResult(null);
    setFollowUps([]);
    if (!code.trim()) {
      setNotice(`Enter ${selectedLanguage.label} code to analyze.`);
      return;
    }
    if (lines > 100) {
      setNotice("Your code exceeds the 100-line limit.");
      return;
    }
    setLoading(true);
    try {
      const analysis = await analyzeCode(code, expectedBehavior, language, explanationLevel);
      setResult(analysis);
      setActiveTab(analysis.status === "syntax_error" ? "syntax" : "analysis");
      saveAnalysis(analysis);
    } catch (error) {
      setResult({ status: "server_error", message: error.message, issues: [] });
    } finally {
      setLoading(false);
    }
  }

  async function handleFollowUp(event) {
    event.preventDefault();
    const question = followUpQuestion.trim();
    if (!question || !result || followUpLoading) return;
    const userMessage = { id: `${Date.now()}-user`, role: "user", text: question };
    setFollowUps((current) => [...current, userMessage]);
    setFollowUpQuestion("");
    if (isAcknowledgement(question)) {
      setFollowUps((current) => [...current, { id: `${Date.now()}-assistant`, role: "assistant", text: "Glad that helped. Ask me anything else about this analysis when you’re ready." }]);
      return;
    }
    setFollowUpLoading(true);
    try {
      const response = await askFollowUp({
        code,
        language,
        question,
        analysisSummary: result.message || "",
        explanationLevel,
        conversation: [...followUps, userMessage].slice(-6),
      });
      setFollowUps((current) => [...current, { id: `${Date.now()}-assistant`, role: "assistant", text: response.answer }]);
    } catch (error) {
      setFollowUps((current) => [...current, { id: `${Date.now()}-assistant`, role: "assistant", text: error.message, error: true }]);
    } finally {
      setFollowUpLoading(false);
    }
  }

  function startIdleSpotlight(event) {
    const root = event.currentTarget;
    const rect = root.getBoundingClientRect();
    root.style.setProperty("--spotlight-x", `${event.clientX - rect.left}px`);
    root.style.setProperty("--spotlight-y", `${event.clientY - rect.top}px`);
    root.classList.remove("spotlight-idle");
    root.classList.add("spotlight-visible");
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => root.classList.add("spotlight-idle"), 650);
  }

  function endSpotlight(event) {
    window.clearTimeout(idleTimer.current);
    event.currentTarget.classList.remove("spotlight-visible", "spotlight-idle");
  }

  async function copyFix() {
    if (!suggestedFix) return;
    try {
      await navigator.clipboard.writeText(suggestedFix);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setNotice("Could not copy the suggested fix.");
    }
  }

  return (
    <div className="app-canvas">
      <header className="site-header">
        <a className="brand" href="#top" aria-label="DebugAI home"><span className="brand-mark">&gt;_</span>Debug<span>AI</span></a>
        <div className="header-actions"><button className="history-button" onClick={() => setHistoryOpen((open) => !open)}>HISTORY <span>{history.length}</span></button><div className="system-status"><span className="status-dot" />AI ANALYSIS <span className="version-chip">V2.1</span></div></div>
      </header>

      <main id="top" className="workspace-root" onMouseMove={startIdleSpotlight} onMouseLeave={endSpotlight}>
        <div className="grid-layer" aria-hidden="true" />
        <div className="spotlight-layer" aria-hidden="true" />
        <section className="content-wrap">
          <div className="hero">
            <p className="eyebrow"><span />AI-POWERED CODE REVIEW</p>
            <h1>Find the bug. <em>Fix with confidence.</em></h1>
            <p>Analyze syntax, investigate potential logic issues, and get practical fixes without running your code.</p>
          </div>

          {historyOpen && <aside className="history-panel"><div><h2>Recent analyses</h2><button onClick={() => setHistoryOpen(false)}>CLOSE</button></div>{history.length ? history.map((item) => <article key={item.id}><button className="history-load" onClick={() => loadHistoryItem(item)}><b>{LANGUAGES.find((entry) => entry.id === item.language)?.label || item.language}</b><span>{new Date(item.createdAt).toLocaleString()}</span><p>{item.result?.message || "Analysis saved"}</p></button><button className="history-delete" onClick={() => deleteHistoryItem(item.id)} aria-label="Delete saved analysis">×</button></article>) : <p>No saved analyses yet. Your latest eight results appear here.</p>}</aside>}

          <div className="workspace-grid">
            <section className="panel input-panel">
              <div className="panel-heading">
                <div><p className="eyebrow">INPUT / 01</p><h2>Inspect your code.</h2></div>
                <div className="panel-actions">
                  <button type="button" className="small-action" onClick={formatCode}>Format</button>
                  <button type="button" className="small-action green" onClick={loadSample}>Reload Bug</button>
                </div>
              </div>

              <div className="language-tabs" role="tablist" aria-label="Choose a coding language">
                {LANGUAGES.map((item) => <button key={item.id} role="tab" aria-selected={language === item.id} className={language === item.id ? "active" : ""} onClick={() => changeLanguage(item.id)}>{item.label}</button>)}
              </div>
              <div className="mode-selector" aria-label="Explanation level"><span>EXPLANATION</span><button className={explanationLevel === "noob" ? "active" : ""} onClick={() => setExplanationLevel("noob")}>Noob</button><button className={explanationLevel === "ranker" ? "active" : ""} onClick={() => setExplanationLevel("ranker")}>Ranker</button></div>

              <label className="field-label" htmlFor="code-input">SOURCE CODE <span>{lines} / 100 LINES</span></label>
              <div className="code-editor">
                <div className="editor-bar"><span className="window-dots"><i /><i /><i /></span><span>{selectedLanguage.filename}</span><strong>{selectedLanguage.dialect}</strong></div>
                <textarea ref={codeInputRef} id="code-input" value={code} onChange={(event) => { setCode(event.target.value); if (result) setResult(null); }} placeholder={`Paste ${selectedLanguage.label} code here…`} spellCheck="false" autoCapitalize="off" autoComplete="off" />
              </div>
              <p className="helper-text">Your code is parsed and analyzed, never executed.</p>

              <label className="field-label expected-label" htmlFor="expected-behavior">EXPECTED BEHAVIOR <span>OPTIONAL</span></label>
              <textarea id="expected-behavior" className="expected-input" value={expectedBehavior} onChange={(event) => setExpectedBehavior(event.target.value)} placeholder="What should this code do?" maxLength={1000} />

              {notice && <p className="notice" role="status">{notice}</p>}
              <div className="actions">
                <button className="analyze-button" onClick={handleAnalyze} disabled={loading}>{loading ? "ANALYZING…" : "ANALYZE CODE"}<span>↗</span></button>
                <button className="clear-button" onClick={clearInputs} disabled={loading}>CLEAR</button>
              </div>
            </section>

            <section className="panel results-panel">
              <div className="panel-heading results-heading"><div><p className="eyebrow">OUTPUT / 02</p><h2>Analysis results.</h2></div><div className="result-controls">{result && <button className="report-button" onClick={downloadReport}>REPORT ↗</button>}{result && <span className={`result-chip ${getResultTone(result)}`}>{result.status === "issues_found" ? "ISSUE FOUND" : result.status === "syntax_error" ? "SYNTAX" : "COMPLETE"}</span>}</div></div>
              <div className="result-tabs" role="tablist" aria-label="Analysis categories">
                <button role="tab" aria-selected={activeTab === "analysis"} className={activeTab === "analysis" ? "active" : ""} onClick={() => setActiveTab("analysis")}>Analysis</button>
                <button role="tab" aria-selected={activeTab === "syntax"} className={activeTab === "syntax" ? "active" : ""} onClick={() => setActiveTab("syntax")}>Syntax</button>
                <button role="tab" aria-selected={activeTab === "fix"} className={activeTab === "fix" ? "active" : ""} onClick={() => setActiveTab("fix")}>Suggested Fix</button>
              </div>

              {!result ? <EmptyState onSample={loadSampleFor} /> : <ResultContent tab={activeTab} result={result} syntaxIssue={syntaxIssue} suggestedFix={suggestedFix} copied={copied} onCopy={copyFix} code={code} explanationLevel={explanationLevel} onJumpToLine={jumpToLine} followUps={followUps} followUpQuestion={followUpQuestion} onFollowUpQuestion={setFollowUpQuestion} onFollowUp={handleFollowUp} onClearFollowUps={clearFollowUps} followUpLoading={followUpLoading} />}
            </section>
          </div>
        </section>
      </main>
      <footer><p className="footer-tagline">DEBUGAI <i>•</i> CODE ANALYSIS THAT NEVER EXECUTES YOUR SOURCE</p><div className="team-credits" aria-label="DebugAI team"><article><b>⌘</b><strong>Aditya Raj</strong><span>PROJECT &amp; AI</span></article><article><b>◌</b><strong>Purva Kushwaha</strong><span>UI / UX</span></article><article><b>⌁</b><strong>Abhishek Kumar</strong><span>BACKEND / LOGIC</span></article><article><b>↗</b><strong>Amit Sharma</strong><span>TESTING / RESEARCH</span></article></div></footer>
    </div>
  );
}

function EmptyState({ onSample }) {
  return <div className="empty-state"><div className="empty-symbol">⌁</div><h3>Ready when you are.</h3><p>Select a language, paste a snippet, and run an analysis. Or start with a guided example.</p><div className="sample-cards">{LANGUAGES.slice(0, 3).map((item) => <button key={item.id} onClick={() => onSample(item)}><b>{item.label}</b><span>Try sample ↗</span></button>)}</div><div className="ready-line"><span className="status-dot" />READY FOR ANALYSIS</div></div>;
}

function getHealth(issues, status) {
  if (status === "syntax_error") return { score: 20, label: "Needs attention", tone: "critical" };
  const penalty = issues.reduce((total, issue) => total + (issue.severity === "error" ? 35 : issue.type === "logical" ? 20 : 14), 0);
  const score = Math.max(0, 100 - penalty);
  if (score >= 86) return { score, label: "Looking healthy", tone: "good" };
  if (score >= 55) return { score, label: "Review recommended", tone: "warning" };
  return { score, label: "Needs attention", tone: "critical" };
}

function ResultContent({ tab, result, syntaxIssue, suggestedFix, copied, onCopy, code, explanationLevel, onJumpToLine, followUps, followUpQuestion, onFollowUpQuestion, onFollowUp, onClearFollowUps, followUpLoading }) {
  const issues = Array.isArray(result.issues) ? result.issues : [];
  if (tab === "syntax") {
    return <div className="tab-content">{result.status === "syntax_error" ? <div className="syntax-card error"><b>SYNTAX ERROR{syntaxIssue?.line ? ` · LINE ${syntaxIssue.line}` : ""}</b><p>{syntaxIssue?.description || result.message}</p></div> : <div className="syntax-card success"><b>SYNTAX PARSING SUCCESSFUL</b><p>This snippet has no syntax errors for the selected language.</p></div>}</div>;
  }
  if (tab === "fix") {
    return <div className="tab-content">{suggestedFix ? <div className="fix-card"><div><b>COMPARE CHANGE</b><button onClick={onCopy}>{copied ? "COPIED ✓" : "COPY FIX"}</button></div><div className="diff-compare"><section><span>YOUR CODE</span><pre><code>{code}</code></pre></section><section><span>SUGGESTED CHANGE</span><pre><code>{suggestedFix}</code></pre></section></div></div> : <div className="empty-tab">A suggested fix appears here when the analysis identifies one.</div>}</div>;
  }
  if (result.status === "server_error" || result.status === "ai_unavailable") return <div className="tab-content"><div className="syntax-card error"><b>ANALYSIS UNAVAILABLE</b><p>{result.message}</p></div></div>;
  if (result.status === "syntax_error") return <div className="tab-content"><div className="syntax-card error"><b>FIX SYNTAX FIRST</b><p>{result.message} Open the Syntax tab for the parser detail.</p></div></div>;
  if (result.status === "no_definite_issue") return <div className="tab-content"><div className="syntax-card success"><b>NO DEFINITE ISSUE FOUND</b><p>{result.message || "The analysis could not confirm a logical issue from this snippet."}</p></div></div>;
  const health = getHealth(issues, result.status);
  const markerLines = [...new Set(issues.map((issue) => issue.line).filter(Boolean))];
  return <div className="tab-content"><section className="health-card"><div className={`health-ring ${health.tone}`} style={{ "--health": `${health.score * 3.6}deg` }}><b>{health.score}</b><span>/100</span></div><div><b>CODE HEALTH</b><p>{health.label} · {issues.length ? `${issues.length} finding${issues.length === 1 ? "" : "s"}` : "no findings"}</p></div></section>{markerLines.length > 0 && <section className="line-markers"><span>ISSUE MARKERS</span>{markerLines.map((line) => <button key={line} onClick={() => onJumpToLine(line)}>● LINE {line}</button>)}</section>}<p className="summary">{result.message}</p>{issues.map((issue, index) => <article className="issue-card" key={`${issue.line}-${index}`}><div><b>{issue.type === "rule" ? "STATIC CHECK" : "POTENTIAL LOGIC ISSUE"}</b>{issue.line && <button className="line-jump" onClick={() => onJumpToLine(issue.line)}>LINE {issue.line} ↗</button>}</div><p>{issue.description}</p>{explanationLevel === "ranker" && issue.rule && <small>Rule: {issue.rule} · Source: deterministic check</small>}{issue.suggested_fix && <pre><code>{issue.suggested_fix}</code></pre>}</article>)}<FollowUpChat messages={followUps} question={followUpQuestion} onQuestion={onFollowUpQuestion} onSubmit={onFollowUp} onClear={onClearFollowUps} loading={followUpLoading} /><p className="disclaimer">Static checks are deterministic; AI findings are suggestions. Review every change before using it.</p></div>;
}

function FollowUpChat({ messages, question, onQuestion, onSubmit, onClear, loading }) {
  return <section className="follow-up"><div className="follow-up-heading"><div><b>ASK DEBUGAI</b><span>Follow up on this analysis</span></div>{messages.length > 0 && <button type="button" onClick={onClear}>CLEAR CHAT</button>}</div>{messages.length > 0 && <div className="chat-messages">{messages.map((message) => <p key={message.id} className={`${message.role} ${message.error ? "error" : ""}`}><b>{message.role === "user" ? "YOU" : "DEBUGAI"}</b>{message.text}</p>)}{loading && <p className="assistant typing"><b>DEBUGAI</b>Thinking…</p>}</div>}<form onSubmit={onSubmit}><input value={question} onChange={(event) => onQuestion(event.target.value)} maxLength={600} placeholder="Why is this a problem?" aria-label="Ask a follow-up question" /><button type="submit" disabled={!question.trim() || loading}>{loading ? "…" : "ASK"}</button></form><p className="chat-privacy">Code and questions are sent only to your configured AI provider. Never paste keys, passwords, or private data.</p></section>;
}
