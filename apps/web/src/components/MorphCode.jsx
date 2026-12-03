import { useEffect, useState } from "react";
import { lineTokens } from "../lib/highlight.jsx";
import { diffRows } from "../lib/admin.js";
import "./MorphCode.css";

// Code that changes in front of you. When the code is replaced, lines that
// are new slide in with a green glow, lines that go are struck through in red
// and fold away, and everything else stays put.
export default function MorphCode({ code, added }) {
  const [state, setState] = useState({ code, ghost: null, n: 0 });

  // derived during render so the first frame of the new code already animates
  if (state.code !== code) {
    const rows = diffRows(state.code, code);
    const changed = rows.some((r) => r.t !== " ");
    setState({ code, ghost: changed ? rows : null, n: state.n + 1 });
  }

  useEffect(() => {
    if (!state.ghost) return;
    const t = setTimeout(() => setState((s) => ({ ...s, ghost: null })), 1250);
    return () => clearTimeout(t);
  }, [state.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = state.ghost || code.split("\n").map((s) => ({ t: " ", s }));
  let no = 0;
  return (
    <div className={"mc" + (state.ghost ? " moving" : "")} key={state.ghost ? "m" + state.n : "still"}>
      {rows.map((r, i) => {
        const gone = r.t === "-";
        const idx = gone ? -1 : no++;
        const isNew = r.t === "+";
        const marked = !gone && added && added.has(idx);
        return (
          <div className={"ln mc-ln" + (gone ? " gone" : "") + (isNew ? " fresh" : "") + (marked ? " add" : "")} key={i} style={{ "--k": i }}>
            <span className="no">{gone ? "−" : idx + 1}</span>
            <span className="tx">
              {lineTokens(r.s).map(([c, t], j) => (
                <span key={j} className={"t-" + c}>
                  {t}
                </span>
              ))}
              {r.s === "" ? " " : null}
            </span>
          </div>
        );
      })}
    </div>
  );
}
