import { useSyncExternalStore } from "react";
import { auth, need } from "./auth.js";
import { getState } from "./store.js";

// The admin's mail room. People come from everywhere the site collects an email
// (newsletter, waitlists, submissions, sign-ups, the team) plus a hand-kept
// contact list. With no mail service yet a message is composed, rendered per
// person and put in the outbox; "sending" hands it to your own mail app or a
// CSV. When the API lands, the outbox entries are the exact jobs it will run:
//   { id, subject, body, audience, recipients: [{ email, name }], status, ... }

const KEY = "infra-blocks:mail:v1";
const empty = { contacts: [], outbox: [], templates: [], unsubscribed: [] };

const load = () => {
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(KEY) || "null") };
  } catch {
    return { ...empty };
  }
};
let db = load();
const listeners = new Set();
function commit(patch) {
  db = { ...db, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* memory only */
  }
  listeners.forEach((l) => l());
}
if (typeof window !== "undefined")
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) {
      db = load();
      listeners.forEach((l) => l());
    }
  });
const subscribe = (l) => (listeners.add(l), () => listeners.delete(l));
export const useMail = (sel = (s) => s) => useSyncExternalStore(subscribe, () => sel(db));

export const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || "").trim());
const norm = (e) => String(e || "").trim().toLowerCase();
const uid = (p) => p + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export const SOURCES = {
  newsletter: "Newsletter",
  waitlist: "Waitlists",
  submitter: "Submitted a block",
  user: "Signed-up users",
  staff: "Team",
  manual: "Added by hand",
};

// one row per address, every place it came from merged into `sources`
export function audienceBook(staff = []) {
  const s = getState();
  const book = new Map();
  const add = (email, name, source, extra) => {
    const e = norm(email);
    if (!validEmail(e)) return;
    const cur = book.get(e) || { email: e, name: "", sources: [], tags: [], tools: [] };
    if (name && !cur.name) cur.name = name;
    if (!cur.sources.includes(source)) cur.sources.push(source);
    if (extra?.tags) cur.tags = [...new Set([...cur.tags, ...extra.tags])];
    if (extra?.tool) cur.tools = [...new Set([...cur.tools, extra.tool])];
    book.set(e, cur);
  };
  if (s.newsletter) add(s.newsletter, s.user?.email === norm(s.newsletter) ? s.user.name : "", "newsletter");
  Object.entries(s.waitlist || {}).forEach(([tool, email]) => add(email, "", "waitlist", { tool }));
  (s.submissions || []).forEach((x) => add(x.email, "", "submitter"));
  if (s.user?.email) add(s.user.email, s.user.name, "user");
  staff.filter((m) => m.status === "active" && m.email).forEach((m) => add(m.email, m.name, "staff"));
  db.contacts.forEach((c) => add(c.email, c.name, "manual", { tags: c.tags }));
  const off = new Set(db.unsubscribed);
  return [...book.values()].map((c) => ({ ...c, unsub: off.has(c.email) })).sort((a, b) => a.email.localeCompare(b.email));
}

// who a given audience reaches. Unsubscribed people are always left out
// unless the mail is to the team (account mail, not marketing).
export function resolveAudience(aud, book) {
  let list;
  if (aud.kind === "one") list = book.filter((c) => c.email === norm(aud.email));
  else if (aud.kind === "all") list = book;
  else if (aud.kind === "source") list = book.filter((c) => c.sources.includes(aud.source));
  else if (aud.kind === "tag") list = book.filter((c) => c.tags.includes(aud.tag));
  else if (aud.kind === "pick") list = book.filter((c) => (aud.emails || []).includes(c.email));
  else list = [];
  if (aud.kind === "one" && !list.length && validEmail(aud.email)) list = [{ email: norm(aud.email), name: aud.name || "", sources: [], tags: [], tools: [] }];
  const team = aud.kind === "source" && aud.source === "staff";
  return list.filter((c) => team || aud.kind === "one" || !c.unsub);
}

