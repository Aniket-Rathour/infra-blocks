import { CodeLines } from "../lib/highlight.jsx";
import { copyText, downloadText, useFlash } from "../lib/dom.js";
import "./CodeWindow.css";

function CopyBtn({ text }) {
  const [label, flash] = useFlash("Copy", "Copied");
  return (
    <button
      className="cw-btn cw-btn-ink"
      onClick={async () => {
        if (await copyText(text)) flash();
      }}
    >
      {label}
    </button>
  );
}

function DownloadBtn({ name, text }) {
  const [label, flash] = useFlash("Download", "Saved");
  return (
    <button
      className="cw-btn"
      onClick={() => {
        downloadText(name, text);
        flash();
      }}
    >
      {label}
    </button>
  );
}

// A block shown as a macOS-style window: title bar, numbered code, and the
// two things you do with it.
export default function CodeWindow({ block, max = 12, className = "" }) {
  return (
    <article className={"cw mac win " + className}>
      <div className="win-bar">
        <span className="lights" aria-hidden="true">
          <i /> <i /> <i />
        </span>
        <span className="win-title">{block.filename}</span>
      </div>
      <div className="cw-code mono" tabIndex={0}>
        <CodeLines code={block.code} max={max} animate />
      </div>
      <div className="cw-foot">
        <div className="cw-meta">
          <h3>{block.title}</h3>
          <p>{block.note}</p>
          <span className="cw-tags mono">
            <b>{block.category}</b>
            <b>{block.language}</b>
          </span>
        </div>
        <div className="cw-acts">
          <CopyBtn text={block.code} />
          <DownloadBtn name={block.filename} text={block.code} />
        </div>
      </div>
    </article>
  );
}
