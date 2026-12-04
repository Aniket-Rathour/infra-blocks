import { useSyncExternalStore } from "react";

// Who may open the workshop, and what each of them may do.
//
// There is no server yet, so this is kept in the browser like everything else.
// Passwords are never stored: each one is salted and stretched with PBKDF2
// (SHA-256, 210k rounds, WebCrypto) and only the hash is kept. That makes a
// leaked localStorage dump useless for logging in elsewhere, but it is NOT a
// security boundary: anyone with devtools on this machine can edit the store.
// When the API exists it must enforce every rule in PERMS on its side; the
// shapes below are the ones it will receive.

const KEY = "infra-blocks:staff:v1";
const SESSION = "infra-blocks:session:v1";
const ROUNDS = 210000;
export const MAX_TRIES = 5;
const LOCK_MS = 5 * 60 * 1000;
const SESSION_MS = 8 * 60 * 60 * 1000; // a working day
const LONG_MS = 14 * 24 * 60 * 60 * 1000; // "keep me signed in"
const AUDIT_MAX = 500;

// ---- roles ----
export const ROLES = {
  admin: { label: "Admin", blurb: "Everything: blocks, deleting, the team, mail and the catalogue." },
  editor: { label: "Employee", blurb: "Adds and edits blocks, publishes, answers the inbox. Cannot delete or manage people." },
};

// action -> roles allowed. The single source of truth for the UI and the store.
export const PERMS = {
  "block.create": ["admin", "editor"],
  "block.edit": ["admin", "editor"],
  "block.publish": ["admin", "editor"],
  "block.duplicate": ["admin", "editor"],
  "block.delete": ["admin"],
  "inbox.review": ["admin", "editor"],
  "catalog.export": ["admin", "editor"],
  "catalog.import": ["admin"],
  "catalog.reset": ["admin"],
  "registry.publish": ["admin"],
  "team.view": ["admin", "editor"],
  "team.manage": ["admin"],
  "mail.send": ["admin"],
  "audit.view": ["admin"],
  "analytics.view": ["admin", "editor"],
  "review.view": ["admin", "editor"],
  "review.decide": ["admin"],
};

export const can = (who, action) => !!who && who.status === "active" && (PERMS[action] || []).includes(who.role);

// ---- storage ----
// requireReview: employees' changes to anything public wait for an admin
const empty = { members: [], audit: [], lock: {}, settings: { requireReview: true } };

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

let db = { ...empty, ...read(KEY, empty) };
db.settings = { ...empty.settings, ...(db.settings || {}) };
let session = read(SESSION, null);
const listeners = new Set();
let snap = null;

function emit() {
  snap = null;
  listeners.forEach((l) => l());
}

function commit(next) {
  db = { ...db, ...next };
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* private mode: memory only */
  }
  emit();
}

function setSession(s) {
  session = s;
  try {
    if (s) localStorage.setItem(SESSION, JSON.stringify(s));
    else localStorage.removeItem(SESSION);
  } catch {
    /* ignore */
  }
  emit();
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) db = { ...empty, ...read(KEY, empty) };
    if (e.key === SESSION) session = read(SESSION, null);
    if (e.key === KEY || e.key === SESSION) emit();
  });
}

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

// the signed-in member, or null (expired, disabled or removed counts as out)
export function currentMember() {
  if (!session || Date.now() > session.exp) return null;
  const m = db.members.find((x) => x.id === session.uid);
  return m && m.status === "active" ? m : null;
}

function snapshot() {
  if (!snap) snap = { members: db.members, audit: db.audit, settings: db.settings, me: currentMember(), ready: db.members.length > 0 };
  return snap;
}

export const useStaff = (select = (s) => s) => useSyncExternalStore(subscribe, () => select(snapshot()));
export const useMe = () => useStaff((s) => s.me);
export const useCan = (action) => can(useMe(), action);

// a member as it is safe to show or export: no hash, no salt
export const publicMember = ({ hash, salt, rounds, ...m }) => m;

// ---- crypto ----
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));

async function derive(password, saltHex, rounds = ROUNDS) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unhex(saltHex), iterations: rounds }, key, 256);
  return hex(bits);
}

async function hashNew(password) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return { salt, rounds: ROUNDS, hash: await derive(password, salt) };
}

// compare without bailing out on the first different character
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// readable temporary passwords: no 0/O, 1/l/I
const ALPHA = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function tempPassword(n = 14) {
  const r = crypto.getRandomValues(new Uint32Array(n));
  let s = "";
  for (let i = 0; i < n; i++) s += ALPHA[r[i] % ALPHA.length];
  return s.slice(0, 4) + "-" + s.slice(4, 9) + "-" + s.slice(9);
}

// ---- rules ----
export const cleanId = (s) =>
  String(s || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "");