export const describe = (aud) =>
  aud.kind === "one"
    ? aud.email
    : aud.kind === "all"
      ? "Everyone"
      : aud.kind === "source"
        ? SOURCES[aud.source]
        : aud.kind === "tag"
          ? "#" + aud.tag
          : (aud.emails || []).length + " picked";

// {{first}} {{name}} {{email}} {{site}} {{unsubscribe}} ; unknown tags are left as written
export const TAGS = ["first", "name", "email", "site", "unsubscribe", "date"];
export function render(text, c) {
  const name = c.name || c.email.split("@")[0];
  const site = typeof window !== "undefined" ? window.location.origin : "";
  const vars = {
    first: name.split(/[\s._-]+/)[0].replace(/^./, (m) => m.toUpperCase()),
    name,
    email: c.email,
    site,
    unsubscribe: site + "/#/unsubscribe?e=" + encodeURIComponent(c.email),
    date: new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }),
  };
  return String(text || "").replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (k in vars ? vars[k] : m));
}

export const STARTERS = [
  {
    id: "t-new-blocks",
    name: "New blocks this week",
    subject: "{{first}}, fresh blocks just landed",
    body: "Hi {{first}},\n\nA few new blocks went live this week:\n\n• \n• \n• \n\nEach one drops into your project with `npx infra-blocks add <id>` or one click in the editor extension.\n\nHappy shipping,\nThe infra-blocks team\n\nNot for you any more? {{unsubscribe}}",
  },
  {
    id: "t-tool-ready",
    name: "Waitlist: it's ready",
    subject: "It's here. You asked first.",
    body: "Hi {{first}},\n\nYou joined the waitlist, so you get it first. It's live now at {{site}}.\n\nReply to this mail and tell us what breaks.\n\n— infra-blocks\n\n{{unsubscribe}}",
  },
  {
    id: "t-accepted",
    name: "Your submission was accepted",
    subject: "Your block made the cut",
    body: "Hi {{first}},\n\nThanks for the block you sent in. We've accepted it; it's being polished now and will go live soon with your name on it.\n\n— infra-blocks",
  },
  {
    id: "t-team",
    name: "Team note",
    subject: "Workshop: ",
    body: "Hi {{first}},\n\n\n\n— sent from the workshop",
  },
];

const record = (a, t, d) => auth.record(a, t, d);

