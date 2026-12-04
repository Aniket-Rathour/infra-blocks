import { Fragment } from "react";
import "./syntax.css";

// Words are grouped the way VS Code groups them: control flow is purple,
// declarations and literals are blue, types are teal, calls are yellow.
const CONTROL = new Set(
  "if else elif for foreach while do return switch case default break continue goto try catch except finally throw throws raise await yield import from export package use using with when match guard defer go select fallthrough range".split(
    " ",
  ),
);

const KEYWORDS = new Set(
  "func fn function let var const val type struct interface enum trait impl class extends implements new static public private protected internal abstract final readonly override async def lambda pass del global nonlocal in of as is not and or mut pub mod crate where super namespace typeof instanceof void unsafe init self this true false nil null None True False undefined NaN module end begin then unless fun object open sealed data partial virtual operator delegate extension".split(
    " ",
  ),
);

const PRIMITIVES = new Set(
  "string number boolean bool int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 uintptr float float32 float64 double long short byte rune char error any unknown never object str bytes list dict tuple set i8 i16 i32 i64 u8 u16 u32 u64 usize isize f32 f64 String Number Boolean Object Array Map Set Date Promise Record Partial Readonly Buffer Error Uint8Array Optional Result Option Vec Box".split(
    " ",
  ),
);

const TOKEN =
  /(\/\/.*$|#.*$)|(\/\*.*?\*\/)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`)|(\b(?:0x[0-9a-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?)\b)|(@?[A-Za-z_$][A-Za-z0-9_$]*)|(\s+|.)/gy;

// Not a parser: enough colour that a snippet reads like it does in an editor.
export function lineTokens(line, lang) {
  const t = line.trimStart();
  // lines inside a block comment
  if (t.startsWith("/*") || t.startsWith("*/") || t === "*" || t.startsWith("* ")) return [["c", line]];
  const raw = [];
  TOKEN.lastIndex = 0;
  let m;
  while (TOKEN.lastIndex < line.length && (m = TOKEN.exec(line))) {
    if (m[1]) {
      // # starts a comment in Python, Ruby and shell, but not in Rust attributes
      if (m[1][0] === "#" && (/^#\s*\[/.test(m[1]) || /^(ts|go|java|cs|kt|swift)$/.test(lang || ""))) raw.push(["p", m[1]]);
      else raw.push(["c", m[1]]);
    } else if (m[2]) raw.push(["c", m[2]]);
    else if (m[3]) raw.push(["s", m[3]]);
    else if (m[4]) raw.push(["n", m[4]]);
    else if (m[5]) raw.push(["w", m[5]]);
    else raw.push(["p", m[6]]);
  }
  // decide what each word is
  return raw.map(([c, tx], idx) => {
    if (c !== "w") return [c, tx];
    if (tx[0] === "@") return ["f", tx];
    if (CONTROL.has(tx)) return ["kc", tx];
    if (KEYWORDS.has(tx)) return ["k", tx];
    if (PRIMITIVES.has(tx)) return ["t", tx];
    let j = idx + 1;
    while (j < raw.length && raw[j][0] === "p" && /^\s+$/.test(raw[j][1])) j++;
    const next = raw[j] ? raw[j][1][0] : "";
    if (next === "(") return ["f", tx];
    if (/^[A-Z][A-Z0-9_]+$/.test(tx)) return ["co", tx];
    if (/^[A-Z]/.test(tx)) return ["t", tx];
    return ["i", tx];
  });
}

// the language a file name says it is
export function langOf(name = "") {
  const ext = name.split(".").pop().toLowerCase();
  return { go: "go", ts: "ts", tsx: "ts", js: "ts", mjs: "ts", py: "py", rs: "rs", java: "java", rb: "rb", php: "php", cs: "cs", kt: "kt", swift: "swift" }[ext] || "";
}

// `added` is a Set of line indexes to mark as added by a chosen option.
export function CodeLines({ code, max = Infinity, animate = false, added, lang }) {
  const lines = code.split("\n").slice(0, max);
  return (
    <>
      {lines.map((l, i) => (
        <div className={"ln" + (added && added.has(i) ? " add" : "")} key={i} style={animate ? { "--i": i } : undefined}>
          <span className="no">{i + 1}</span>
          <span className="tx">
            {lineTokens(l, lang).map(([c, t], j) => (
              <span key={j} className={"t-" + c}>
                {t}
              </span>
            ))}
            {l === "" ? " " : null}
          </span>
        </div>
      ))}
    </>
  );
}
