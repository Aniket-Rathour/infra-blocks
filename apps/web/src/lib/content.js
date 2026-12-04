import { useSyncExternalStore } from "react";
import { SEED_DOCS } from "../data/docs.js";
import { STACKS as SEED_STACKS } from "../data/stacks.js";
import { SEED_ROADMAP } from "../data/roadmap.js";
import { SEED_TOOLS } from "../data/tools.js";

// The words and plans on the site (docs, stacks, roadmap, integrations) as the
// admin has left them. Each part is null until the admin changes it, and then
// the whole list lives here, in the browser, ready to move to a database.

const KEY = "infra-blocks:content:v1";

export const SEEDS = { docs: SEED_DOCS, stacks: SEED_STACKS, roadmap: SEED_ROADMAP, tools: SEED_TOOLS };

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return { docs: null, stacks: null, roadmap: null, tools: null, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { docs: null, stacks: null, roadmap: null, tools: null };
  }
}

let state = load();
const listeners = new Set();

function emit() {
  listeners.forEach((l) => l());
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* private mode: memory only */
  }
}

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) {
      state = load();
      emit();
    }
  });
}

const pick = (kind) => state[kind] || SEEDS[kind];

export const getDocs = () => pick("docs");
export const getStacks = () => pick("stacks");
export const getRoadmap = () => pick("roadmap");
export const getTools = () => pick("tools");

export const useDocs = () => useSyncExternalStore(subscribe, getDocs);
export const useStacks = () => useSyncExternalStore(subscribe, getStacks);
export const useRoadmap = () => useSyncExternalStore(subscribe, getRoadmap);
export const useTools = () => useSyncExternalStore(subscribe, getTools);
export const useIsCustom = (kind) => useSyncExternalStore(subscribe, () => state[kind] !== null);

export const docById = (id) => getDocs().find((d) => d.id === id);
export const stackById = (id) => getStacks().find((s) => s.id === id);

export const content = {
  save(kind, value) {
    state = { ...state, [kind]: value };
    persist();
    emit();
  },
  reset(kind) {
    state = { ...state, [kind]: null };
    persist();
    emit();
  },
};
