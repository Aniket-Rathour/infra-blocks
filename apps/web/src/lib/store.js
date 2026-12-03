import { useSyncExternalStore } from "react";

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

export const actions = {
  toggleSaved(id) {
    const on = state.saved.includes(id);
    set((s) => ({ saved: on ? s.saved.filter((x) => x !== id) : [...s.saved, id] }));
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
    return item;
  },
  withdraw(id) {
    set((s) => ({ submissions: s.submissions.filter((x) => x.id !== id) }));
  },
  subscribe(email) {
    set({ newsletter: email });
  },
  countCopy() {
    set((s) => ({ copies: s.copies + 1 }));
  },
  reset() {
    set({ ...initial });
  },
};

export const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
