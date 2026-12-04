import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { lineTokens } from "../lib/highlight.jsx";
import "./CodeEditor.css";

// A small code editor: a textarea laid over a coloured copy of the same text.
// Tab indents, Enter keeps the indentation, and lines can be marked.
export default function CodeEditor({ value, onChange, tab = "  ", rows = 24, label, placeholder, marks, readOnly }) {
  const [big, setBig] = useState(false);
  const [spaceH, setSpaceH] = useState(0);
  const root = useRef(null);
  const ta = useRef(null);
  const pre = useRef(null);
  const gut = useRef(null);
  const lines = value.split("\n");

  // Esc leaves the big view; the page behind does not scroll while it is open
  useEffect(() => {
    if (!big) return;
    const key = (e) => e.key === "Escape" && setBig(false);
    window.addEventListener("keydown", key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const id = requestAnimationFrame(() => ta.current?.focus());
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("keydown", key);
      document.body.style.overflow = prev;
    };
  }, [big]);

  const sync = () => {
    const t = ta.current;
    if (pre.current) {
      pre.current.scrollTop = t.scrollTop;
      pre.current.scrollLeft = t.scrollLeft;
    }
    if (gut.current) gut.current.scrollTop = t.scrollTop;
  };

  // Insert through the browser, so typing stays in sync and undo still works.
  const put = (t, from, to, text, caret) => {
    t.setSelectionRange(from, to);
    if (!document.execCommand("insertText", false, text)) {
      // very old browsers: replace by hand
      t.setRangeText(text, from, to, "end");
      onChange(t.value);
    }
    t.setSelectionRange(caret[0], caret[1] ?? caret[0]);
  };

  const onKeyDown = (e) => {
    const t = e.target;
    const { selectionStart: s, selectionEnd: en, value: v } = t;
    if (readOnly) return;
    if (e.key === "Tab") {
      e.preventDefault();
      if (s === en && !e.shiftKey) return put(t, s, en, tab, [s + tab.length]);
      // indent or outdent every selected line
      const from = v.lastIndexOf("\n", s - 1) + 1;
      const block = v.slice(from, en).split("\n");
      const out = block.map((l) => (e.shiftKey ? (l.startsWith(tab) ? l.slice(tab.length) : l.replace(/^\s/, "")) : tab + l));
      const text = out.join("\n");
      const first = out[0].length - block[0].length;
      put(t, from, en, text, [Math.max(from, s + first), en + text.length - (en - from)]);
    } else if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      const from = v.lastIndexOf("\n", s - 1) + 1;
      const line = v.slice(from, s);
      let pad = (line.match(/^[ \t]*/) || [""])[0];
      if (/[{(\[:]$/.test(line.trimEnd())) pad += tab;
      put(t, s, en, "\n" + pad, [s + 1 + pad.length]);
    }
  };

  const editor = (
    <div ref={root} className={"ce" + (readOnly ? " ro" : "") + (big ? " is-big" : "")}>
      <div className="ce-head">
        {label && <span className="ce-label mono">{label}</span>}
        <button
          type="button"
          className="ce-expand mono"
          onClick={() => {
            if (!big && root.current) setSpaceH(root.current.offsetHeight);
            setBig((b) => !b);
          }}
          aria-pressed={big}
        >
          {big ? "Close ✕  (Esc)" : "Expand ⤢"}
        </button>
      </div>
      <div className="ce-box" style={{ "--rows": rows }}>
        <div className="ce-gut mono" ref={gut} aria-hidden="true">
          {lines.map((_, i) => (
            <div key={i} className={marks && marks.has(i) ? "m" : ""}>
              {i + 1}
            </div>
          ))}
        </div>
        <div className="ce-stack">
          <pre className="ce-pre mono" ref={pre} aria-hidden="true">
            {lines.map((l, i) => (
              <div key={i} className={marks && marks.has(i) ? "m" : ""}>
                {lineTokens(l).map(([c, t], j) => (
                  <span key={j} className={"t-" + c}>
                    {t}
                  </span>
                ))}
                {"\n"}
              </div>
            ))}
          </pre>
          <textarea
            ref={ta}
            className="ce-ta mono"
            value={value}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            wrap="off"
            readOnly={readOnly}
            placeholder={placeholder}
            aria-label={label || "Code"}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            onScroll={sync}
          />
        </div>
      </div>
    </div>
  );

  // the big view lives on the body, so no ancestor can squash or move it
  return big ? (
    <>
      <div style={{ height: spaceH }} aria-hidden="true" />
      {createPortal(editor, document.body)}
    </>
  ) : (
    editor
  );
}
