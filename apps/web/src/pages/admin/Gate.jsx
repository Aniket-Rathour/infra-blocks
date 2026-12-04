import { useEffect, useState } from "react";
import Page from "../../components/Page.jsx";
import { toast } from "../../components/Toast.jsx";
import { auth, can, cleanId, ROLES, strength, useStaff } from "../../lib/auth.js";
import { ADMIN } from "../../lib/admin.js";
import { Link } from "../../lib/route.jsx";
import "../pages.css";
import "./admin.css";

// Everything under /admin passes through here. Three doors, in order:
//   nobody exists yet  -> create the owner account (only ever once)
//   not signed in      -> staff ID + password
//   temporary password -> choose your own before anything else
export default function Gate({ children, need }) {
  const { ready, me } = useStaff();

  // a busy editor should not be signed out mid-sentence
  useEffect(() => {
    if (!me) return;
    const t = setInterval(() => auth.touch(), 60000);
    const on = () => auth.touch();
    window.addEventListener("keydown", on, { passive: true });
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", on);
    };
  }, [me]);

  if (!ready) return <Setup />;
  if (!me) return <Login />;
  if (me.mustChange) return <FirstPassword me={me} />;
  if (need && !can(me, need))
    return (
      <Shell
        eyebrow={me.username + " · " + ROLES[me.role].label}
        title={
          <>
            Admins <i>only.</i>
          </>
        }
        sub="This part of the workshop is for admins. If you need it, ask one to change your role."
      >
        <div className="auth-row">
          <Link className="btn btn-ink" to={ADMIN}>
            Back to the blocks
          </Link>
          <button className="btn btn-line" aria-label="Sign out" onClick={() => auth.logout()}>
            Sign out
          </button>
        </div>
      </Shell>
    );
  return children;
}

function Shell({ eyebrow, title, sub, children, note }) {
  return (
    <Page className="auth gate" narrow cta={false}>
      <div className="auth-card mac">
        <span className="brand-mark auth-mark" aria-hidden="true">
          <i /> <i /> <i /> <i />
        </span>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {sub && <p className="auth-sub">{sub}</p>}
        {children}
      </div>
      <p className="auth-note mono">{note || "Staff only. Accounts are kept in this browser until the API exists."}</p>
    </Page>
  );
}

export function PasswordInput({ value, onChange, auto = "current-password", placeholder, id }) {
  const [show, setShow] = useState(false);
  return (
    <span className="auth-pw">
      <input id={id} type={show ? "text" : "password"} value={value} onChange={onChange} autoComplete={auto} placeholder={placeholder} />
      <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>
        {show ? "Hide" : "Show"}
      </button>
    </span>
  );
}

export function Meter({ pw, ctx }) {
  if (!pw) return null;
  const s = strength(pw, ctx);
  return (
    <span className="pw-meter" data-s={s.score}>
      {[0, 1, 2, 3].map((k) => (
        <i key={k} className={k < s.score ? "on" : ""} />
      ))}
      <small className="mono">{s.problems.length ? s.label + " · " + s.problems[0] : s.label}</small>
    </span>
  );
}

function useForm(init) {
  const [f, setF] = useState(init);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => {
    setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
    setErr("");
  };
  const run = (fn) => async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      await fn();
    } catch (x) {
      setErr(x.message || String(x));
    } finally {
      setBusy(false);
    }
  };
  return { f, set, err, setErr, busy, run };
}

