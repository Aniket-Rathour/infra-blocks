import CodeWindow from "../components/CodeWindow.jsx";
import Page, { Command, Empty, PageHead } from "../components/Page.jsx";
import { toast } from "../components/Toast.jsx";
import { downloadText } from "../lib/dom.js";
import { actions, useAllBlocks, useStore } from "../lib/store.js";
import { goBrowse, Link } from "../lib/route.jsx";
import "./Browse.css";
import "./pages.css";

export default function Saved() {
  const ids = useStore((s) => s.saved);
  const all = useAllBlocks();
  const list = ids.map((id) => all.find((b) => b.id === id)).filter(Boolean);

  const downloadAll = () => {
    const text = list
      .map((b) => "// ===== " + b.filename + " · " + b.title + " =====\n\n" + b.code + "\n")
      .join("\n");
    downloadText("infra-blocks-saved.txt", text);
    toast("Downloaded " + list.length + " blocks", { icon: "↓" });
  };

  return (
    <Page className="saved">
      <PageHead
        plate="reach"
        eyebrow="Your shelf"
        title={
          <>
            Saved <i>blocks.</i>
          </>
        }
        lede="Star a block anywhere on the site and it lands here, ready to take in one go. Saved on this device."
      >
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link> / <Link to="/browse">Blocks</Link> / <b>Saved</b>
        </nav>
      </PageHead>

      {list.length ? (
        <>
          <div className="saved-bar">
            <Command text={"npx infra-blocks add " + list.map((b) => b.id).join(" ")} />
            <div className="saved-acts">
              <button className="btn btn-ink" onClick={downloadAll}>
                Download all <span aria-hidden="true">↓</span>
              </button>
              <button
                className="btn btn-line"
                onClick={() => {
                  if (window.confirm("Remove all " + list.length + " saved blocks?")) {
                    actions.clearSaved();
                    toast("Cleared saved blocks");
                  }
                }}
              >
                Clear all
              </button>
            </div>
          </div>
          <div className="b-grid">
            {list.map((b) => (
              <div className="b-item in" key={b.id}>
                <CodeWindow block={b} max={12} />
              </div>
            ))}
          </div>
        </>
      ) : (
        <Empty
          title="Nothing saved yet."
          action={
            <button className="btn btn-ink" onClick={() => goBrowse()}>
              Find a block ↗
            </button>
          }
        >
          Press the star on any block to keep it here. Then copy one command to add them all.
        </Empty>
      )}
    </Page>
  );
}
