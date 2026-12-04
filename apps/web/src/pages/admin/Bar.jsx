import { auth, can, ROLES, useMe } from "../../lib/auth.js";
import { ADMIN } from "../../lib/admin.js";
import { useStore } from "../../lib/store.js";
import { go, Link } from "../../lib/route.jsx";
import { toast } from "../../components/Toast.jsx";

// The strip across the top of every workshop page: where you are, who you are.
const TABS = [
  ["", "Blocks", null],
  ["inbox", "Inbox", "inbox.review"],
  ["review", "Review", "review.view"],
  ["analytics", "Analytics", "analytics.view"],
  ["content", "Content", "content.edit"],
  ["team", "Team", "team.view"],
  ["mail", "Mail", "mail.send"],
  ["activity", "Activity", "audit.view"],
];

export default function Bar({ tab = "" }) {
  const me = useMe();
  const inbox = useStore((s) => s.submissions.filter((x) => x.status === "In review").length);
  const review = useStore((s) => (s.catalog || []).filter((b) => b.pending && b.pending.status === "pending").length);
  if (!me) return null;
  const badge = { inbox, review };
  const initials = me.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="ad-topbar mac">
      <Link to="/" className="ad-brand" title="Back to the public site">
        <span className="ad-brand-mark" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
        <span>
          infra-blocks <small className="mono">workshop</small>
        </span>
      </Link>
      <nav className="ad-tabs" aria-label="Workshop">
        {TABS.filter(([, , perm]) => !perm || can(me, perm)).map(([k, label]) => (
          <Link key={k} to={ADMIN + (k ? "/" + k : "")} className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined}>
            {label}
            {badge[k] > 0 && <b className="ad-tabn">{badge[k]}</b>}
          </Link>
        ))}
      </nav>
      <div className="ad-me">
        <Link to={ADMIN + "/me"} className={"ad-who" + (tab === "me" ? " on" : "")} title="Your profile and password">
          <span className="ad-av" aria-hidden="true">
            {initials}
          </span>
          <span>
            <b>{me.name}</b>
            <small className="mono">
              {me.username} · {ROLES[me.role].label}
            </small>
          </span>
        </Link>
        <button
          className="ad-ic"
          title="Sign out"
          aria-label="Sign out"
          onClick={() => {
            auth.logout();
            toast("Signed out");
            go(ADMIN);
          }}
        >
          ⏻
        </button>
      </div>
    </div>
  );
}
