import { useState } from "react";
import Page, { PageHead } from "../components/Page.jsx";
import { toast } from "../components/Toast.jsx";
import { actions, useAllBlocks, useStore, validEmail } from "../lib/store.js";
import { go, goBlock, Link } from "../lib/route.jsx";
import { useTools } from "../lib/content.js";
import "./pages.css";

export default function Account() {
  const TOOLS = useTools();
  const s = useStore();
  const all = useAllBlocks();
  const user = s.user;
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [bad, setBad] = useState(false);

  if (!user)
    return (
      <Page className="account" narrow cta={false}>
        <div className="auth-card mac">
          <p className="eyebrow">Account</p>
          <h1>
            You are <i>signed out.</i>
          </h1>
          <p className="auth-sub">Sign in to keep your saved blocks, votes and submissions together.</p>
          <div className="auth-row">
            <button className="btn btn-ink" onClick={() => go("/login")}>
              Sign in
            </button>
            <button className="btn btn-line" onClick={() => go("/signup")}>
              Create an account
            </button>
          </div>
        </div>
      </Page>
    );

  const saved = s.saved.map((id) => all.find((b) => b.id === id)).filter(Boolean);
  const dirty = name.trim() !== user.name || email.trim() !== user.email;

  return (
    <Page className="account">
      <PageHead
        eyebrow={"Member since " + new Date(user.since).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        title={
          <>
            Hello, <i>{user.name.split(" ")[0]}.</i>
          </>
        }
        lede="Everything you have saved, voted for and submitted, in one place."
      >
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link> / <b>Account</b>
        </nav>
      </PageHead>

      <div className="stats">
        <button className="stat" onClick={() => go("/saved")}>
          <b>{s.saved.length}</b>
          <span className="mono">saved ↗</span>
        </button>
        <button className="stat" onClick={() => go("/submit")}>
          <b>{s.submissions.length}</b>
          <span className="mono">submitted ↗</span>
        </button>
        <button className="stat" onClick={() => go("/roadmap")}>
          <b>{Object.keys(s.votes).length}</b>
          <span className="mono">votes ↗</span>
        </button>
        <div className="stat">
          <b>{s.copies}</b>
          <span className="mono">copies</span>
        </div>
      </div>

      <div className="acct-grid page-section">
        <form
          className="card mac form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!validEmail(email) || name.trim().length < 2) return setBad(true);
            actions.updateUser({ name: name.trim(), email: email.trim() });
            toast("Profile saved");
          }}
        >
          <p className="eyebrow">Profile</p>
          <label className="field">
            <span>Name</span>
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setBad(false);
              }}
            />
          </label>
          <label className={"field" + (bad ? " bad" : "")}>
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setBad(false);
              }}
            />
            {bad && <em>Check the name and email.</em>}
          </label>
          <p className="acct-provider mono">Signed in with {user.provider === "github" ? "GitHub" : "email"}</p>
          <div className="form-foot">
            <button
              type="button"
              className="btn btn-line"
              onClick={() => {
                actions.signOut();
                toast("Signed out");
                go("/");
              }}
            >
              Sign out
            </button>
            <button className="btn btn-ink" type="submit" disabled={!dirty}>
              Save changes
            </button>
          </div>
        </form>

        <div className="card mac">
          <p className="eyebrow">Saved blocks</p>
          {saved.length ? (
            <ul className="acct-list">
              {saved.slice(0, 6).map((b) => (
                <li key={b.id}>
                  <button onClick={() => goBlock(b.id)}>
                    <span>{b.title}</span>
                    <small className="mono">{b.filename}</small>
                    <b aria-hidden="true">↗</b>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              None yet. <Link to="/browse">Find a block</Link> and press the star.
            </p>
          )}
          {saved.length > 6 && (
            <Link className="arrow-link" to="/saved">
              All {saved.length} saved <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>

        <div className="card mac">
          <p className="eyebrow">Waitlists</p>
          <ul className="acct-list">
            {TOOLS.map((t) => (
              <li key={t.id}>
                <button onClick={() => go("/tools/" + t.id)}>
                  <span>{t.name}</span>
                  <small className="mono">{s.waitlist[t.id] ? "✓ joined" : "not joined"}</small>
                  <b aria-hidden="true">↗</b>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="card mac acct-danger">
          <p className="eyebrow">Data on this device</p>
          <p>Saved blocks, votes, waitlists and submissions are stored in this browser until there is a backend.</p>
          <button
            className="btn btn-line"
            onClick={() => {
              if (window.confirm("Delete everything stored on this device, and sign out?")) {
                actions.reset();
                toast("All local data cleared");
                go("/");
              }
            }}
          >
            Clear all data
          </button>
        </div>
      </div>
    </Page>
  );
}
