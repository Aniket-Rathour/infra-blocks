import { useState } from "react";
import { variantOf } from "../data/blocks.js";
import { CodeLines, langOf } from "../lib/highlight.jsx";
import { entriesOf, fileCountOf, isFolder, listing, styleOf } from "../lib/files.js";
import { goBlock } from "../lib/route.jsx";
import { SaveButton } from "./Page.jsx";
import "./BlockCard.css";

// A block as a card: a live peek at the code, the languages it comes in, and
// how many options it has. Click a language to peek at that one.
export default function BlockCard({ block, lang, index = 0 }) {
  const [pick, setPick] = useState(null);
  const l = block.languages.includes(pick) ? pick : block.languages.includes(lang) ? lang : block.language;
  const v = variantOf(block, l);
  const folder = isFolder(v);

  const onMove = (e) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    el.style.setProperty("--mx", x + "px");
    el.style.setProperty("--my", y + "px");
    if (e.pointerType === "touch") return;
    // lean toward the pointer, just a little
    el.style.setProperty("--ry", ((x / r.width - 0.5) * 5).toFixed(2) + "deg");
    el.style.setProperty("--rx", ((0.5 - y / r.height) * 4).toFixed(2) + "deg");
  };
  const onLeave = (e) => {
    e.currentTarget.style.setProperty("--ry", "0deg");
    e.currentTarget.style.setProperty("--rx", "0deg");
  };

  return (
    <article
      className="bc"
      style={{ "--i": index % 12 }}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onClick={(e) => {
        if (e.target.closest("button, a")) return;
        goBlock(block.id, l);
      }}
    >
      <div className="bc-top">
        <span className="tag">{block.category}</span>
        <span className="bc-file mono">{v.filename}</span>
        <SaveButton id={block.id} title={block.title} />
      </div>
      <h3>
        <button className="bc-title" onClick={() => goBlock(block.id, l)}>
          {block.title}
        </button>
      </h3>
      <p className="bc-note">{block.note}</p>
      {folder ? (
        <div className="bc-code bc-tree mono" aria-hidden="true" key={l}>
          <p>
            <b>{block.id}/</b>
          </p>
          {listing(entriesOf(v, v.code), 8).map((r, i) => (
            <div key={r.path} className={"bc-node" + (r.dir ? " dir" : "")} style={{ "--d": r.depth, "--i": i, "--c": r.dir ? "#e6b84a" : styleOf(r.name).color }}>
              <i>{r.dir ? "▸" : styleOf(r.name).label}</i>
              <span>{r.name}{r.dir ? "/" : ""}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="bc-code mono" aria-hidden="true" key={l}>
          <CodeLines code={v.code} max={9} lang={langOf(v.filename)} />
        </div>
      )}
      <div className="bc-foot">
        <div className="bc-langs" role="group" aria-label="Preview language">
          {block.languages.map((x) => (
            <button key={x} className={x === l ? "on" : ""} aria-pressed={x === l} onClick={() => setPick(x)}>
              {x}
            </button>
          ))}
        </div>
        {folder && (
          <span className="bc-opt bc-files mono" title="Ships as a folder">
            ▤ {fileCountOf(v)} files
          </span>
        )}
        {block.options.length > 0 && (
          <span className="bc-opt mono" title="Toggles and choices that change the code">
            ⚙ {block.options.length}
          </span>
        )}
        <button className="bc-go" onClick={() => goBlock(block.id, l)} aria-label={"Open " + block.title}>
          ↗
        </button>
      </div>
    </article>
  );
}
