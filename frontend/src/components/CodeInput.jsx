export default function CodeInput({
  code, setCode, expectedBehavior, setExpectedBehavior, onAnalyze, onClear, loading
}) {
  const lineCount = code ? code.split("\n").length : 0;

  return (
    <section className="panel input-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">INPUT / 01</span>
          <h2>Inspect your code<span className="green-dot">.</span></h2>
        </div>
        <span className={`line-count ${lineCount > 100 ? "over-limit" : ""}`}>
          {lineCount} / 100 lines
        </span>
      </div>

      <label className="field-label" htmlFor="python-code">PYTHON SOURCE</label>
      <div className="editor">
        <div className="editor-topbar">
          <span className="traffic-lights"><i /><i /><i /></span>
          <span className="file-name">main.py</span>
          <span className="language-tag">PYTHON 3</span>
        </div>
        <textarea
          id="python-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder={"def calculate_total(price, quantity):\n    total = price + quantity\n    return total"}
          spellCheck="false"
          autoCapitalize="off"
          autoComplete="off"
          aria-label="Python source code"
        />
      </div>
      <div className="limit-note">Max 100 lines · Code is analyzed, never executed</div>

      <label className="field-label expected-label" htmlFor="expected">
        EXPECTED BEHAVIOR <span className="optional">OPTIONAL</span>
      </label>
      <textarea
        id="expected"
        className="expected-input"
        value={expectedBehavior}
        onChange={(event) => setExpectedBehavior(event.target.value)}
        placeholder="What should this code do? e.g. Calculate price × quantity."
        maxLength={1000}
      />

      <div className="actions">
        <button className="button button-primary" onClick={onAnalyze} disabled={loading}>
          <span>{loading ? "ANALYZING..." : "ANALYZE CODE"}</span>
          <span aria-hidden="true">↗</span>
        </button>
        <button className="button button-quiet" onClick={onClear} disabled={loading}>CLEAR</button>
      </div>
    </section>
  );
}