export function checkId(id, members = db.members, except) {
  if (!id) return "Pick an ID.";
  if (id.length < 3) return "IDs are at least 3 characters.";
  if (id.length > 32) return "Keep IDs under 32 characters.";
  if (members.some((m) => m.username === id && m.id !== except)) return "That ID is taken.";
  return "";
}

// returns { score 0-4, label, problems[] }; anything under 3 is refused
export function strength(pw, ctx = []) {
  const p = String(pw || "");
  const problems = [];
  if (p.length < 10) problems.push("at least 10 characters");
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  if (kinds < 2) problems.push("mix letters with numbers or symbols");
  const low = p.toLowerCase();
  if (["password", "qwerty", "123456", "admin", "letmein", "infra"].some((w) => low.includes(w))) problems.push("no common words");
  if (ctx.filter(Boolean).some((c) => c.length > 2 && low.includes(String(c).toLowerCase()))) problems.push("not your ID or name");
  if (/(.)\1{3,}/.test(p)) problems.push("no long repeats");
  let score = 0;
  if (p.length >= 10) score++;
  if (p.length >= 14) score++;
  if (kinds >= 3) score++;
  if (kinds === 4 || p.length >= 20) score++;
  if (problems.length) score = Math.min(score, 2);
  return { score, label: ["Too weak", "Weak", "Fair", "Good", "Strong"][score], problems };
}

const uid = () => "m_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function log(action, target = "", detail = "", actor = currentMember()) {
  const entry = { at: new Date().toISOString(), actor: actor ? actor.username : "system", action, target, detail };
  return [entry, ...db.audit].slice(0, AUDIT_MAX);
}

function need(action) {
  const me = currentMember();
  if (!can(me, action)) throw new Error("You do not have permission to do that.");
  return me;
}

// does this person's change to a public block need an admin's yes?
export const mustReview = (who) => !!who && who.role !== "admin" && !!db.settings.requireReview;

