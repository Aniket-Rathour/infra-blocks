import { useState } from "react";
import Page, { Empty, PageHead } from "../../components/Page.jsx";
import { toast } from "../../components/Toast.jsx";
import { auth, can, useMe, useStaff } from "../../lib/auth.js";
import { ADMIN, diffRows } from "../../lib/admin.js";
import { actions, rawCatalog, useStore } from "../../lib/store.js";
import { Link } from "../../lib/route.jsx";
import Bar from "./Bar.jsx";
import "./admin.css";

const when = (d) => new Date(d).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const KIND = { publish: "Wants to go live", edit: "Edit to a live block", unpublish: "Wants to take it offline" };
const FIELDS = [
  ["title", "Title"],
  ["category", "Category"],
  ["note", "One-liner"],
  ["about", "About"],
  ["deps", "Needs"],
  ["version", "Version"],
];

// what changed between the live block and the request, field by field and line by line
export function Changes({ live: raw, next }) {
  const live = raw && { ...raw, version: raw.version || "1.0.0" };
  const [lang, setLang] = useState(next.languages[0]);
  const fields = FIELDS.filter(([k]) => String(live?.[k] ?? "") !== String(next[k] ?? ""));
  const langsAdded = next.languages.filter((l) => !live?.languages?.includes(l));
  const langsGone = (live?.languages || []).filter((l) => !next.languages.includes(l));
  const optDelta = (next.options || []).length - (live?.options || []).length;
  const changedLangs = next.languages.filter((l) => (live?.variants?.[l]?.code ?? "") !== next.variants[l].code);
  const rows = diffRows(live?.variants?.[lang]?.code ?? "", next.variants[lang]?.code ?? "");
  const shown = rows.map((r, i) => ({ ...r, i })).filter((r, _, all) => r.t !== " " || all.some((o) => o.t !== " " && Math.abs(o.i - r.i) <= 2));
  const add = rows.filter((r) => r.t === "+").length;
  const del = rows.filter((r) => r.t === "-").length;
  return (
    <div className="rv-changes">
      <ul className="rv-facts mono">
        {!live && <li className="plus">New block</li>}
        {fields.map(([k, l]) => (
          <li key={k}>
            {l}: <s>{String(live?.[k] ?? "—").slice(0, 60)}</s> → <b>{String(next[k] ?? "—").slice(0, 80)}</b>
          </li>
        ))}
        {langsAdded.length > 0 && <li className="plus">+ {langsAdded.join(", ")}</li>}
        {langsGone.length > 0 && <li className="minus">− {langsGone.join(", ")}</li>}
        {optDelta !== 0 && <li>{(optDelta > 0 ? "+" : "") + optDelta} option{Math.abs(optDelta) === 1 ? "" : "s"}</li>}
        {!fields.length && !langsAdded.length && !langsGone.length && !optDelta && !changedLangs.length && <li>No visible change (status only)</li>}
      </ul>
      {next.languages.length > 0 && (
        <>
          <div className="ad-seg mac rv-langs" role="tablist" aria-label="Language">
            {next.languages.map((l) => (
              <button key={l} role="tab" aria-selected={l === lang} className={l === lang ? "on" : ""} onClick={() => setLang(l)}>
                {l}
                {changedLangs.includes(l) && " •"}
              </button>
            ))}
          </div>
          <div className="ed-diffbox mono rv-diff" data-empty={!add && !del}>
            <span className="ed-label mono">
              {next.variants[lang]?.filename} <b className="plus">+{add}</b> <b className="minus">−{del}</b>
            </span>
            {add || del ? (
              shown.map((r) => (
                <div key={r.i} className={"df df-" + (r.t === "+" ? "add" : r.t === "-" ? "del" : "same")}>
                  <i>{r.t}</i>
                  <span>{r.s || " "}</span>
                </div>
              ))
            ) : (
              <p>The code is the same.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default function Review() {
  const me = useMe();
  const decide = can(me, "review.decide");
  useStore((s) => s.catalog); // re-render on changes
  const settings = useStaff((s) => s.settings);
  const all = rawCatalog().filter((b) => b.pending);
  const mine = decide ? all : all.filter((b) => b.pending.by === me.username);
  const [show, setShow] = useState("pending");
  const list = mine.filter((b) => show === "all" || b.pending.status === show);
  const audit = useStaff((s) => s.audit);
  const history = audit.filter((e) => e.action.startsWith("review.")).slice(0, 12);

  return (
    <Page className="admin" cta={false}>
      <Bar tab="review" />
      <PageHead
        eyebrow={"Review · " + all.filter((b) => b.pending.status === "pending").length + " waiting"}
        title={
          <>
            Four eyes, <i>one yes.</i>
          </>
        }
        lede={
          decide
            ? "When an employee changes something visitors can see, it waits here. The live block stays exactly as it is until you approve."
            : "Your changes to live blocks wait here for an admin. You can keep editing while they wait."
        }
      />
      <div className="ad-bar">
        <div className="ad-seg mac" role="group" aria-label="Show">
          {[
            ["pending", "Waiting"],
            ["changes", "Changes requested"],
            ["all", "All"],
          ].map(([k, l]) => (
            <button key={k} className={show === k ? "on" : ""} aria-pressed={show === k} onClick={() => setShow(k)}>
              {l} · {mine.filter((b) => k === "all" || b.pending.status === k).length}
            </button>
          ))}
        </div>
        {decide && (
          <label className="ed-check rv-switch">
            <input type="checkbox" checked={!!settings.requireReview} onChange={(e) => auth.setSetting("requireReview", e.target.checked)} />
            <span>Employees need review to change live blocks</span>
          </label>
        )}
      </div>

      {list.length ? (
        <ul className="rv-list">
          {list.map((b) => {
            const p = b.pending;
            const live = p.isNew ? null : b;
            return (
              <li key={b.id} className={"card mac rv-item s-" + p.status}>
                <header>
                  <div>
                    <p className="eyebrow">{KIND[p.kind] || p.kind}</p>
                    <h3>{p.snapshot.title}</h3>
                    <small className="mono">
                      {b.id} · by {p.by} · {when(p.at)}
                      {p.snapshot.version && " · v" + (b.version || "1.0.0") + " → v" + p.snapshot.version}
                    </small>
                  </div>
                  <span className="ad-row-acts">
                    <Link className="btn btn-line" to={"/blocks/" + b.id}>
                      Live ↗
                    </Link>
                    {(p.by === me.username || decide) && (
                      <Link className="btn btn-line" to={ADMIN + "/edit/" + b.id}>
                        Open
                      </Link>
                    )}
                  </span>
                </header>
                {p.note && <p className="rv-note">“{p.note}”</p>}
                {p.status === "changes" && (
                  <p className="rv-feedback">
                    <b>{p.reviewer}:</b> {p.feedback}
                  </p>
                )}
                <Changes live={live} next={p.snapshot} />
                <div className="auth-row">
                  {decide && p.status === "pending" && (
                    <>
                      <button
                        className="btn btn-ink"
                        onClick={() => {
                          actions.approveReview(b.id);
                          toast(p.snapshot.published === false ? "Approved: taken offline" : "Approved and live", { sub: p.snapshot.title });
                        }}
                      >
                        Approve {p.snapshot.published === false ? "" : "& publish"}
                      </button>
                      <button
                        className="btn btn-line"
                        onClick={() => {
                          const note = window.prompt("What should " + p.by + " change?");
                          if (note) {
                            actions.rejectReview(b.id, note);
                            toast("Sent back", { sub: p.by + " will see your note" });
                          }
                        }}
                      >
                        Request changes
                      </button>
                    </>
                  )}
                  {(p.by === me.username || decide) && (
                    <button className="btn btn-line" onClick={() => window.confirm("Withdraw this request? The draft changes are dropped.") && actions.withdrawReview(b.id)}>
                      {decide && p.by !== me.username ? "Discard" : "Withdraw"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty title={show === "pending" ? "Nothing waiting." : "Nothing here."} />
      )}

      {history.length > 0 && (
        <section className="an-card mac">
          <header>
            <h3>Recent decisions</h3>
          </header>
          <ul className="an-q">
            {history.map((e, i) => (
              <li key={e.at + i}>
                <span>
                  <b>{e.actor}</b> {e.action.replace("review.", "")} <code>{e.target}</code> {e.detail && <small>· {e.detail}</small>}
                </span>
                <small className="mono">{when(e.at)}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}