function Setup() {
  const { f, set, err, setErr, busy, run } = useForm({ username: "", name: "", email: "", password: "", again: "" });
  const submit = run(async () => {
    if (f.password !== f.again) return setErr("The two passwords are different.");
    const m = await auth.setupOwner(f);
    toast("Workshop is yours", { sub: "Signed in as " + m.username });
  });
  return (
    <Shell
      eyebrow="First run"
      title={
        <>
          Claim the <i>workshop.</i>
        </>
      }
      sub="Nobody owns this workshop yet. The account you make now is the owner: the only one who can delete blocks, add employees and send mail. There are no default passwords."
    >
      <form className="form" onSubmit={submit} noValidate>
        <label className="field">
          <span>Admin ID</span>
          <input value={f.username} onChange={set("username")} autoComplete="username" placeholder="aniket" spellCheck={false} />
          {f.username && cleanId(f.username) !== f.username && <small className="mono gate-hint">Will be saved as “{cleanId(f.username)}”</small>}
        </label>
        <label className="field">
          <span>Your name</span>
          <input value={f.name} onChange={set("name")} autoComplete="name" placeholder="Aniket Rathour" />
        </label>
        <label className="field">
          <span>Email (for replies to mail you send)</span>
          <input type="email" value={f.email} onChange={set("email")} autoComplete="email" placeholder="you@company.com" />
        </label>
        <label className="field">
          <span>Password</span>
          <PasswordInput value={f.password} onChange={set("password")} auto="new-password" placeholder="10+ characters, mixed" />
          <Meter pw={f.password} ctx={[f.username, f.name]} />
        </label>
        <label className="field">
          <span>Password again</span>
          <PasswordInput value={f.again} onChange={set("again")} auto="new-password" />
        </label>
        {err && <p className="gate-err" role="alert">{err}</p>}
        <button className="btn btn-ink auth-go" type="submit" disabled={busy}>
          {busy ? "Locking it in…" : "Create owner account"}
        </button>
      </form>
    </Shell>
  );
}

function Login() {
  const { f, set, err, busy, run } = useForm({ username: "", password: "", remember: false });
  const submit = run(async () => {
    const m = await auth.login(f.username, f.password, f.remember);
    toast("Welcome back", { sub: m.name });
  });
  return (
    <Shell
      eyebrow="Staff only"
      title={
        <>
          The <i>workshop.</i>
        </>
      }
      sub="Sign in with the ID and password you were given."
    >
      <form className="form" onSubmit={submit} noValidate>
        <label className="field">
          <span>ID</span>
          <input value={f.username} onChange={set("username")} autoComplete="username" autoFocus spellCheck={false} autoCapitalize="none" />
        </label>
        <label className="field">
          <span>Password</span>
          <PasswordInput value={f.password} onChange={set("password")} />
        </label>
        <label className="ed-check gate-remember">
          <input type="checkbox" checked={f.remember} onChange={set("remember")} />
          <span>Keep me signed in on this device for 14 days</span>
        </label>
        {err && <p className="gate-err" role="alert">{err}</p>}
        <button className="btn btn-ink auth-go" type="submit" disabled={busy || !f.username || !f.password}>
          {busy ? "Checking…" : "Sign in"}
        </button>
      </form>
      <p className="auth-switch">Forgot your password? Ask an admin to reset it.</p>
    </Shell>
  );
}

function FirstPassword({ me }) {
  const { f, set, err, setErr, busy, run } = useForm({ current: "", next: "", again: "" });
  const submit = run(async () => {
    if (f.next !== f.again) return setErr("The two new passwords are different.");
    await auth.changePassword(f.current, f.next);
    toast("Password set", { sub: "Welcome aboard, " + me.name.split(" ")[0] });
  });
  return (
    <Shell
      eyebrow={"Signed in as " + me.username}
      title={
        <>
          Make it <i>yours.</i>
        </>
      }
      sub="You signed in with a temporary password. Pick your own before you start; the temporary one stops working."
    >
      <form className="form" onSubmit={submit} noValidate>
        <label className="field">
          <span>Temporary password</span>
          <PasswordInput value={f.current} onChange={set("current")} />
        </label>
        <label className="field">
          <span>New password</span>
          <PasswordInput value={f.next} onChange={set("next")} auto="new-password" placeholder="10+ characters, mixed" />
          <Meter pw={f.next} ctx={[me.username, me.name]} />
        </label>
        <label className="field">
          <span>New password again</span>
          <PasswordInput value={f.again} onChange={set("again")} auto="new-password" />
        </label>
        {err && <p className="gate-err" role="alert">{err}</p>}
        <button className="btn btn-ink auth-go" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Set password and continue"}
        </button>
        <button type="button" className="btn btn-line" onClick={() => auth.logout()}>
          Sign out
        </button>
      </form>
    </Shell>
  );
}
