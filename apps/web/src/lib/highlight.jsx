import { Fragment } from "react";

const KEYWORDS = new Set(
  "func return if else for range type struct interface package import var const go defer switch case make nil true false export async await function let class private new throw try catch from extends public static".split(
    " ",
  ),
);

const TOKEN = /(\/\/.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|(\s+|.)/gy;

// Light syntax colouring for Go and TypeScript snippets. Not a parser, just
// enough to make a code window read like one.
export function lineTokens(line) {
  const out = [];
  TOKEN.lastIndex = 0;
  let m;
  while (TOKEN.lastIndex < line.length && (m = TOKEN.exec(line))) {
    if (m[1]) out.push(["c", m[1]]);
    else if (m[2]) out.push(["s", m[2]]);
    else if (m[3]) out.push(["n", m[3]]);
    else if (m[4]) out.push([KEYWORDS.has(m[4]) ? "k" : "i", m[4]]);
    else out.push(["p", m[5]]);
  }
  return out;
}

export function CodeLines({ code, max = Infinity, animate = false }) {
  const lines = code.split("\n").slice(0, max);
  return (
    <>
      {lines.map((l, i) => (
        <div className="ln" key={i} style={animate ? { "--i": i } : undefined}>
          <span className="no">{i + 1}</span>
          <span className="tx">
            {lineTokens(l).map(([c, t], j) => (
              <span key={j} className={"t-" + c}>
                {t}
              </span>
            ))}
            {l === "" ? " " : null}
          </span>
        </div>
      ))}
    </>
  );
}
