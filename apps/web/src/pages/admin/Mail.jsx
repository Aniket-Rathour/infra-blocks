import { useMemo, useState } from "react";
import { digestDraft } from "../../lib/changelog.js";
import Page, { Empty, PageHead } from "../../components/Page.jsx";
import { toast } from "../../components/Toast.jsx";
import { useStaff } from "../../lib/auth.js";
import { downloadText } from "../../lib/dom.js";
import {
  audienceBook,
  describe,
  mail,
  mailtoBatches,
  outboxCsv,
  parseContacts,
  render,
  resolveAudience,
  SOURCES,
  STARTERS,
  TAGS,
  useMail,
  validEmail,
} from "../../lib/mail.js";
import { useAllBlocks, useStore } from "../../lib/store.js";
import Bar from "./Bar.jsx";
import "./admin.css";

const ago = (d) => {
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  return Math.floor(s / 86400) + "d ago";
};

// The mail room: write once, send to everyone, a slice, or one person.
export default function Mail() {
  const [view, setView] = useState("compose");
  const [preset, setPreset] = useState(null); // { audience } from "Mail this person"
  const outbox = useMail((s) => s.outbox);
  const waiting = outbox.filter((x) => x.status === "queued" || x.status === "scheduled").length;
  return (
    <Page className="admin mail" cta={false}>
      <Bar tab="mail" />
      <PageHead
        eyebrow="Mail · admins only"
        title={
          <>
            Say it to <i>everyone.</i>
          </>
        }
        lede="Write once and personalise it with {{first}}. Send it to the whole list, one group, or one person. Until a mail service is connected, the outbox hands each message to your mail app or a CSV for any bulk sender."
      />
      <div className="ad-bar">
        <div className="ad-seg mac" role="tablist" aria-label="Mail">
          {[
            ["compose", "Compose"],
            ["people", "People"],
            ["outbox", "Outbox" + (waiting ? " · " + waiting : "")],
          ].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={view === k} className={view === k ? "on" : ""} onClick={() => setView(k)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      {view === "compose" && <Compose key={JSON.stringify(preset)} preset={preset} onQueued={() => setView("outbox")} />}
      {view === "people" && (
        <People
          onMail={(audience) => {
            setPreset({ audience });
            setView("compose");
          }}
        />
      )}
      {view === "outbox" && <Outbox />}
    </Page>
  );
}

function useBook() {
  const staff = useStaff((s) => s.members);
  const store = useStore();
  const m = useMail();
  return useMemo(() => audienceBook(staff), [staff, store, m]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Compose({ preset, onQueued }) {
  const book = useBook();
  const templates = useMail((s) => s.templates);
  const [aud, setAud] = useState(preset?.audience || { kind: "all" });
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [as, setAs] = useState(0); // which recipient the preview shows
  const [when, setWhen] = useState("");
  const recipients = resolveAudience(aud, book);
  const tags = [...new Set(book.flatMap((c) => c.tags))].sort();
  const sample = recipients[as % Math.max(1, recipients.length)] || { email: "someone@example.com", name: "Someone" };
  const allTemplates = [...templates, ...STARTERS];
  const unknown = [...(subject + body).matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).filter((t) => !TAGS.includes(t));
  const big = recipients.length > 1 && !/\{\{\s*unsubscribe\s*\}\}/.test(body) && aud.kind !== "one" && !(aud.kind === "source" && aud.source === "staff");

  const insert = (t) => setBody((b) => b + "{{" + t + "}}");
  const blocks = useAllBlocks();
  const digest = (days) => {
    const d = digestDraft(blocks, days);
    if (!d) return toast("Nothing changed in the last " + days + " days", { sub: "Publish or update a block first", icon: "!" });
    if (body.trim() && !window.confirm("Replace what you have written with the digest?")) return;
    setSubject(d.subject);
    setBody(d.body);
    toast("Digest drafted", { sub: d.count + " block" + (d.count === 1 ? "" : "s") + " from the last " + days + " days" });
  };

  const queue = () => {
    try {
      if (aud.kind !== "one" && recipients.length > 1 && !window.confirm("Queue this for " + recipients.length + " people?")) return;
      mail.queue({ subject, body, audience: aud, recipients, sendAt: when ? new Date(when).toISOString() : null });
      toast(when ? "Scheduled" : "In the outbox", { sub: recipients.length + " recipient" + (recipients.length === 1 ? "" : "s") });
      onQueued();
    } catch (x) {
      toast("Not queued", { sub: x.message, icon: "!" });
    }
  };

  return (
    <div className="ml-compose">
      <div className="card mac form ml-form">
        <p className="eyebrow">To</p>
        <div className="ml-aud">
          <select
            aria-label="Audience"
            value={aud.kind === "source" ? "source:" + aud.source : aud.kind === "tag" ? "tag:" + aud.tag : aud.kind}
            onChange={(e) => {
              const v = e.target.value;
              if (v.startsWith("source:")) setAud({ kind: "source", source: v.slice(7) });
              else if (v.startsWith("tag:")) setAud({ kind: "tag", tag: v.slice(4) });
              else setAud({ kind: v, email: aud.email || "" });
            }}
          >
            <option value="all">Everyone ({resolveAudience({ kind: "all" }, book).length})</option>
            <optgroup label="Where they came from">
              {Object.entries(SOURCES).map(([k, l]) => (
                <option key={k} value={"source:" + k}>
                  {l} ({resolveAudience({ kind: "source", source: k }, book).length})
                </option>
              ))}
            </optgroup>
            {tags.length > 0 && (
              <optgroup label="Tags">
                {tags.map((t) => (
                  <option key={t} value={"tag:" + t}>
                    #{t} ({resolveAudience({ kind: "tag", tag: t }, book).length})
                  </option>
                ))}
              </optgroup>
            )}
            <option value="one">One person…</option>
          </select>
          {aud.kind === "one" && (
            <input
              type="email"
              list="ml-people"
              value={aud.email || ""}
              onChange={(e) => setAud({ kind: "one", email: e.target.value })}
              placeholder="name@company.com"
              aria-label="Recipient email"
            />
          )}
          <datalist id="ml-people">
            {book.map((c) => (
              <option key={c.email} value={c.email}>
                {c.name}
              </option>
            ))}
          </datalist>
        </div>
        <p className="ed-hint mono">
          {recipients.length} recipient{recipients.length === 1 ? "" : "s"}
          {aud.kind !== "one" && book.some((c) => c.unsub) && " · unsubscribed people are left out"}
        </p>

        <label className="field">
          <span>Start from</span>
          <select
            value=""
            onChange={(e) => {
              const t = allTemplates.find((x) => x.id === e.target.value);
              if (t && (!body.trim() || window.confirm("Replace what you have written?"))) {
                setSubject(t.subject);
                setBody(t.body);
              }
            }}
          >
            <option value="">A template…</option>
            {templates.length > 0 && (
              <optgroup label="Yours">
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Starters">
              {STARTERS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <div className="ml-digest">
          <span className="mono">Draft from the changelog</span>
          <button type="button" className="btn btn-line" onClick={() => digest(7)}>
            Last 7 days
          </button>
          <button type="button" className="btn btn-line" onClick={() => digest(30)}>
            Last 30 days
          </button>
        </div>
        <label className="field">
          <span>Subject</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="{{first}}, fresh blocks just landed" maxLength={140} />
        </label>
        <label className="field">
          <span className="ml-bodyhead">
            Message
            <span className="ml-tags">
              {TAGS.map((t) => (
                <button key={t} type="button" className="mono" onClick={() => insert(t)} title={"Insert {{" + t + "}}"}>
                  {"{{" + t + "}}"}
                </button>
              ))}
            </span>
          </span>
          <textarea rows={12} value={body} onChange={(e) => setBody(e.target.value)} placeholder={"Hi {{first}},\n\n…"} />
        </label>
        {unknown.length > 0 && <p className="gate-err">Unknown tag{unknown.length > 1 ? "s" : ""}: {unknown.map((t) => "{{" + t + "}}").join(" ")}. They will be sent as written.</p>}
        {big && <p className="ed-hint ml-warn">Bulk mail should carry an unsubscribe link. Add {"{{unsubscribe}}"} at the bottom.</p>}
        <div className="ml-send">
          <label className="field ml-when">
            <span>Send later (optional)</span>
            <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </label>
          <button
            type="button"
            className="btn btn-line"
            disabled={!subject.trim() || !body.trim()}
            onClick={() => {
              const name = window.prompt("Name this template", subject.slice(0, 40));
              if (name) {
                mail.saveTemplate({ name, subject, body });
                toast("Template saved", { sub: name });
              }
            }}
          >
            Save as template
          </button>
          <button type="button" className="btn btn-ink" disabled={!recipients.length || !subject.trim() || !body.trim()} onClick={queue}>
            {when ? "Schedule" : "Queue"} for {recipients.length} →
          </button>
        </div>
      </div>

      <aside className="ml-preview mac" aria-label="Preview">
        <header>
          <p className="eyebrow">Preview</p>
          {recipients.length > 1 && (
            <span className="ml-cycle mono">
              <button onClick={() => setAs((n) => (n - 1 + recipients.length) % recipients.length)} aria-label="Previous recipient">
                ‹
              </button>
              {(as % recipients.length) + 1} / {recipients.length}
              <button onClick={() => setAs((n) => (n + 1) % recipients.length)} aria-label="Next recipient">
                ›
              </button>
            </span>
          )}
        </header>
        <div className="ml-letter">
          <dl className="mono">
            <dt>To</dt>
            <dd>{sample.name ? sample.name + " <" + sample.email + ">" : sample.email}</dd>
            <dt>Subject</dt>
            <dd>
              <b>{render(subject, sample) || "—"}</b>
            </dd>
          </dl>
          <div className="ml-body">{render(body, sample) || <span className="ed-hint">Your message appears here, filled in for each person.</span>}</div>
        </div>
      </aside>
    </div>
  );
}

function People({ onMail }) {
  const book = useBook();
  const [q, setQ] = useState("");
  const [src, setSrc] = useState("all");
  const [paste, setPaste] = useState("");
  const list = book.filter((c) => (src === "all" || c.sources.includes(src)) && (!q || (c.email + " " + c.name + " " + c.tags.join(" ")).toLowerCase().includes(q.toLowerCase())));
  const add = () => {
    const rows = parseContacts(paste);
    const bad = rows.filter((r) => !validEmail(r.email)).length;
    const n = mail.addContacts(rows);
    toast(n ? "Added " + n + " contact" + (n === 1 ? "" : "s") : "Nobody new", { sub: bad ? bad + " line" + (bad === 1 ? "" : "s") + " skipped" : "", icon: n ? "✓" : "!" });
    if (n) setPaste("");
  };
  const exportCsv = () => {
    const rows = [["email", "name", "sources", "tags", "unsubscribed"], ...book.map((c) => [c.email, c.name, c.sources.join(";"), c.tags.join(";"), c.unsub ? "yes" : ""])];
    downloadText("infra-blocks-contacts.csv", rows.map((r) => r.join(",")).join("\n") + "\n");
  };
  return (
    <>
      <div className="ml-people">
        <div className="card mac form">
          <p className="eyebrow">Add people</p>
          <textarea
            rows={5}
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            placeholder={"Paste a CSV (email,name,tags) or one address per line\npriya@company.com,Priya Shah,beta;go\nsam@startup.io"}
            aria-label="Contacts to add"
          />
          <div className="auth-row">
            <button className="btn btn-ink" disabled={!paste.trim()} onClick={add}>
              Add contacts +
            </button>
            <label className="btn btn-line">
              Upload CSV
              <input
                type="file"
                accept=".csv,text/csv,text/plain"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) setPaste(await f.text());
                }}
              />
            </label>
            <button className="btn btn-line" onClick={exportCsv}>
              Export all ↓
            </button>
          </div>
        </div>
        <div className="stats ad-stats ml-stats">
          {Object.entries(SOURCES).map(([k, l]) => (
            <button key={k} className={"stat" + (src === k ? " on" : "")} onClick={() => setSrc(src === k ? "all" : k)}>
              <b>{book.filter((c) => c.sources.includes(k)).length}</b>
              <span className="mono">{l}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="ad-bar">
        <label className="ad-search mac">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find by email, name or tag…" aria-label="Find a person" />
        </label>
        <div className="ad-acts">
          <button className="btn btn-ink" disabled={!list.length} onClick={() => onMail(src === "all" ? { kind: "pick", emails: list.map((c) => c.email) } : { kind: "source", source: src })}>
            Mail these {list.length} →
          </button>
        </div>
      </div>
      {list.length ? (
        <ul className="ad-list mac ml-list">
          {list.map((c) => (
            <li key={c.email} className={"ad-row ml-row" + (c.unsub ? " off" : "")}>
              <span className="ad-name">
                <b>
                  {c.name || c.email.split("@")[0]} {c.unsub && <i className="tag">unsubscribed</i>}
                </b>
                <small className="mono">{c.email}</small>
              </span>
              <span className="ad-langs">
                {c.sources.map((s) => (
                  <i className="tag" key={s}>
                    {SOURCES[s]}
                  </i>
                ))}
                {c.tools.map((t) => (
                  <i className="tag ad-chip" key={t}>
                    ⏳ {t}
                  </i>
                ))}
                {c.tags.map((t) => (
                  <i className="tag tag-ink" key={t}>
                    #{t}
                  </i>
                ))}
              </span>
              <span className="ad-row-acts">
                <button className="btn btn-line" onClick={() => onMail({ kind: "one", email: c.email })}>
                  Mail
                </button>
                {c.sources.includes("manual") && (
                  <button
                    className="ad-ic"
                    title="Edit tags"
                    aria-label={"Edit tags for " + c.email}
                    onClick={() => {
                      const t = window.prompt("Tags, separated by commas", c.tags.join(", "));
                      if (t != null) mail.tagContact(c.email, t.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean));
                    }}
                  >
                    #
                  </button>
                )}
                <button
                  className="ad-ic"
                  title={c.unsub ? "Subscribe again" : "Unsubscribe"}
                  aria-label={(c.unsub ? "Resubscribe " : "Unsubscribe ") + c.email}
                  onClick={() => mail.setUnsubscribed(c.email, !c.unsub)}
                >
                  {c.unsub ? "↺" : "⊘"}
                </button>
                {c.sources.includes("manual") && (
                  <button className="ad-ic danger" title="Remove contact" aria-label={"Remove " + c.email} onClick={() => mail.removeContact(c.email)}>
                    ×
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title={book.length ? "Nobody matches." : "No people yet."} />
      )}
    </>
  );
}

function Outbox() {
  const outbox = useMail((s) => s.outbox);
  const [open, setOpen] = useState(null);
  if (!outbox.length) return <Empty title="The outbox is empty." />;
  return (
    <ul className="ml-outbox">
      {outbox.map((e) => {
        const due = e.status === "scheduled" && new Date(e.sendAt) <= new Date();
        const batches = mailtoBatches(e);
        return (
          <li key={e.id} className={"card mac ml-item s-" + e.status}>
            <header>
              <button className="ad-name" onClick={() => setOpen(open === e.id ? null : e.id)} aria-expanded={open === e.id}>
                <b>{e.subject}</b>
                <small className="mono">
                  {describe(e.audience)} · {e.recipients.length} recipient{e.recipients.length === 1 ? "" : "s"} · by {e.by} · {ago(e.createdAt)}
                </small>
              </button>
              <i className={"tag ml-status" + (due ? " due" : "")}>
                {e.status === "scheduled" ? (due ? "due now" : "for " + new Date(e.sendAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })) : e.status}
                {e.deliveredBy && " · " + e.deliveredBy}
              </i>
            </header>
            {open === e.id && (
              <div className="ml-letter">
                <div className="ml-body">{render(e.body, e.recipients[0])}</div>
              </div>
            )}
            {(e.status === "queued" || e.status === "scheduled") && (
              <div className="auth-row">
                {batches.length === 1 ? (
                  <a className="btn btn-ink" href={batches[0]} onClick={() => mail.markSent(e.id, "mail app")}>
                    Open in mail app ↗
                  </a>
                ) : (
                  batches.map((href, i) => (
                    <a key={i} className="btn btn-line" href={href} onClick={() => i === batches.length - 1 && mail.markSent(e.id, "mail app")}>
                      Batch {i + 1} ↗
                    </a>
                  ))
                )}
                <button
                  className="btn btn-line"
                  onClick={() => {
                    downloadText("mail-" + e.id + ".csv", outboxCsv(e));
                    mail.markSent(e.id, "CSV export");
                    toast("CSV ready", { sub: "Personalised per person, for any bulk sender" });
                  }}
                >
                  Personalised CSV ↓
                </button>
                <button className="btn btn-line" onClick={() => mail.cancel(e.id)}>
                  Cancel
                </button>
              </div>
            )}
            {(e.status === "sent" || e.status === "cancelled") && (
              <div className="auth-row">
                <button className="ad-ic danger" title="Remove from outbox" aria-label="Remove from outbox" onClick={() => mail.removeFromOutbox(e.id)}>
                  ×
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
