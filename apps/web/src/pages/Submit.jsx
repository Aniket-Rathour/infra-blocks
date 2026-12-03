import { useState } from "react";
import Page, { PageHead } from "../components/Page.jsx";
import { toast } from "../components/Toast.jsx";
import { categories, LANGUAGES } from "../data/blocks.js";
import { findBlock as blockById } from "../lib/store.js";
import { actions, useStore, validEmail } from "../lib/store.js";
import { Link } from "../lib/route.jsx";
import "./pages.css";

const blank = (user, improve) => ({
  title: improve ? "Improve: " + (blockById(improve)?.title || improve) : "",
  category: improve ? blockById(improve)?.category || "Auth" : "Auth",
  language: improve ? blockById(improve)?.language || "Go" : "Go",
  problem: "",
  code: "",
  email: user?.email || "",
});

function check(f) {
  const e = {};
  if (f.title.trim().length < 3) e.title = "Give it a short name, at least 3 characters.";
  if (f.problem.trim().length < 20) e.problem = "Describe the problem in a sentence or two (20+ characters).";
  if (!validEmail(f.email)) e.email = "We need a valid email to follow up.";
  return e;
}

const fmt = (iso) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export default function Submit({ query }) {
  const user = useStore((s) => s.user);
  const subs = useStore((s) => s.submissions);
  const [f, setF] = useState(() => blank(user, query.improve));
  const [errors, setErrors] = useState({});
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(null);

  const set = (k) => (e) => {
    const next = { ...f, [k]: e.target.value };
    setF(next);
    if (tried) setErrors(check(next));
  };

  const field = (k, label, input, hint) => (
    <label className={"field" + (errors[k] ? " bad" : "")}>
      <span>{label}</span>
      {input}
      {errors[k] ? <em>{errors[k]}</em> : hint ? <small>{hint}</small> : null}
    </label>
  );

  return (
    <Page className="submit">
      <PageHead
        plate="reach"
        eyebrow="Contribute"
        title={
          <>
            Submit a <i>block.</i>
          </>
        }
        lede="Propose code you keep rewriting, or a better version of a block that exists. Every submission is reviewed in public."
      >
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link> / <Link to="/roadmap">Roadmap</Link> / <b>Submit</b>
        </nav>
      </PageHead>

      <div className="submit-layout">
        {done ? (
          <div className="card mac submit-done">
            <span className="wl-check big" aria-hidden="true">
              ✓
            </span>
            <p className="eyebrow">Received · {done.id}</p>
            <h2>
              Thanks. <i>It is in review.</i>
            </h2>
            <p>
              We will write to <b>{done.email}</b> when someone has looked at <b>{done.title}</b>. Usually within a week.
            </p>
            <div className="empty-acts" style={{ justifyContent: "flex-start" }}>
              <button
                className="btn btn-ink"
                onClick={() => {
                  setDone(null);
                  setF(blank(user));
                  setTried(false);
                  setErrors({});
                }}
              >
                Submit another
              </button>
              <Link className="btn btn-line" to="/browse">
                Back to blocks
              </Link>
            </div>
          </div>
        ) : (
          <form
            className="form card mac"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setTried(true);
              const errs = check(f);
              setErrors(errs);
              if (Object.keys(errs).length) {
                toast("A few fields need a look", { icon: "!" });
                return;
              }
              const item = actions.submit({ ...f, title: f.title.trim(), email: f.email.trim() });
              setDone(item);
              toast("Submission received", { sub: item.title });
            }}
          >
            {field("title", "Block name", <input value={f.title} onChange={set("title")} placeholder="e.g. Webhook signatures" />)}
            <div className="form-row">
              {field(
                "category",
                "Category",
                <select value={f.category} onChange={set("category")}>
                  {categories.slice(1).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                  <option>Other</option>
                </select>,
              )}
              {field(
                "language",
                "Language",
                <select value={f.language} onChange={set("language")}>
                  {LANGUAGES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                  <option>Python</option>
                  <option>Rust</option>
                </select>,
              )}
            </div>
            {field(
              "problem",
              "The problem it solves",
              <textarea value={f.problem} onChange={set("problem")} placeholder="What do people keep getting wrong, and how does this block get it right?" />,
              f.problem.length + " characters",
            )}
            {field(
              "code",
              "Code (optional)",
              <textarea className="mono" value={f.code} onChange={set("code")} placeholder="Paste a first version, or leave this empty." spellCheck={false} />,
              "A rough first version is fine.",
            )}
            {field("email", "Your email", <input type="email" value={f.email} onChange={set("email")} placeholder="you@company.com" />)}
            <div className="form-foot">
              <small>By submitting you agree to share this code under the library's license.</small>
              <button className="btn btn-ink" type="submit">
                Submit for review ↗
              </button>
            </div>
          </form>
        )}

        <aside className="submit-side">
          <div className="card mac">
            <p className="eyebrow">A good block</p>
            <ul className="check-list">
              <li>Solves one problem that shows up everywhere</li>
              <li>Fits in one file, ideally under 150 lines</li>
              <li>Handles the edge cases, not just the happy path</li>
              <li>Comes with tests and honest notes</li>
            </ul>
            <Link className="arrow-link" to="/docs/writing-a-block">
              Read the guide <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="card mac">
            <p className="eyebrow">Your submissions · {subs.length}</p>
            {subs.length ? (
              <ul className="sub-list">
                {subs.map((s) => (
                  <li key={s.id}>
                    <div>
                      <b>{s.title}</b>
                      <small className="mono">
                        {s.category} · {s.language} · {fmt(s.at)}
                      </small>
                    </div>
                    <span className="tag">{s.status}</span>
                    <button
                      className="sub-x"
                      aria-label={"Withdraw " + s.title}
                      onClick={() => {
                        actions.withdraw(s.id);
                        toast("Submission withdrawn", { sub: s.title });
                      }}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Nothing yet. Your first one will show up here.</p>
            )}
          </div>
        </aside>
      </div>
    </Page>
  );
}