// ---- actions ----
export const auth = {
  // the very first account: only possible while nobody exists
  async setupOwner({ username, name, email, password }) {
    if (db.members.length) throw new Error("The workshop already has an owner.");
    const id = cleanId(username);
    const bad = checkId(id, []);
    if (bad) throw new Error(bad);
    const s = strength(password, [id, name]);
    if (s.score < 3) throw new Error("Choose a stronger password: " + (s.problems[0] || "make it longer"));
    const m = {
      id: uid(),
      username: id,
      name: String(name || "").trim() || id,
      email: String(email || "").trim(),
      role: "admin",
      owner: true,
      status: "active",
      mustChange: false,
      createdAt: new Date().toISOString(),
      createdBy: "setup",
      lastLogin: new Date().toISOString(),
      ...(await hashNew(password)),
    };
    db = { ...db, members: [m] };
    commit({ members: [m], audit: log("setup", id, "Owner account created", m) });
    setSession({ uid: m.id, exp: Date.now() + SESSION_MS, at: Date.now() });
    return m;
  },

  async login(username, password, remember = false) {
    const id = cleanId(username);
    const lock = db.lock[id];
    if (lock && lock.until > Date.now()) {
      const mins = Math.ceil((lock.until - Date.now()) / 60000);
      throw new Error("Too many tries. Wait " + mins + " minute" + (mins === 1 ? "" : "s") + ".");
    }
    const m = db.members.find((x) => x.username === id);
    // hash even when the ID is unknown, so timing does not reveal which IDs exist
    const ok = m ? same(await derive(password, m.salt, m.rounds), m.hash) : (await derive(password, "00".repeat(16)), false);
    if (!ok) {
      const tries = (lock && lock.until <= Date.now() ? 0 : lock?.tries || 0) + 1;
      const next = { ...db.lock, [id]: { tries, until: tries >= MAX_TRIES ? Date.now() + LOCK_MS : 0 } };
      commit({ lock: next, audit: log("login.fail", id, tries >= MAX_TRIES ? "Locked for 5 minutes" : "Wrong ID or password", null) });
      throw new Error(tries >= MAX_TRIES ? "Too many tries. Locked for 5 minutes." : "Wrong ID or password." + (MAX_TRIES - tries <= 2 ? " " + (MAX_TRIES - tries) + " tries left." : ""));
    }
    if (m.status !== "active") {
      commit({ audit: log("login.blocked", id, "Account disabled", null) });
      throw new Error("This account is switched off. Ask an admin.");
    }
    const lockLeft = { ...db.lock };
    delete lockLeft[id];
    const members = db.members.map((x) => (x.id === m.id ? { ...x, lastLogin: new Date().toISOString() } : x));
    db = { ...db, members };
    commit({ members, lock: lockLeft, audit: log("login", id, remember ? "Kept signed in" : "", m) });
    setSession({ uid: m.id, exp: Date.now() + (remember ? LONG_MS : SESSION_MS), at: Date.now(), long: !!remember });
    return m;
  },

  logout() {
    const me = currentMember();
    if (me) commit({ audit: log("logout", me.username, "", me) });
    setSession(null);
  },

  // keep a working session alive while someone is busy in the editor
  touch() {
    if (session && !session.long && session.exp - Date.now() < SESSION_MS / 2 && currentMember())
      setSession({ ...session, exp: Date.now() + SESSION_MS });
  },

  async changePassword(current, next) {
    const me = currentMember();
    if (!me) throw new Error("Sign in again.");
    if (!same(await derive(current, me.salt, me.rounds), me.hash)) throw new Error("Your current password is wrong.");
    if (current === next) throw new Error("Pick a password you have not used here.");
    const s = strength(next, [me.username, me.name]);
    if (s.score < 3) throw new Error("Choose a stronger password: " + (s.problems[0] || "make it longer"));
    const h = await hashNew(next);
    commit({
      members: db.members.map((x) => (x.id === me.id ? { ...x, ...h, mustChange: false, passwordAt: new Date().toISOString() } : x)),
      audit: log("password.change", me.username),
    });
  },

  updateProfile(patch) {
    const me = currentMember();
    if (!me) throw new Error("Sign in again.");
    const clean = { name: String(patch.name ?? me.name).trim() || me.username, email: String(patch.email ?? me.email).trim() };
    commit({ members: db.members.map((x) => (x.id === me.id ? { ...x, ...clean } : x)), audit: log("profile", me.username) });
  },

  // admin adds a person; returns the one-time password to hand over
  async addMember({ username, name, email, role = "editor", password }) {
    need("team.manage");
    const id = cleanId(username);
    const bad = checkId(id);
    if (bad) throw new Error(bad);
    if (!ROLES[role]) throw new Error("Unknown role.");
    const pw = password || tempPassword();
    if (password && strength(password, [id, name]).score < 3) throw new Error("That password is too weak to hand out.");
    const me = currentMember();
    const m = {
      id: uid(),
      username: id,
      name: String(name || "").trim() || id,
      email: String(email || "").trim(),
      role,
      status: "active",
      mustChange: true,
      createdAt: new Date().toISOString(),
      createdBy: me.username,
      lastLogin: null,
      ...(await hashNew(pw)),
    };
    commit({ members: [...db.members, m], audit: log("member.add", id, ROLES[role].label) });
    return { member: publicMember(m), password: pw };
  },

  async resetPassword(memberId) {
    const me = need("team.manage");
    const m = db.members.find((x) => x.id === memberId);
    if (!m) throw new Error("No such person.");
    if (m.id === me.id) throw new Error("Change your own password from your profile.");
    const pw = tempPassword();
    const h = await hashNew(pw);
    const lock = { ...db.lock };
    delete lock[m.username];
    commit({
      members: db.members.map((x) => (x.id === m.id ? { ...x, ...h, mustChange: true } : x)),
      lock,
      audit: log("member.reset", m.username, "New temporary password"),
    });
    return pw;
  },

  setRole(memberId, role) {
    const me = need("team.manage");
    const m = db.members.find((x) => x.id === memberId);
    if (!m || !ROLES[role]) throw new Error("Nothing to change.");
    if (m.owner) throw new Error("The owner is always an admin.");
    if (m.id === me.id) throw new Error("You cannot change your own role.");
    commit({ members: db.members.map((x) => (x.id === m.id ? { ...x, role } : x)), audit: log("member.role", m.username, ROLES[role].label) });
  },

  setActive(memberId, on) {
    const me = need("team.manage");
    const m = db.members.find((x) => x.id === memberId);
    if (!m) throw new Error("No such person.");
    if (m.owner || m.id === me.id) throw new Error("You cannot switch this account off.");
    commit({
      members: db.members.map((x) => (x.id === m.id ? { ...x, status: on ? "active" : "disabled" } : x)),
      audit: log(on ? "member.enable" : "member.disable", m.username),
    });
  },

  removeMember(memberId) {
    const me = need("team.manage");
    const m = db.members.find((x) => x.id === memberId);
    if (!m) return;
    if (m.owner || m.id === me.id) throw new Error("You cannot remove this account.");
    commit({ members: db.members.filter((x) => x.id !== m.id), audit: log("member.remove", m.username) });
  },

  setSetting(key, value) {
    need("team.manage");
    commit({ settings: { ...db.settings, [key]: value }, audit: log("settings", key, String(value)) });
  },

  // something worth remembering happened elsewhere (blocks, mail, catalogue)
  record(action, target, detail) {
    if (!currentMember()) return;
    commit({ audit: log(action, target, detail) });
  },

  clearAudit() {
    need("audit.view");
    commit({ audit: log("audit.clear", "", "Activity log cleared").slice(0, 1) });
  },
};

export { need };
