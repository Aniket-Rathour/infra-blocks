import { useSyncExternalStore } from "react";

// What people do with blocks, as a stream of small events.
// Today the stream stays in this browser (the dashboard shows this browser's
// traffic, plus optional sample traffic to design against). When the API
// exists, `track` will also POST each event; nothing else changes.
//
//   { t: epoch ms, e: "view"|"copy"|"download"|"save"|"unsave"|"search"|"install"|"submit"|"subscribe",
//     id?: block id, lang?: language, q?: search text, n?: result count, s?: 1 when sample data }

const KEY = "infra-blocks:events:v1";
const MAX = 6000;
const load = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
};
let events = load();
const listeners = new Set();
let saveTimer = null;
function commit(next) {
  events = next.length > MAX ? next.slice(next.length - MAX) : next;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(events));
    } catch {
      /* full or private: keep in memory */
    }
  }, 200);
  listeners.forEach((l) => l());
}
const subscribe = (l) => (listeners.add(l), () => listeners.delete(l));
export const useEvents = () => useSyncExternalStore(subscribe, () => events);

// the block on screen, so a copy button deep in a component knows what was copied
let context = { id: null, lang: null };
export const setContext = (id, lang) => (context = { id, lang });

export function track(e, props = {}) {
  if (typeof window === "undefined") return;
  const ev = { t: Date.now(), e, ...(context.id && !("id" in props) ? { id: context.id, lang: context.lang } : {}), ...props };
  // the same search typed letter by letter is one search
  const last = events[events.length - 1];
  if (e === "search" && last && last.e === "search" && ev.t - last.t < 4000 && String(ev.q).startsWith(String(last.q).slice(0, 2))) return commit([...events.slice(0, -1), ev]);
  commit([...events, ev]);
}

// ---- sample traffic, clearly marked, for designing the dashboard ----
export function addSample(blocks) {
  const now = Date.now();
  const day = 86400000;
  const out = [];
  // a few blocks are popular, most are not (roughly Zipf)
  const weight = blocks.map((b, i) => ({ b, w: 1 / (i + 1.4) }));
  const total = weight.reduce((s, x) => s + x.w, 0);
  const pick = () => {
    let r = Math.random() * total;
    for (const x of weight) if ((r -= x.w) <= 0) return x.b;
    return weight[0].b;
  };
  const QUERIES = ["retry", "rate limit", "jwt", "csrf", "cors", "webhook", "logger", "oauth", "s3 upload", "feature flags", "retry", "jwt refresh", "redis lock", "password", "idempotency", "graphql auth"];
  for (let d = 29; d >= 0; d--) {
    const grow = 1 + (29 - d) / 18; // traffic grows over the month
    const weekend = new Date(now - d * day).getDay() % 6 === 0 ? 0.55 : 1;
    const views = Math.round((18 + Math.random() * 14) * grow * weekend);
    for (let i = 0; i < views; i++) {
      const b = pick();
      const t = now - d * day - Math.random() * day;
      const lang = b.languages[Math.random() < 0.6 ? 0 : Math.floor(Math.random() * b.languages.length)];
      out.push({ t, e: "view", id: b.id, lang, s: 1 });
      if (Math.random() < 0.34) out.push({ t: t + 9000, e: "copy", id: b.id, lang, s: 1 });
      if (Math.random() < 0.09) out.push({ t: t + 12000, e: "download", id: b.id, lang, s: 1 });
      if (Math.random() < 0.07) out.push({ t: t + 15000, e: "install", id: b.id, lang, s: 1 });
      if (Math.random() < 0.05) out.push({ t: t + 4000, e: "save", id: b.id, s: 1 });
    }
    for (let i = 0; i < Math.round(views / 4); i++) {
      const q = QUERIES[Math.floor(Math.random() * QUERIES.length)];
      const known = blocks.some((b) => (b.id + " " + b.title + " " + (b.tags || []).join(" ")).toLowerCase().includes(q.split(" ")[0]));
      out.push({ t: now - d * day - Math.random() * day, e: "search", q, n: known ? 1 + Math.floor(Math.random() * 3) : 0, s: 1 });
    }
  }
  commit([...events.filter((x) => !x.s), ...out].sort((a, b) => a.t - b.t));
  return out.length;
}

export const clearSample = () => commit(events.filter((x) => !x.s));
export const clearAll = () => commit([]);
export const hasSample = (list) => list.some((x) => x.s);

// ---- numbers the dashboard shows ----
export function summarize(list, days = 30) {
  const day = 86400000;
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  const from = end.getTime() - days * day;
  const prevFrom = from - days * day;
  const cur = list.filter((x) => x.t > from);
  const prev = list.filter((x) => x.t > prevFrom && x.t <= from);
  const count = (l, e) => l.filter((x) => x.e === e).length;
  const kinds = ["view", "copy", "download", "install", "save", "search"];
  const totals = Object.fromEntries(kinds.map((k) => [k, { now: count(cur, k), before: count(prev, k) }]));

  const series = Array.from({ length: days }, (_, i) => {
    const s = from + i * day;
    const l = cur.filter((x) => x.t > s && x.t <= s + day);
    return { day: new Date(s + day / 2), view: count(l, "view"), copy: count(l, "copy"), install: count(l, "install") };
  });

  const per = {};
  cur.forEach((x) => {
    if (!x.id) return;
    const r = (per[x.id] ||= { id: x.id, view: 0, copy: 0, download: 0, install: 0, save: 0, langs: {} });
    if (x.e in r) r[x.e]++;
    if (x.lang && (x.e === "copy" || x.e === "install" || x.e === "download")) r.langs[x.lang] = (r.langs[x.lang] || 0) + 1;
  });
  const blocks = Object.values(per)
    .map((r) => ({ ...r, take: r.copy + r.download + r.install, rate: r.view ? (r.copy + r.download + r.install) / r.view : 0 }))
    .sort((a, b) => b.take - a.take || b.view - a.view);

  const langs = {};
  cur.forEach((x) => x.lang && x.e !== "view" && (langs[x.lang] = (langs[x.lang] || 0) + 1));

  const q = {};
  cur.filter((x) => x.e === "search" && x.q).forEach((x) => {
    const k = String(x.q).trim().toLowerCase();
    const r = (q[k] ||= { q: k, n: 0, empty: 0 });
    r.n++;
    if (x.n === 0) r.empty++;
  });
  const searches = Object.values(q).sort((a, b) => b.n - a.n);

  return { totals, series, blocks, langs, searches, missing: searches.filter((s) => s.empty / s.n > 0.5), sample: hasSample(cur), events: cur.length };
}
