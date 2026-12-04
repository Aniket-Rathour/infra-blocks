import { useSyncExternalStore } from "react";
import { SEED, normalize } from "../data/blocks.js";
import { auth, currentMember, mustReview, need } from "./auth.js";
import { track } from "./analytics.js";

// Everything the site remembers lives here, in localStorage. No backend yet:
// sign-in, saved blocks, waitlists, votes and submissions are all local, so
// every button works today and the shapes are ready for a real API later.

const KEY = "infra-blocks:v1";

const initial = {
  user: null, // { name, email, provider, since }
  saved: [], // block ids
  waitlist: {}, // tool id -> email
  votes: {}, // roadmap id -> true
  submissions: [], // { id, title, category, language, problem, code, email, at, status }
  newsletter: null, // email
  copies: 0,
  catalog: null, // the block library once an admin has changed it (null = the built-in seed)
};

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...initial, ...JSON.parse(raw) } : { ...initial };
  } catch {
    return { ...initial };
  }
}

let state = load();
const listeners = new Set();

function set(patch) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* private mode: keep it in memory */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

// Another tab changed something: pick it up.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) {
      state = load();
      listeners.forEach((l) => l());
    }
  });
}

export function useStore(select = (s) => s) {
  return useSyncExternalStore(subscribe, () => select(state));
}

export const getState = () => state;

// ---- the block library ----
// Blocks come from the seed until an admin edits something; after that the whole
// catalogue lives in the store (raw JSON, ready for a database table).
let lib = { src: null, all: [], live: [] };
function library(s) {
  const src = s.catalog || SEED;
  if (lib.src !== src) {
    const all = src.map(normalize);
    lib = { src, all, live: all.filter((b) => b.published !== false) };
  }
  return lib;
}
// every block, drafts included (admin)
export const useAllBlocks = () => useSyncExternalStore(subscribe, () => library(state).all);
// only published blocks (the public site)
export const useBlocks = () => useSyncExternalStore(subscribe, () => library(state).live);
export const findBlock = (id) => library(state).all.find((b) => b.id === id);
export const rawBlock = (id) => (state.catalog || SEED).find((b) => b.id === id);
export const rawCatalog = () => state.catalog || SEED;

