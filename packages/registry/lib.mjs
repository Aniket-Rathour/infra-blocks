// Catalogue (what the admin edits) -> registry (what tools install from).
// Shared by build.mjs and the admin's "Publish registry" button, so both make
// byte-identical files.
import { exportsOf } from "../core/src/exports.js";

const SCHEMA = "https://infra-blocks.dev/schema/registry.json";

// what a block gives you per language, read from the code itself
function exportMap(b) {
  const out = {};
  for (const lang of b.languages) {
    const v = b.variants[lang];
    if (!v) continue;
    const e = exportsOf(lang, v.code);
    if (e.names.length) out[lang] = e.names;
  }
  return out;
}

const fileMap = (b) =>
  Object.fromEntries(
    b.languages.filter((l) => b.variants[l]).map((l) => [l, [b.variants[l].filename, ...(b.variants[l].files || []).map((f) => f.path)]]),
  );

export function buildRegistry(catalog, { version = "0.0.0", name = "infra-blocks", includeDrafts = false, stacks = [] } = {}) {
  const warnings = [];
  const live = catalog.filter((b) => includeDrafts || b.published !== false);
  const ids = new Set(live.map((b) => b.id));
  const blocks = live.map((raw) => {
    const languages = (raw.languages || []).filter((l) => raw.variants && raw.variants[l]);
    if (!languages.length) warnings.push(raw.id + " has no code; skipped from installs.");
    (raw.requires || []).forEach((r) => !ids.has(r) && warnings.push(raw.id + " requires " + r + ", which is not published."));
    // full block: what an install needs, nothing the admin UI keeps for itself
    const { history, createdBy, updatedBy, published, pending, review, ...rest } = raw; // eslint-disable-line no-unused-vars
    return { ...rest, languages, version: raw.version || "1.0.0", license: raw.license || "MIT" };
  });
  const index = {
    $schema: SCHEMA,
    name,
    version,
    generated: new Date().toISOString(),
    count: blocks.length,
    blocks: blocks.map((b) => ({
      id: b.id,
      title: b.title,
      category: b.category,
      note: b.note || "",
      tags: b.tags || [],
      version: b.version,
      license: b.license,
      updated: b.updated || "",
      deps: b.deps || "",
      languages: b.languages,
      exports: exportMap(b),
      files: fileMap(b),
      requires: b.requires || [],
      options: (b.options || []).map((o) => ({ id: o.id, label: o.label, type: o.type, default: o.default, help: o.help || "", choices: o.choices.map((c) => ({ id: c.id, label: c.label })) })),
      presets: (b.presets || []).map((p) => ({ id: p.id, label: p.label, values: p.values })),
      url: "blocks/" + b.id + ".json",
    })),
    // a stack only ships if every block in it is published
    stacks: stacks
      .filter((s) => {
        const missing = s.blocks.filter((id) => !ids.has(id));
        if (missing.length) warnings.push("stack " + s.id + " skipped: " + missing.join(", ") + " not published.");
        return !missing.length;
      })
      .map(({ tone, ...s }) => ({ ...s, presets: s.presets || {} })), // eslint-disable-line no-unused-vars
  };
  return { index, blocks, warnings };
}
