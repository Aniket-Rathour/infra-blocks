// Where blocks come from. A registry is two kinds of JSON file:
//   registry.json          the index: one light entry per block (no code)
//   blocks/<id>.json       one block in full: every language, option and patch
// Served from anywhere static: GitHub raw, the website, a folder on disk.

export const DEFAULT_REGISTRY = "https://raw.githubusercontent.com/Aniket-Rathour/infra-blocks/main/packages/registry/registry.json";

const isUrl = (s) => /^https?:\/\//i.test(String(s));
const parent = (s) => String(s).replace(/[^/]*$/, "");

/**
 * openRegistry(source, { read, fetch }) -> { source, index, list(), get(id), search(q, filters) }
 * `read(path)` reads a local file as text (Node adapter supplies it); `fetch` defaults to global fetch.
 */
export async function openRegistry(source = DEFAULT_REGISTRY, io = {}) {
  const fetcher = io.fetch || globalThis.fetch;
  const load = async (where) => {
    if (isUrl(where)) {
      const res = await fetcher(where, { headers: { accept: "application/json" } });
      if (!res.ok) throw new Error("Registry answered " + res.status + " for " + where);
      return res.json();
    }
    if (!io.read) throw new Error("Cannot read local registry files here: " + where);
    return JSON.parse(await io.read(where));
  };
  const index = await load(source);
  if (!index || !Array.isArray(index.blocks)) throw new Error(source + " is not an infra-blocks registry.");
  const base = parent(source);
  const cache = new Map();

  return {
    source,
    index,
    list: () => index.blocks,
    stacks: () => index.stacks || [],
    stack: (id) => (index.stacks || []).find((s) => s.id === String(id).replace(/^stack:/, "")),
    find: (id) => index.blocks.find((b) => b.id === id),
    async get(id) {
      if (cache.has(id)) return cache.get(id);
      const entry = index.blocks.find((b) => b.id === id);
      if (!entry) {
        const near = suggest(id, index.blocks);
        throw new Error('No block called "' + id + '".' + (near ? ' Did you mean "' + near + '"?' : ""));
      }
      const full = await load(base + (entry.url || "blocks/" + id + ".json"));
      cache.set(id, full);
      return full;
    },
    search: (q, filters) => search(index.blocks, q, filters),
  };
}

// small, forgiving search: every word must hit title, id, tags, category or note
export function search(blocks, q = "", { category, language, tag } = {}) {
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  return blocks
    .filter((b) => (!category || b.category.toLowerCase() === category.toLowerCase()) && (!language || b.languages.some((l) => l.toLowerCase() === language.toLowerCase())) && (!tag || (b.tags || []).includes(tag)))
    .map((b) => {
      const hay = { id: b.id, title: b.title.toLowerCase(), tags: (b.tags || []).join(" "), cat: b.category.toLowerCase(), note: (b.note || "").toLowerCase(), ex: Object.values(b.exports || {}).flat().join(" ").toLowerCase() };
      let score = 0;
      for (const w of words) {
        const s = (hay.id.includes(w) ? 4 : 0) + (hay.title.includes(w) ? 4 : 0) + (hay.tags.includes(w) ? 3 : 0) + (hay.ex.includes(w) ? 3 : 0) + (hay.cat.includes(w) ? 2 : 0) + (hay.note.includes(w) ? 1 : 0);
        if (!s) return null;
        score += s;
      }
      return { b, score };
    })
    .filter(Boolean)
    .sort((x, y) => y.score - x.score || x.b.title.localeCompare(y.b.title))
    .map((x) => x.b);
}

// "retry" -> "retry-backoff"; typo-tolerant enough for "circut-breaker"
export function suggest(id, blocks) {
  const q = String(id).toLowerCase();
  const pre = blocks.find((b) => b.id.startsWith(q) || b.id.split("-").includes(q));
  if (pre) return pre.id;
  let best = null;
  let bestD = Infinity;
  for (const b of blocks) {
    const d = lev(q, b.id);
    if (d < bestD) (bestD = d), (best = b.id);
  }
  return bestD <= Math.max(2, Math.floor(q.length / 4)) ? best : null;
}

function lev(a, b) {
  const m = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return m[a.length][b.length];
}
