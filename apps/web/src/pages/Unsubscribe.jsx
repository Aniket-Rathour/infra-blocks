import { useState } from "react";
import Page from "../components/Page.jsx";
import { mail, useMail, validEmail } from "../lib/mail.js";
import { Link } from "../lib/route.jsx";
import "./pages.css";

// Where the {{unsubscribe}} link in every bulk mail lands. One click, no sign-in.
export default function Unsubscribe({ query }) {
  const email = String(query.e || "").trim().toLowerCase();
  const off = useMail((s) => s.unsubscribed.includes(email));
  const [done, setDone] = useState(false);
  const ok = validEmail(email);
  return (
    <Page className="auth" narrow cta={false}>
      <div className="auth-card mac">
        <p className="eyebrow">Mail settings</p>
        <h1>{!ok ? <>Link looks <i>broken.</i></> : off ? <>You're <i>out.</i></> : <>Leaving <i>already?</i></>}</h1>
        <p className="auth-sub">
          {!ok
            ? "This unsubscribe link is missing an address. Reply to any of our emails and we will take you off by hand."
            : off
              ? email + " will not get any more news from infra-blocks. Account mail (like password resets) still arrives."
              : "Stop all news and announcements to " + email + "?"}
        </p>
        <div className="auth-row">
          {ok && !off && (
            <button className="btn btn-ink" onClick={() => (mail.setUnsubscribed(email, true), setDone(true))}>
              Unsubscribe
            </button>
          )}
          {ok && off && done && (
            <button className="btn btn-line" onClick={() => mail.setUnsubscribed(email, false)}>
              Undo, keep me on
            </button>
          )}
          <Link className="btn btn-line" to="/">
            Back to the site
          </Link>
        </div>
      </div>
    </Page>
  );
}
