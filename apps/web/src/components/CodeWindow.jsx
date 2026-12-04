import { CodeLines, langOf } from "../lib/highlight.jsx";
import { copyText, downloadText, useFlash } from "../lib/dom.js";
import { actions } from "../lib/store.js";
import { track } from "../lib/analytics.js";
import { goBlock } from "../lib/route.jsx";
import MacWindow from "./MacWindow.jsx";
import { SaveButton } from "./Page.jsx";
import { toast } from "./Toast.jsx";
import "./CodeWindow.css";

function CopyBtn({ text }) {
  const [label, flash] = useFlash("Copy", "Copied");
  return (
    <button
      className="cw-btn cw-btn-ink"
      onClick={async () => {
        if (await copyText(text)) {
          flash();
          actions.countCopy();
          toast("Copied to clipboard");
        }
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
        track("download");
        flash();
        toast("Downloaded", { sub: name, icon: "↓" });
      }}
    >
      {label}
    </button>
  );
}

// A block shown as a real window: drag it, close it, minimise it, zoom it.
export default function CodeWindow({ block, max = 12, wm, className = "" }) {
  return (
    <MacWindow id={block.id} wm={wm} title={block.filename} className={"cw mac win " + className}>
      <div className="cw-code mono" tabIndex={0}>
        <CodeLines code={block.code} max={max} animate lang={langOf(block.filename)} />
      </div>
      <div className="cw-foot">
        <div className="cw-meta">
          <h3>
            <button className="cw-title" onClick={() => goBlock(block.id)}>
              {block.title}
            </button>
          </h3>
          <p>{block.note}</p>
          <span className="cw-tags mono">
            <b>{block.category}</b>
            {block.languages.length > 1 ? <b>{block.languages.length} languages</b> : <b>{block.language}</b>}
          </span>
        </div>
        <div className="cw-acts">
          <CopyBtn text={block.code} />
          <DownloadBtn name={block.filename} text={block.code} />
          <SaveButton id={block.id} title={block.title} />
          <button className="cw-btn cw-open" onClick={() => goBlock(block.id)} aria-label={"Open " + block.title}>
            Open <span aria-hidden="true">↗</span>
          </button>
        </div>
      </div>
    </MacWindow>
  );
}