export const actions = {
  toggleSaved(id) {
    const on = state.saved.includes(id);
    set((s) => ({ saved: on ? s.saved.filter((x) => x !== id) : [...s.saved, id] }));
    track(on ? "unsave" : "save", { id });
    return !on;
  },
  clearSaved() {
    set({ saved: [] });
  },
  signIn(user) {
    set({ user: { since: new Date().toISOString(), ...user } });
  },
  updateUser(patch) {
    set((s) => ({ user: s.user ? { ...s.user, ...patch } : s.user }));
  },
  signOut() {
    set({ user: null });
  },
  joinWaitlist(tool, email) {
    set((s) => ({ waitlist: { ...s.waitlist, [tool]: email } }));
  },
  leaveWaitlist(tool) {
    set((s) => {
      const w = { ...s.waitlist };
      delete w[tool];
      return { waitlist: w };
    });
  },
  toggleVote(id) {
    set((s) => {
      const v = { ...s.votes };
      if (v[id]) delete v[id];
      else v[id] = true;
      return { votes: v };
    });
  },
  submit(entry) {
    const item = { id: "sub-" + Date.now().toString(36), at: new Date().toISOString(), status: "In review", ...entry };
    set((s) => ({ submissions: [item, ...s.submissions] }));
    track("submit", { id: null, q: entry.title });
    return item;
  },
  setSubmissionStatus(id, status) {
    if (currentMember()) auth.record("inbox." + status.toLowerCase(), id);
    set((s) => ({ submissions: s.submissions.map((x) => (x.id === id ? { ...x, status } : x)) }));
  },
  withdraw(id) {
    set((s) => ({ submissions: s.submissions.filter((x) => x.id !== id) }));
  },
  subscribe(email) {
    set({ newsletter: email });
    track("subscribe", { id: null });
  },
  countCopy() {
    set((s) => ({ copies: s.copies + 1 }));
    track("copy");
  },
  // ---- workshop writes: every one checks the signed-in member's role ----
  // returns { queued: true } when the change went to the review queue instead of live
  saveBlock(raw, note = "") {
    const cur = state.catalog || SEED;
    const i = cur.findIndex((b) => b.id === raw.id);
    const me = need(i < 0 ? "block.create" : "block.edit");
    const prev = cur[i];
    const touchesPublic = (prev && prev.published !== false) || raw.published !== false;
    if (mustReview(me) && touchesPublic) {
      // what is live stays live; the change waits next to it
      const { pending: _p, ...wanted } = raw; // eslint-disable-line no-unused-vars
      const base = prev ? { ...prev } : { ...wanted, published: false, createdBy: me.username };
      const kind = !prev || prev.published === false ? (raw.published !== false ? "publish" : "edit") : raw.published === false ? "unpublish" : "edit";
      const entry = { ...base, pending: { snapshot: { ...wanted, updatedBy: me.username, createdBy: prev?.createdBy || me.username }, by: me.username, at: new Date().toISOString(), note, kind, status: "pending", isNew: !prev || !!prev.pending?.isNew } };
      set({ catalog: i < 0 ? [entry, ...cur] : cur.map((b) => (b.id === raw.id ? entry : b)) });
      auth.record("review.request", raw.id, kind + (note ? " · " + note : ""));
      return { queued: true };
    }
    const stamped = {
      ...raw,
      createdBy: prev?.createdBy || raw.createdBy || me.username,
      updatedBy: me.username,
    };
    const next = i < 0 ? [stamped, ...cur] : cur.map((b) => (b.id === raw.id ? stamped : b));
    set({ catalog: next });
    auth.record(i < 0 ? "block.create" : "block.edit", raw.id, "v" + (raw.version || "1.0.0"));
    return { queued: false };
  },
  approveReview(id, note = "") {
    const me = need("review.decide");
    const cur = state.catalog || SEED;
    const b = cur.find((x) => x.id === id);
    if (!b || !b.pending) return;
    const { snapshot, by, kind } = b.pending;
    const entry = { ...snapshot, review: { status: "approved", by: me.username, at: new Date().toISOString(), note, author: by } };
    set({ catalog: cur.map((x) => (x.id === id ? entry : x)) });
    auth.record("review.approve", id, kind + " by " + by + (note ? " · " + note : ""));
  },
  rejectReview(id, note) {
    const me = need("review.decide");
    const cur = state.catalog || SEED;
    set({
      catalog: cur.map((x) => (x.id === id && x.pending ? { ...x, pending: { ...x.pending, status: "changes", feedback: note, reviewer: me.username, reviewedAt: new Date().toISOString() } } : x)),
    });
    auth.record("review.changes", id, note);
  },
  withdrawReview(id) {
    const cur = state.catalog || SEED;
    const me = currentMember();
    const b = cur.find((x) => x.id === id);
    if (!b || !b.pending || !me || (b.pending.by !== me.username && me.role !== "admin")) return;
    // a brand-new block that never went live disappears with its request
    const { pending, ...rest } = b; // eslint-disable-line no-unused-vars
    set({ catalog: cur.map((x) => (x.id === id ? rest : x)) });
    auth.record("review.withdraw", id);
  },
  deleteBlock(id) {
    need("block.delete");
    set((s) => ({ catalog: (s.catalog || SEED).filter((b) => b.id !== id), saved: s.saved.filter((x) => x !== id) }));
    auth.record("block.delete", id);
  },
  setPublished(id, on) {
    const me = need("block.publish");
    if (mustReview(me)) {
      const b = (state.catalog || SEED).find((x) => x.id === id);
      return actions.saveBlock({ ...(b.pending ? b.pending.snapshot : b), published: on }, on ? "Please publish" : "Please take offline");
    }
    set((s) => ({ catalog: (s.catalog || SEED).map((b) => (b.id === id ? { ...b, published: on, updatedBy: me.username } : b)) }));
    auth.record(on ? "block.publish" : "block.unpublish", id);
  },
  importCatalog(list) {
    need("catalog.import");
    set({ catalog: list });
    auth.record("catalog.import", "", list.length + " blocks");
  },
  resetCatalog() {
    need("catalog.reset");
    set({ catalog: null });
    auth.record("catalog.reset");
  },
  reset() {
    set({ ...initial });
  },
};

export const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
