import { useMemo, useRef, useState } from "react";
import Page, { Empty, PageHead } from "../../components/Page.jsx";
import { toast } from "../../components/Toast.jsx";
import { downloadText } from "../../lib/dom.js";
import { actions, rawCatalog, useAllBlocks, useStore } from "../../lib/store.js";
import { ADMIN, clone, fromSubmission, slug } from "../../lib/admin.js";
import { categoriesOf, languagesOf, tagsOf, variantOf } from "../../data/blocks.js";
import { fileCountOf, isFolder } from "../../lib/files.js";
import { go, Link } from "../../lib/route.jsx";
import { can, useMe } from "../../lib/auth.js";
import Bar from "./Bar.jsx";
import { health, gradeColor } from "../../lib/health.js";
import "./admin.css";

const day = (d) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

// The shelf behind the shelf: every block, drafts too. Nothing here talks to a
// server yet; the library is kept in this browser until there is a database.
export default function Admin({ tab = "" }) {
  if (tab === "inbox") return <Inbox />;
  return <Blocks />;
}

function Blocks() {
  const me = useMe();
  const may = (a) => can(me, a);
  const all = useAllBlocks();
  const inbox = useStore((s) => s.submissions).filter((x) => x.status === "In review");
  const [q, setQ] = useState("");
  const [show, setShow] = useState("all");
  const file = useRef(null);

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return all.filter(
      (b) =>
        (show === "all" || (show === "live" ? b.published !== false : b.published === false)) &&
        (!n || (b.title + " " + b.id + " " + b.category + " " + (b.tags || []).join(" ")).toLowerCase().includes(n)),
    );
  }, [all, q, show]);

  const live = all.filter((b) => b.published !== false).length;
  const opts = all.reduce((t, b) => t + b.options.length, 0);
  const langs = new Set(all.flatMap((b) => b.languages)).size;
  const folderOf = (b) => Math.max(...b.languages.map((l) => (isFolder(variantOf(b, l)) ? fileCountOf(variantOf(b, l)) : 0)));
  const folders = all.filter((b) => folderOf(b) > 0).length;
  const presets = all.reduce((t, b) => t + (b.presets || []).length, 0);
  const shown = all.filter((b) => b.published !== false); // what the Browse filters are built from
  const cats = categoriesOf(shown).slice(1);
  const langList = languagesOf(shown);
  const tagList = tagsOf(shown);
  const count = (fn) => shown.filter(fn).length;

  const duplicate = (b) => {
    const raw = clone(rawCatalog().find((x) => x.id === b.id));
    let id = slug(raw.id + "-copy");
    for (let n = 2; all.some((x) => x.id === id); n++) id = slug(raw.id + "-copy-" + n);
    actions.saveBlock({ ...raw, id, title: raw.title + " (copy)", published: false, version: "0.1.0" });
    toast("Duplicated", { sub: id });
    go(ADMIN + "/edit/" + id);
  };

  const remove = (b) => {
    if (!window.confirm("Delete “" + b.title + "”? This cannot be undone.")) return;
    actions.deleteBlock(b.id);
    toast("Deleted", { sub: b.title, icon: "×" });
  };

  const exportAll = () => {
    downloadText("infra-blocks-catalog.json", JSON.stringify(rawCatalog(), null, 2) + "\n");
    toast("Catalogue exported", { sub: all.length + " blocks", icon: "↓" });
  };

  const importFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data) || !data.every((b) => b && b.id && b.variants && Array.isArray(b.languages)))
        throw new Error("That is not an infra-blocks catalogue.");
      if (!window.confirm("Replace the whole library with " + data.length + " blocks from this file?")) return;
      actions.importCatalog(data);
      toast("Imported", { sub: data.length + " blocks" });
    } catch (err) {
      toast("Could not import", { sub: err.message, icon: "!" });
    }
  };

  return (
    <Page className="admin" cta={false}>
      <Bar tab="" />
      <PageHead
        eyebrow={"Signed in as " + me.username + " · this browser only"}
        title={
          <>
            The <i>workshop.</i>
          </>
        }
        lede="Add a block, give it a few languages, then decide what visitors can switch on and off. Changes are kept in this browser until the database exists."
      >
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link> / <b>Admin</b>
        </nav>
      </PageHead>

      <div className="stats ad-stats">
        <div className="stat">
          <b>{all.length}</b>
          <span className="mono">blocks</span>
        </div>
        <div className="stat">
          <b>{live}</b>
          <span className="mono">live</span>
        </div>
        <div className="stat">
          <b>{langs}</b>
          <span className="mono">languages</span>
        </div>
        <div className="stat">
          <b>{opts}</b>
          <span className="mono">options</span>
        </div>
        <div className="stat">
          <b>{presets}</b>
          <span className="mono">presets</span>
        </div>
        <div className="stat">
          <b>{folders}</b>
          <span className="mono">folders</span>
        </div>
      </div>

      <div className="ad-glance" aria-label="What visitors can filter by">
        <section>
          <h3>Categories · {cats.length}</h3>
          <ul>
            {cats.map((c) => (
              <li key={c}>
                {c} <i>{count((b) => b.category === c)}</i>
              </li>
            ))}
          </ul>
          <p>These fill the Browse sidebar by themselves.</p>
        </section>
        <section>
          <h3>Languages · {langList.length}</h3>
          <ul>
            {langList.map((l) => (
              <li key={l}>
                {l} <i>{count((b) => b.languages.includes(l))}</i>
              </li>
            ))}
          </ul>
          <p>A new language appears the moment a live block has it.</p>
        </section>
        <section>
          <h3>Tags · {tagList.length}</h3>
          <ul>
            {tagList.slice(0, 14).map((t) => (
              <li key={t}>
                #{t} <i>{count((b) => (b.tags || []).includes(t))}</i>
              </li>
            ))}
            {tagList.length > 14 && <li>+{tagList.length - 14} more</li>}
          </ul>
          <p>Only live blocks count. Drafts stay out of the filters.</p>
        </section>
      </div>

      {inbox.length > 0 && (
        <Link className="ad-nudge mac" to={ADMIN + "/inbox"}>
          <b>{inbox.length}</b> submission{inbox.length === 1 ? "" : "s"} waiting in the inbox <span aria-hidden="true">→</span>
        </Link>
      )}

      <div className="ad-bar">
        <label className="ad-search mac">
          <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="9" cy="9" r="5.5" />
            <path d="m13.5 13.5 4 4" strokeLinecap="round" />
          </svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a block…" aria-label="Find a block" />
        </label>
        <div className="ad-seg mac" role="group" aria-label="Show">
          {[
            ["all", "All"],
            ["live", "Live"],
            ["draft", "Drafts"],
          ].map(([k, l]) => (
            <button key={k} className={show === k ? "on" : ""} aria-pressed={show === k} onClick={() => setShow(k)}>
              {l}
            </button>
          ))}
        </div>
        <div className="ad-acts">
          <button className="btn btn-line" onClick={exportAll}>
            Export JSON ↓
          </button>
          {may("catalog.import") && (
            <>
              <button className="btn btn-line" onClick={() => file.current?.click()}>
                Import ↑
              </button>
              <input ref={file} type="file" accept="application/json,.json" hidden onChange={importFile} />
            </>
          )}
          <button className="btn btn-ink" onClick={() => go(ADMIN + "/new")}>
            New block +
          </button>
        </div>
      </div>

      {list.length ? (
        <ul className="ad-list mac">
          <li className="ad-head mono" aria-hidden="true">
            <span>Block</span>
            <span>Languages</span>
            <span>Options</span>
            <span>Updated</span>
            <span />
          </li>
          {list.map((b) => (
            <li key={b.id} className="ad-row">
              <button className="ad-name" onClick={() => go(ADMIN + "/edit/" + b.id)}>
                <b>{b.title}</b>
                <small className="mono">
                  {b.category} · {b.id} · v{b.version || "1.0.0"}
                  {b.updatedBy && " · " + b.updatedBy}
                </small>
                {b.pending && <i className={"tag ad-pending s-" + b.pending.status}>{b.pending.status === "changes" ? "changes requested" : "in review · " + b.pending.by}</i>}
              </button>
              <span className="ad-langs">
                {b.languages.map((l) => (
                  <i className="tag" key={l}>
                    {l}
                  </i>
                ))}
                {folderOf(b) > 0 && <i className="tag ad-chip">▤ {folderOf(b)} files</i>}
              </span>
              <span className="ad-n mono">
                {b.options.length ? "⚙ " + b.options.length : "–"}
                {(b.presets || []).length > 0 && " · " + b.presets.length + (b.presets.length === 1 ? " preset" : " presets")}
              </span>
              <span className="ad-date mono">
                {(() => {
                  const h = health(b);
                  return (
                    <i className="an-grade" style={{ "--g": gradeColor(h.grade) }} title={h.todo.length ? "To raise it: " + h.todo.slice(0, 3).map((t) => t.label + " (+" + t.gain + ")").join(", ") : "Complete"}>
                      {h.grade} · {h.score}
                    </i>
                  );
                })()}{" "}
                {day(b.updated)}
              </span>
              <span className="ad-row-acts">
                <button
                  className={"ad-pub" + (b.published !== false ? " on" : "")}
                  role="switch"
                  aria-checked={b.published !== false}
                  onClick={() => {
                    const r = actions.setPublished(b.id, b.published === false);
                    toast(r && r.queued ? "Sent for review" : b.published === false ? "Published" : "Moved to drafts", { sub: b.title });
                  }}
                >
                  {b.published !== false ? "Live" : "Draft"}
                </button>
                <Link className="ad-ic" to={"/blocks/" + b.id} title="View on the site" aria-label={"View " + b.title}>
                  ↗
                </Link>
                <button className="ad-ic" onClick={() => duplicate(b)} title="Duplicate" aria-label={"Duplicate " + b.title}>
                  ⧉
                </button>
                {may("block.delete") ? (
                  <button className="ad-ic danger" onClick={() => remove(b)} title="Delete" aria-label={"Delete " + b.title}>
                    ×
                  </button>
                ) : (
                  <span className="ad-ic ghost" title="Only admins can delete blocks" aria-hidden="true">
                    ×
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty
          title={all.length ? "Nothing matches." : "The library is empty."}
          action={
            <button className="btn btn-ink" onClick={() => (all.length ? (setQ(""), setShow("all")) : go(ADMIN + "/new"))}>
              {all.length ? "Clear the search" : "Add the first block"}
            </button>
          }
        />
      )}

      {may("catalog.reset") && (
      <p className="ad-foot mono">
        <button
          onClick={() => {
            if (window.confirm("Throw away every change and go back to the built-in library?")) {
              actions.resetCatalog();
              toast("Library reset");
            }
          }}
        >
          Reset to the built-in library ↺
        </button>
      </p>
      )}
    </Page>
  );
}

// Everything people sent from the "Submit a block" page, newest first.
function Inbox() {
  const all = useAllBlocks();
  const subs = useStore((s) => s.submissions);
  const [show, setShow] = useState("In review");
  const [open, setOpen] = useState(null);
  const list = subs.filter((x) => show === "all" || x.status === show);
  const n = (st) => subs.filter((x) => x.status === st).length;

  const accept = (sub) => {
    const draft = fromSubmission(sub, all.map((b) => b.id));
    actions.saveBlock(draft);
    actions.setSubmissionStatus(sub.id, "Accepted");
    toast("Draft created", { sub: draft.title });
    go(ADMIN + "/edit/" + draft.id);
  };

  return (
    <Page className="admin" cta={false}>
      <Bar tab="inbox" />
      <PageHead
        eyebrow={"Inbox · " + n("In review") + " waiting"}
        title={
          <>
            Sent <i>in.</i>
          </>
        }
        lede="Blocks people offered from the Submit page. Turn a good one into a draft, polish it in the editor, then publish."
      />
      <div className="ad-bar">
        <div className="ad-seg mac" role="group" aria-label="Show">
          {[
            ["In review", "Waiting · " + n("In review")],
            ["Accepted", "Accepted · " + n("Accepted")],
            ["Declined", "Declined · " + n("Declined")],
            ["all", "All · " + subs.length],
          ].map(([k, l]) => (
            <button key={k} className={show === k ? "on" : ""} aria-pressed={show === k} onClick={() => setShow(k)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      {list.length ? (
        <section className="ad-inbox mac" aria-label="Submissions">
          <ul>
            {list.map((sub) => (
              <li key={sub.id}>
                <div>
                  <button className="ad-name" onClick={() => setOpen(open === sub.id ? null : sub.id)} aria-expanded={open === sub.id}>
                    <b>{sub.title}</b>
                    <small className="mono">
                      {sub.category} · {sub.language} · {sub.email} · {day(sub.at)} · {sub.status}
                    </small>
                  </button>
                  <p>{open === sub.id ? sub.problem : String(sub.problem || "").slice(0, 140)}</p>
                  {open === sub.id && sub.code && <pre className="ad-subcode mono">{sub.code}</pre>}
                </div>
                {sub.status === "In review" && (
                  <span className="ad-row-acts">
                    <button className="btn btn-ink" onClick={() => accept(sub)}>
                      Make a draft →
                    </button>
                    <button
                      className="btn btn-line"
                      onClick={() => {
                        actions.setSubmissionStatus(sub.id, "Declined");
                        toast("Declined", { sub: sub.title, icon: "×" });
                      }}
                    >
                      Decline
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <Empty title={show === "In review" ? "Inbox zero." : "Nothing here."} />
      )}
    </Page>
  );
}