export const mail = {
  addContacts(rows) {
    need("mail.send");
    const have = new Set(db.contacts.map((c) => c.email));
    const clean = [];
    rows.forEach((r) => {
      const email = norm(r.email);
      if (!validEmail(email) || have.has(email)) return;
      have.add(email);
      clean.push({ email, name: String(r.name || "").trim(), tags: (r.tags || []).map((t) => String(t).trim().toLowerCase()).filter(Boolean), addedAt: new Date().toISOString() });
    });
    if (clean.length) commit({ contacts: [...db.contacts, ...clean] });
    return clean.length;
  },
  removeContact(email) {
    need("mail.send");
    commit({ contacts: db.contacts.filter((c) => c.email !== norm(email)) });
  },
  tagContact(email, tags) {
    need("mail.send");
    commit({ contacts: db.contacts.map((c) => (c.email === norm(email) ? { ...c, tags } : c)) });
  },
  setUnsubscribed(email, off) {
    const e = norm(email);
    commit({ unsubscribed: off ? [...new Set([...db.unsubscribed, e])] : db.unsubscribed.filter((x) => x !== e) });
  },
  saveTemplate(t) {
    need("mail.send");
    const id = t.id && !t.id.startsWith("t-") ? t.id : uid("tpl");
    const row = { ...t, id };
    commit({ templates: db.templates.some((x) => x.id === id) ? db.templates.map((x) => (x.id === id ? row : x)) : [row, ...db.templates] });
    return row;
  },
  deleteTemplate(id) {
    need("mail.send");
    commit({ templates: db.templates.filter((x) => x.id !== id) });
  },
  // put a message in the outbox; returns the entry
  queue({ subject, body, audience, recipients, sendAt }) {
    const me = need("mail.send");
    if (!subject.trim()) throw new Error("Write a subject.");
    if (!body.trim()) throw new Error("Write something to send.");
    if (!recipients.length) throw new Error("Nobody to send to.");
    const entry = {
      id: uid("mail"),
      subject,
      body,
      audience,
      recipients: recipients.map((r) => ({ email: r.email, name: r.name || "" })),
      status: sendAt ? "scheduled" : "queued",
      sendAt: sendAt || null,
      by: me.username,
      createdAt: new Date().toISOString(),
      deliveredBy: null,
    };
    commit({ outbox: [entry, ...db.outbox].slice(0, 200) });
    record("mail.queue", describe(audience), recipients.length + " recipient" + (recipients.length === 1 ? "" : "s") + " · " + subject);
    return entry;
  },
  markSent(id, how) {
    need("mail.send");
    const e = db.outbox.find((x) => x.id === id);
    commit({ outbox: db.outbox.map((x) => (x.id === id ? { ...x, status: "sent", sentAt: new Date().toISOString(), deliveredBy: how } : x)) });
    if (e) record("mail.send", describe(e.audience), how + " · " + e.subject);
  },
  cancel(id) {
    need("mail.send");
    commit({ outbox: db.outbox.map((x) => (x.id === id ? { ...x, status: "cancelled" } : x)) });
  },
  removeFromOutbox(id) {
    need("mail.send");
    commit({ outbox: db.outbox.filter((x) => x.id !== id) });
  },
};

// mail apps choke on very long mailto links; split recipients into BCC batches
export function mailtoBatches(entry, size = 40) {
  const out = [];
  for (let i = 0; i < entry.recipients.length; i += size) {
    const chunk = entry.recipients.slice(i, i + size);
    const one = entry.recipients.length === 1;
    const c = chunk[0];
    const subject = one ? render(entry.subject, c) : entry.subject.replace(/\{\{[^}]+\}\}/g, "").replace(/\s+,/g, ",").replace(/^[\s,]+/, "");
    const body = one ? render(entry.body, c) : render(entry.body, { email: "you@example.com", name: "there" }).replace(/you@example\.com/g, "");
    const to = one ? c.email : "";
    const bcc = one ? "" : "&bcc=" + encodeURIComponent(chunk.map((r) => r.email).join(","));
    out.push("mailto:" + encodeURIComponent(to) + "?subject=" + encodeURIComponent(subject) + bcc + "&body=" + encodeURIComponent(body));
  }
  return out;
}

const csvCell = (v) => (/[",\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
// one row per person with subject and body already personalised: ready for any bulk sender
export function outboxCsv(entry) {
  const rows = [["email", "name", "subject", "body"]];
  entry.recipients.forEach((r) => rows.push([r.email, r.name, render(entry.subject, r), render(entry.body, r)]));
  return rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

// "email,name,tags" with or without a header; tags split on ; or |
export function parseContacts(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];
  const head = lines[0].toLowerCase();
  const hasHead = /email/.test(head) && !validEmail(head.split(/[,;\t]/)[0]);
  const cols = hasHead ? head.split(/[,;\t]/).map((h) => h.trim()) : ["email", "name", "tags"];
  return lines.slice(hasHead ? 1 : 0).map((l) => {
    const cells = l.split(/[,\t]/).map((c) => c.trim().replace(/^"|"$/g, ""));
    const get = (k) => cells[cols.indexOf(k)] || "";
    // a bare list of addresses works too
    const email = get("email") || cells.find(validEmail) || "";
    return { email, name: get("name"), tags: get("tags").split(/[;|]/) };
  });
}
