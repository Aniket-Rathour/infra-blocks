import { Fragment } from "react";
import { Command, CodePanel } from "../components/Page.jsx";
import { Link } from "./route.jsx";

// A small Markdown for the docs. It covers what the docs need and nothing else:
//
//   ### Heading            - bullet           1. numbered
//   **bold**  `code`  [text](/path or https://…)
//   > a note               $ a command you can copy
//   Term :: what it means  (a definition list)
//   ```label               a code panel; fences in a row become tabs
//   code
//   ```
//
// {{blocks}} becomes the number of blocks in the library.

function inline(text, vars, key) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;
  let last = 0;
  let m;
  let n = 0;
  const plain = (s) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => (vars && vars[k] !== undefined ? vars[k] : "{{" + k + "}}"));
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(plain(text.slice(last, m.index)));
    const t = m[0];
    if (t.startsWith("**")) out.push(<b key={key + "b" + n}>{inline(t.slice(2, -2), vars, key + "b" + n)}</b>);
    else if (t.startsWith("`")) out.push(<code key={key + "c" + n}>{t.slice(1, -1)}</code>);
    else {
      const [, label, href] = t.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      out.push(
        /^https?:/.test(href) ? (
          <a key={key + "l" + n} href={href} target="_blank" rel="noreferrer">
            {label}
          </a>
        ) : (
          <Link key={key + "l" + n} to={href}>
            {label}
          </Link>
        ),
      );
    }
    n++;
    last = m.index + t.length;
  }
  if (last < text.length) out.push(plain(text.slice(last)));
  return out;
}

export function parseBlocks(src) {
  const lines = String(src || "").replace(/\r/g, "").split("\n");
  const blocks = [];
  let i = 0;
  const isFence = (l) => /^(```|~~~)/.test(l);
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) {
      i++;
      continue;
    }
    if (isFence(l)) {
      const tabs = [];
      // fences separated only by blank lines are tabs of one panel
      while (i < lines.length && (isFence(lines[i]) || !lines[i].trim())) {
        if (!lines[i].trim()) {
          i++;
          continue;
        }
        const fence = lines[i].slice(0, 3);
        const label = lines[i].slice(3).trim() || "code";
        const code = [];
        i++;
        while (i < lines.length && !lines[i].startsWith(fence)) code.push(lines[i++]);
        i++;
        tabs.push({ label, code: code.join("\n") });
      }
      blocks.push({ t: "code", tabs });
    } else if (/^#{1,4} /.test(l)) blocks.push({ t: "h", text: l.replace(/^#+ /, "") }), i++;
    else if (/^\$ /.test(l)) blocks.push({ t: "cmd", text: l.slice(2) }), i++;
    else if (/^> ?/.test(l)) {
      const text = [];
      while (i < lines.length && /^> ?/.test(lines[i])) text.push(lines[i++].replace(/^> ?/, ""));
      blocks.push({ t: "note", text: text.join(" ") });
    } else if (/^- /.test(l)) {
      const items = [];
      while (i < lines.length && /^- /.test(lines[i])) items.push(lines[i++].slice(2));
      blocks.push({ t: "ul", items });
    } else if (/^\d+\. /.test(l)) {
      const items = [];
      while (i < lines.length && /^\d+\. /.test(lines[i])) items.push(lines[i++].replace(/^\d+\. /, ""));
      blocks.push({ t: "ol", items });
    } else if (/^[^:]{1,40} :: /.test(l)) {
      const items = [];
      while (i < lines.length && /^[^:]{1,40} :: /.test(lines[i])) items.push(lines[i++].split(" :: "));
      blocks.push({ t: "dl", items });
    } else {
      const text = [];
      while (i < lines.length && lines[i].trim() && !isFence(lines[i]) && !/^(#{1,4} |\$ |> ?|- |\d+\. )/.test(lines[i]) && !/^[^:]{1,40} :: /.test(lines[i])) text.push(lines[i++]);
      blocks.push({ t: "p", text: text.join(" ") });
    }
  }
  return blocks;
}

export default function Markdown({ source, vars }) {
  const blocks = parseBlocks(source);
  return (
    <>
      {blocks.map((b, k) => {
        const key = "m" + k;
        switch (b.t) {
          case "h":
            return <h3 key={key}>{inline(b.text, vars, key)}</h3>;
          case "cmd":
            return <Command key={key} text={b.text} />;
          case "note":
            return (
              <p key={key} className="doc-note">
                {inline(b.text, vars, key)}
              </p>
            );
          case "ul":
            return (
              <ul key={key}>
                {b.items.map((it, j) => (
                  <li key={j}>{inline(it, vars, key + j)}</li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={key}>
                {b.items.map((it, j) => (
                  <li key={j}>{inline(it, vars, key + j)}</li>
                ))}
              </ol>
            );
          case "dl":
            return (
              <dl key={key} className="doc-dl">
                {b.items.map(([t, d], j) => (
                  <Fragment key={j}>
                    <dt>{inline(t, vars, key + "t" + j)}</dt>
                    <dd>{inline(d, vars, key + "d" + j)}</dd>
                  </Fragment>
                ))}
              </dl>
            );
          case "code":
            return <CodePanel key={key} tabs={b.tabs} />;
          default:
            return <p key={key}>{inline(b.text, vars, key)}</p>;
        }
      })}
    </>
  );
}
