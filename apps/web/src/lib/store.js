import { useSyncExternalStore } from "react";
import { SEED, normalize } from "../data/blocks.js";
import { auth, currentMember, need } from "./auth.js";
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
  saveBlock(raw) {
    const cur = state.catalog || SEED;
    const i = cur.findIndex((b) => b.id === raw.id);
    const me = need(i < 0 ? "block.create" : "block.edit");
    const prev = cur[i];
    const stamped = {
      ...raw,
      createdBy: prev?.createdBy || raw.createdBy || me.username,
      updatedBy: me.username,
    };
    const next = i < 0 ? [stamped, ...cur] : cur.map((b) => (b.id === raw.id ? stamped : b));
    set({ catalog: next });
    auth.record(i < 0 ? "block.create" : "block.edit", raw.id, "v" + (raw.version || "1.0.0"));
  },
  deleteBlock(id) {
    need("block.delete");
    set((s) => ({ catalog: (s.catalog || SEED).filter((b) => b.id !== id), saved: s.saved.filter((x) => x !== id) }));
    auth.record("block.delete", id);
  },
  setPublished(id, on) {
    const me = need("block.publish");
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
