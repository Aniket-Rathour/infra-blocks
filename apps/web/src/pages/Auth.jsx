import { useState } from "react";
import Page from "../components/Page.jsx";
import { toast } from "../components/Toast.jsx";
import { actions, useStore, validEmail } from "../lib/store.js";
import { go, Link } from "../lib/route.jsx";
import "./pages.css";

const nameFromEmail = (email) =>
  email
    .split("@")[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");

// Sign in and sign up. There is no backend yet, so an account is kept on this
// device; the form and its checks are the real thing.
export default function Auth({ mode }) {
  const signup = mode === "signup";
  const user = useStore((s) => s.user);
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  if (user)
    return (
      <Page className="auth" narrow cta={false}>
        <div className="auth-card mac">
          <p className="eyebrow">Signed in</p>
          <h1>
            Hello, <i>{user.name.split(" ")[0]}.</i>
          </h1>
          <p className="auth-sub">You are already signed in as {user.email}.</p>
          <div className="auth-row">
            <button className="btn btn-ink" onClick={() => go("/account")}>
              Go to your account
            </button>
            <button
              className="btn btn-line"
              onClick={() => {
                actions.signOut();
                toast("Signed out");
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </Page>
    );

  const set = (k) => (e) => {
    setF({ ...f, [k]: e.target.value });
    setErrors({ ...errors, [k]: undefined });
  };

  const finish = (u) => {
    setBusy(true);
    // a short pause, so it feels like the request it will become
    setTimeout(() => {
      actions.signIn(u);
      toast(signup ? "Account created" : "Welcome back", { sub: u.email });
      go("/account");
    }, 650);
  };

  const submit = (e) => {
    e.preventDefault();
    const errs = {};
    if (signup && f.name.trim().length < 2) errs.name = "Tell us your name.";
    if (!validEmail(f.email)) errs.email = "Enter a valid email address.";
    if (f.password.length < 8) errs.password = "At least 8 characters.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    finish({ name: f.name.trim() || nameFromEmail(f.email.trim()), email: f.email.trim(), provider: "email" });
  };

  const strength = Math.min(4, [/.{8,}/, /[A-Z]/, /\d/, /[^\w]/].filter((r) => r.test(f.password)).length);

  return (
    <Page className="auth" narrow cta={false}>
      <div className="auth-card mac">
        <span className="brand-mark auth-mark" aria-hidden="true">
          <i /> <i /> <i /> <i />
        </span>
        <h1>{signup ? <>Create an <i>account.</i></> : <>Welcome <i>back.</i></>}</h1>
        <p className="auth-sub">
          {signup ? "Keep your saved blocks and submissions in one place." : "Sign in to see your saved blocks and submissions."}
        </p>

        <button
          className="btn btn-line auth-gh"
          disabled={busy}
          onClick={() => finish({ name: "GitHub Developer", email: "dev@users.noreply.github.com", provider: "github" })}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
            <path d="M12 2a10 10 0 0 0-3.16 19.5c.5.1.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.46-1.16-1.11-1.47-1.11-1.47-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.9.83.1-.65.35-1.08.63-1.33-2.22-.25-4.55-1.11-4.55-4.94 0-1.1.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.3 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.6 1.03 2.69 0 3.84-2.34 4.69-4.57 4.94.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z" />
          </svg>
          Continue with GitHub
        </button>

        <p className="auth-or mono">
          <span>or with email</span>
        </p>

        <form className="form" onSubmit={submit} noValidate>
          {signup && (
            <label className={"field" + (errors.name ? " bad" : "")}>
              <span>Name</span>
              <input value={f.name} onChange={set("name")} autoComplete="name" placeholder="Ada Lovelace" />
              {errors.name && <em>{errors.name}</em>}
            </label>
          )}
          <label className={"field" + (errors.email ? " bad" : "")}>
            <span>Email</span>
            <input type="email" value={f.email} onChange={set("email")} autoComplete="email" placeholder="you@company.com" />
            {errors.email && <em>{errors.email}</em>}
          </label>
          <label className={"field" + (errors.password ? " bad" : "")}>
            <span className="auth-pw-label">
              Password
              {!signup && (
                <button
                  type="button"
                  onClick={() =>
                    validEmail(f.email)
                      ? toast("Reset link sent", { sub: f.email.trim() })
                      : setErrors({ ...errors, email: "Enter your email first, then we can send a link." })
                  }
                >
                  Forgot?
                </button>
              )}
            </span>
            <span className="auth-pw">
              <input
                type={show ? "text" : "password"}
                value={f.password}
                onChange={set("password")}
                autoComplete={signup ? "new-password" : "current-password"}
                placeholder="8 characters or more"
              />
              <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>
                {show ? "Hide" : "Show"}
              </button>
            </span>
            {errors.password && <em>{errors.password}</em>}
            {signup && f.password && (
              <span className="pw-meter" data-s={strength}>
                {[0, 1, 2, 3].map((k) => (
                  <i key={k} className={k < strength ? "on" : ""} />
                ))}
                <small className="mono">{["Too weak", "Weak", "Fair", "Good", "Strong"][strength]}</small>
              </span>
            )}
          </label>
          <button className="btn btn-ink auth-go" type="submit" disabled={busy}>
            {busy ? "One moment…" : signup ? "Create account" : "Sign in"}
          </button>
        </form>

        <p className="auth-switch">
          {signup ? "Already have an account? " : "New here? "}
          <Link to={signup ? "/login" : "/signup"}>{signup ? "Sign in" : "Create an account"}</Link>
        </p>
      </div>
      <p className="auth-note mono">No backend yet: accounts are stored on this device only.</p>
    </Page>
  );
}
