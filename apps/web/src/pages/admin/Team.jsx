import { useMemo, useState } from "react";
import Page, { Empty, PageHead } from "../../components/Page.jsx";
import { toast } from "../../components/Toast.jsx";
import { auth, can, cleanId, checkId, ROLES, useMe, useStaff } from "../../lib/auth.js";
import { copyText, downloadText } from "../../lib/dom.js";
import { validEmail } from "../../lib/store.js";
import { useAllBlocks } from "../../lib/store.js";
import Bar from "./Bar.jsx";
import { Meter, PasswordInput } from "./Gate.jsx";
import "./admin.css";

const when = (d) =>
  d ? new Date(d).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "never";

const ago = (d) => {
  if (!d) return "never";
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  return Math.floor(s / 86400) + "d ago";
};

// One-time password card: shown once, then gone for good.
function Handover({ who, password, onClose }) {
  const text = "infra-blocks workshop\nAddress: " + window.location.origin + "/admin\nID: " + who + "\nTemporary password: " + password + "\n(you will choose your own on first sign-in)";
  return (
    <div className="tm-handover mac" role="status">
      <p className="eyebrow">Hand this over · shown only once</p>
      <dl className="mono">
        <dt>ID</dt>
        <dd>{who}</dd>
        <dt>Temporary password</dt>
        <dd>
          <b>{password}</b>
        </dd>
      </dl>
      <p className="ed-hint">They sign in at /admin and must pick their own password straight away. Nobody, you included, can see it again.</p>
      <div className="auth-row">
        <button
          className="btn btn-ink"
          onClick={() => {
            copyText(text);
            toast("Copied", { sub: "Send it somewhere private" });
          }}
        >
          Copy sign-in details
        </button>
        <button className="btn btn-line" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}

function AddMember({ onAdded }) {
  const [f, setF] = useState({ username: "", name: "", email: "", role: "editor", own: false, password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => {
    setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
    setErr("");
  };
  const id = cleanId(f.username);
  const idErr = f.username ? checkId(id) : "";
  const submit = async (e) => {
    e.preventDefault();
    if (f.email && !validEmail(f.email)) return setErr("That email does not look right.");
    setBusy(true);
    try {
      const r = await auth.addMember({ ...f, password: f.own ? f.password : undefined });
      onAdded(r);
      setF({ username: "", name: "", email: "", role: "editor", own: false, password: "" });
      toast("Added to the team", { sub: r.member.name });
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="tm-add card mac form" onSubmit={submit} noValidate>
      <p className="eyebrow">Add someone</p>
      <div className="tm-grid">
        <label className={"field" + (idErr ? " bad" : "")}>
          <span>ID they sign in with</span>
          <input value={f.username} onChange={set("username")} placeholder="priya" spellCheck={false} autoCapitalize="none" />
          {idErr ? <em>{idErr}</em> : f.username && id !== f.username && <small className="mono gate-hint">Saved as “{id}”</small>}
        </label>
        <label className="field">
          <span>Name</span>
          <input value={f.name} onChange={set("name")} placeholder="Priya Shah" />
        </label>
        <label className="field">
          <span>Email (optional)</span>
          <input type="email" value={f.email} onChange={set("email")} placeholder="priya@company.com" />
        </label>
        <label className="field">
          <span>Role</span>
          <select value={f.role} onChange={set("role")}>
            {Object.entries(ROLES).map(([k, r]) => (
              <option key={k} value={k}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="ed-hint">{ROLES[f.role].blurb}</p>
      <label className="ed-check">
        <input type="checkbox" checked={f.own} onChange={set("own")} />
        <span>I will set the first password myself (otherwise one is generated)</span>
      </label>
      {f.own && (
        <label className="field">
          <span>First password</span>
          <PasswordInput value={f.password} onChange={set("password")} auto="new-password" />
          <Meter pw={f.password} ctx={[id, f.name]} />
        </label>
      )}
      {err && <p className="gate-err" role="alert">{err}</p>}
      <button className="btn btn-ink" type="submit" disabled={busy || !id || !!idErr}>
        {busy ? "Adding…" : "Add to the team +"}
      </button>
    </form>
  );
}

export function Team() {
  const me = useMe();
  const members = useStaff((s) => s.members);
  const blocks = useAllBlocks();
  const manage = can(me, "team.manage");
  const [handover, setHandover] = useState(null);

  const work = useMemo(() => {
    const w = {};
    blocks.forEach((b) => {
      if (b.createdBy) (w[b.createdBy] ||= { made: 0, touched: 0 }).made++;
      if (b.updatedBy) (w[b.updatedBy] ||= { made: 0, touched: 0 }).touched++;
    });
    return w;
  }, [blocks]);

  const act = async (fn, ok) => {
    try {
      const r = await fn();
      if (ok) toast(ok);
      return r;
    } catch (x) {
      toast("Not done", { sub: x.message, icon: "!" });
    }
  };

  const sorted = [...members].sort((a, b) => (b.owner ? 1 : 0) - (a.owner ? 1 : 0) || (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "admin" ? -1 : 1));

  return (
    <Page className="admin" cta={false}>
      <Bar tab="team" />
      <PageHead
        eyebrow={"Team · " + members.length + (members.length === 1 ? " person" : " people")}
        title={
          <>
            The <i>crew.</i>
          </>
        }
        lede="Admins run the place. Employees add and edit blocks and work the inbox; only admins can delete a block, manage people or send mail."
      />

      {handover && <Handover {...handover} onClose={() => setHandover(null)} />}
      {manage && <AddMember onAdded={(r) => setHandover({ who: r.member.username, password: r.password })} />}

      <ul className="tm-list ad-list mac">
        <li className="ad-head mono tm-row" aria-hidden="true">
          <span>Person</span>
          <span>Role</span>
          <span>Blocks</span>
          <span>Last seen</span>
          <span />
        </li>
        {sorted.map((m) => {
          const self = m.id === me.id;
          const locked = m.owner || self;
          return (
            <li key={m.id} className={"tm-row ad-row" + (m.status !== "active" ? " off" : "")}>
              <span className="tm-who">
                <span className="ad-av" aria-hidden="true">
                  {m.name
                    .split(/\s+/)
                    .map((w) => w[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
                <span>
                  <b>
                    {m.name} {self && <i className="tag">you</i>} {m.owner && <i className="tag tag-ink">owner</i>}
                    {m.status !== "active" && <i className="tag">off</i>}
                    {m.mustChange && <i className="tag">awaiting first sign-in</i>}
                  </b>
                  <small className="mono">
                    {m.username}
                    {m.email && " · " + m.email}
                  </small>
                </span>
              </span>
              <span>
                {manage && !locked ? (
                  <select className="tm-role" value={m.role} aria-label={"Role for " + m.name} onChange={(e) => act(() => auth.setRole(m.id, e.target.value), "Role changed")}>
                    {Object.entries(ROLES).map(([k, r]) => (
                      <option key={k} value={k}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="mono">{ROLES[m.role].label}</span>
                )}
              </span>
              <span className="ad-n mono">
                {(work[m.username]?.made || 0) + " made · " + (work[m.username]?.touched || 0) + " edited"}
              </span>
              <span className="ad-date mono" title={when(m.lastLogin)}>
                {ago(m.lastLogin)}
              </span>
              <span className="ad-row-acts">
                {manage && !locked && (
                  <>
                    <button
                      className="ad-ic"
                      title="Reset password"
                      aria-label={"Reset password for " + m.name}
                      onClick={async () => {
                        if (!window.confirm("Give " + m.name + " a new temporary password? Their current one stops working now.")) return;
                        const pw = await act(() => auth.resetPassword(m.id));
                        if (pw) setHandover({ who: m.username, password: pw });
                      }}
                    >
                      ⚿
                    </button>
                    <button
                      className={"ad-pub" + (m.status === "active" ? " on" : "")}
                      role="switch"
                      aria-checked={m.status === "active"}
                      onClick={() => act(() => auth.setActive(m.id, m.status !== "active"), m.status === "active" ? "Switched off" : "Switched on")}
                    >
                      {m.status === "active" ? "Active" : "Off"}
                    </button>
                    <button
                      className="ad-ic danger"
                      title="Remove from the team"
                      aria-label={"Remove " + m.name}
                      onClick={() => window.confirm("Remove " + m.name + " from the team? Blocks they made stay.") && act(() => auth.removeMember(m.id), "Removed")}
                    >
                      ×
                    </button>
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {!manage && <p className="ad-foot mono">Only admins can add or change people.</p>}
    </Page>
  );
}

const LABEL = {
  setup: "set up the workshop",
  login: "signed in",
  "login.fail": "failed sign-in",
  "login.blocked": "blocked sign-in",
  logout: "signed out",
  "password.change": "changed their password",
  profile: "updated their profile",
  "member.add": "added",
  "member.reset": "reset the password of",
  "member.role": "changed the role of",
  "member.enable": "switched on",
  "member.disable": "switched off",
  "member.remove": "removed",
  "block.create": "created",
  "block.edit": "edited",
  "block.delete": "deleted",
  "block.publish": "published",
  "block.unpublish": "unpublished",
  "catalog.import": "imported a catalogue",
  "catalog.reset": "reset the catalogue",
  "inbox.accepted": "accepted submission",
  "inbox.declined": "declined submission",
  "mail.send": "sent mail",
  "mail.queue": "queued mail",
  "registry.publish": "published the registry",
  "audit.clear": "cleared the log",
  "review.request": "asked for review of",
  "review.approve": "approved",
  "review.changes": "requested changes on",
  "review.withdraw": "withdrew the review of",
  settings: "changed the setting",
};

const KIND = (a) => (a.startsWith("login.fail") || a === "login.blocked" ? "bad" : a.startsWith("block.delete") || a.endsWith("remove") ? "warn" : a.split(".")[0]);

export function Activity() {
  const audit = useStaff((s) => s.audit);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("all");
  const list = audit.filter(
    (e) => (kind === "all" || e.action.startsWith(kind)) && (!q || (e.actor + " " + e.action + " " + e.target + " " + e.detail).toLowerCase().includes(q.toLowerCase())),
  );
  const fails = audit.filter((e) => e.action === "login.fail" && Date.now() - new Date(e.at) < 86400000).length;
  return (
    <Page className="admin" cta={false}>
      <Bar tab="activity" />
      <PageHead
        eyebrow={"Activity · " + audit.length + " events"}
        title={
          <>
            Who did <i>what.</i>
          </>
        }
        lede="Every sign-in, edit, publish and delete, newest first. Kept for the last 500 events."
      />
      {fails > 0 && (
        <p className="tm-alert mac" role="status">
          ⚠ {fails} failed sign-in{fails === 1 ? "" : "s"} in the last 24 hours.
        </p>
      )}
      <div className="ad-bar">
        <label className="ad-search mac">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by person, block or action…" aria-label="Filter activity" />
        </label>
        <div className="ad-seg mac" role="group" aria-label="Kind">
          {[
            ["all", "All"],
            ["block", "Blocks"],
            ["login", "Sign-ins"],
            ["member", "Team"],
            ["mail", "Mail"],
          ].map(([k, l]) => (
            <button key={k} className={kind === k ? "on" : ""} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {l}
            </button>
          ))}
        </div>
        <div className="ad-acts">
          <button className="btn btn-line" onClick={() => downloadText("infra-blocks-activity.json", JSON.stringify(audit, null, 2) + "\n")}>
            Export ↓
          </button>
          <button className="btn btn-line" onClick={() => window.confirm("Clear the whole activity log?") && auth.clearAudit()}>
            Clear
          </button>
        </div>
      </div>
      {list.length ? (
        <ol className="tm-log mac">
          {list.map((e, i) => (
            <li key={e.at + i} data-k={KIND(e.action)}>
              <i aria-hidden="true" />
              <p>
                <b>{e.actor}</b> {LABEL[e.action] || e.action} {e.target && <code>{e.target}</code>}
                {e.detail && <small> · {e.detail}</small>}
              </p>
              <time className="mono" dateTime={e.at} title={when(e.at)}>
                {ago(e.at)}
              </time>
            </li>
          ))}
        </ol>
      ) : (
        <Empty title="Nothing here yet." />
      )}
    </Page>
  );
}

export function Profile() {
  const me = useMe();
  const [p, setP] = useState({ name: me.name, email: me.email || "" });
  const [f, setF] = useState({ current: "", next: "", again: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const change = async (e) => {
    e.preventDefault();
    if (f.next !== f.again) return setErr("The two new passwords are different.");
    setBusy(true);
    try {
      await auth.changePassword(f.current, f.next);
      setF({ current: "", next: "", again: "" });
      setErr("");
      toast("Password changed");
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page className="admin" cta={false}>
      <Bar tab="me" />
      <PageHead
        eyebrow={me.username + " · " + ROLES[me.role].label}
        title={
          <>
            Your <i>desk.</i>
          </>
        }
        lede={ROLES[me.role].blurb}
      />
      <div className="tm-two">
        <form
          className="card mac form tm-add"
          onSubmit={(e) => {
            e.preventDefault();
            if (p.email && !validEmail(p.email)) return toast("Check the email", { icon: "!" });
            auth.updateProfile(p);
            toast("Profile saved");
          }}
        >
          <p className="eyebrow">Profile</p>
          <label className="field">
            <span>Name</span>
            <input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
          </label>
          <label className="field">
            <span>Email</span>
            <input type="email" value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} />
          </label>
          <p className="ed-hint mono">
            ID {me.username} · joined {when(me.createdAt)} · added by {me.createdBy}
          </p>
          <button className="btn btn-ink">Save profile</button>
        </form>
        <form className="card mac form tm-add" onSubmit={change} noValidate>
          <p className="eyebrow">Password</p>
          <label className="field">
            <span>Current password</span>
            <PasswordInput value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} />
          </label>
          <label className="field">
            <span>New password</span>
            <PasswordInput value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} auto="new-password" />
            <Meter pw={f.next} ctx={[me.username, me.name]} />
          </label>
          <label className="field">
            <span>New password again</span>
            <PasswordInput value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} auto="new-password" />
          </label>
          {err && <p className="gate-err">{err}</p>}
          <button className="btn btn-ink" disabled={busy}>
            {busy ? "Saving…" : "Change password"}
          </button>
        </form>
      </div>
    </Page>
  );
}
