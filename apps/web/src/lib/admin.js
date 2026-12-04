import { cleanPath } from "./files.js";
import { LANGUAGES } from "../data/blocks.js";
import { applyHunks, diffHunks, hunksFor, resolveCode, choiceOf } from "./patch.js";

// Everything the admin editor needs to know about a block that is not UI:
// names, starter files, and the checks that stop a half-made block going live.

// The workshop has no link anywhere on the site. You get there by typing this
// address, then signing in with a staff ID and password (lib/auth.js).
export const ADMIN = "/admin";

export const slug = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

export const EXT = { Go: "go", TypeScript: "ts", Python: "py", Rust: "rs", Java: "java", Ruby: "rb", PHP: "php", "C#": "cs", Kotlin: "kt", Swift: "swift" };
const COMMENT = { Python: "#", Ruby: "#" };

// "retry-backoff" -> retry_backoff.py / retry-backoff.ts / retry_backoff.go ...
export function defaultFile(lang, id) {
  const base = id || "block";
  const name = ["Python", "Go", "Rust", "Ruby"].includes(lang) ? base.replace(/-/g, "_") : base;
  return name + "." + (EXT[lang] || "txt");
}

export const starter = (lang, title) => {
  const c = COMMENT[lang] || "//";
  return c + " " + (title || "Your block") + "\n" + c + " Write the main version here. Options edit this code later.\n";
};

export function emptyBlock() {
  return {
    id: "",
    title: "",
    category: "Reliability",
    note: "",
    about: "",
    notes: [],
    deps: "none",
    tags: [],
    license: "MIT",
    version: "0.1.0",
    published: false,
    updated: new Date().toISOString().slice(0, 10),
    languages: ["TypeScript"],
    variants: { TypeScript: { filename: "", code: "", usage: "", tests: "" } },
    options: [],
    presets: [],
  };
}

export function newOption(type, taken) {
  let n = 1;
  while (taken.includes((type === "toggle" ? "toggle-" : "choice-") + n)) n++;
  const id = (type === "toggle" ? "toggle-" : "choice-") + n;
  return type === "toggle"
    ? {
        id,
        label: "New toggle",
        help: "",
        type: "toggle",
        default: "off",
        choices: [
          { id: "off", label: "Off" },
          { id: "on", label: "On" },
        ],
        patches: {},
      }
    : {
        id,
        label: "New choice",
        help: "",
        type: "select",
        default: "a",
        choices: [
          { id: "a", label: "Option A" },
          { id: "b", label: "Option B" },
        ],
        patches: {},
      };
}

// A copy that is safe to edit.
export const clone = (x) => JSON.parse(JSON.stringify(x));

export const nextVersion = (v) => {
  const m = String(v || "0.1.0").match(/^(\d+)\.(\d+)\.(\d+)$/);
  return m ? m[1] + "." + m[2] + "." + (+m[3] + 1) : "0.1.0";
};

// What an option choice does to the code, line by line, for the admin to read.
export function diffRows(base, text) {
  const a = String(base ?? "").split("\n");
  const b = String(text ?? "").split("\n");
  const rows = [];
  let i = 0;
  for (const h of diffHunks(a, b)) {
    for (; i < h.at; i++) rows.push({ t: " ", s: a[i] });
    for (let k = 0; k < h.del; k++) rows.push({ t: "-", s: a[h.at + k] });
    i = h.at + h.del;
    h.ins.forEach((s) => rows.push({ t: "+", s }));
  }
  for (; i < a.length; i++) rows.push({ t: " ", s: a[i] });
  return rows;
}

// ---- checks ----

export function validate(d, others = []) {
  const errors = []; // block saving
  const warnings = []; // allowed, but worth a look
  const err = (where, msg) => errors.push({ where, msg });
  const warn = (where, msg) => warnings.push({ where, msg });

  if (!d.title.trim()) err("details", "Give the block a title.");
  if (!d.id) err("details", "The slug is empty.");
  else if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.id)) err("details", "The slug can only use lowercase letters, numbers and dashes.");
  else if (others.includes(d.id)) err("details", "Another block already uses the slug “" + d.id + "”.");
  if (!d.category.trim()) err("details", "Pick a category.");
  if (!d.note.trim()) err("details", "Add a one-line summary: it shows on the cards.");
  else if (d.note.length > 120) warn("details", "The summary is long. Cards read best under 120 characters.");
  if (!d.about.trim()) warn("details", "The longer description is empty.");
  if (!d.languages.length) err("code", "Add at least one language.");

  d.languages.forEach((l) => {
    const v = d.variants[l];
    if (!v || !v.code.trim()) err("code", l + ": the main code is empty.");
    if (v && !v.filename.trim()) err("code", l + ": the file needs a name.");
    if (v && v.filename && !/^[\w.\-/]+$/.test(v.filename)) err("code", l + ": the file name has odd characters.");
    const seen = new Set(v ? [v.filename] : []);
    ((v && v.files) || []).forEach((f) => {
      if (!f.path || f.path !== cleanPath(f.path)) err("code", l + ": “" + f.path + "” is not a valid path.");
      else if (seen.has(f.path)) err("code", l + ": two files share the path “" + f.path + "”.");
      seen.add(f.path);
      if (!f.code.trim()) warn("code", l + ": " + f.path + " is empty.");
    });
    if (v && !v.usage.trim()) warn("code", l + ": no usage example.");
    if (v && !v.tests.trim()) warn("code", l + ": no tests. Blocks should ship with one.");
  });

  const ids = new Set();
  d.options.forEach((o) => {
    const where = "options";
    if (!o.label.trim()) err(where, "An option has no label.");
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(o.id)) err(where, "“" + (o.label || o.id) + "”: the id must be lowercase letters, numbers and dashes.");
    if (ids.has(o.id)) err(where, "Two options share the id “" + o.id + "”.");
    ids.add(o.id);
    const cids = new Set();
    o.choices.forEach((c) => {
      if (!c.label.trim()) err(where, "“" + o.label + "”: a choice has no label.");
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.id)) err(where, "“" + o.label + "”: choice id “" + c.id + "” is not valid.");
      if (cids.has(c.id)) err(where, "“" + o.label + "”: two choices share the id “" + c.id + "”.");
      cids.add(c.id);
    });
    if (o.type === "select" && o.choices.length < 2) err(where, "“" + o.label + "” needs at least two choices.");
    if (!o.choices.some((c) => c.id === o.default)) err(where, "“" + o.label + "”: the default choice does not exist.");

    // does every non-default choice do something, in every language?
    d.languages.forEach((l) => {
      o.choices
        .filter((c) => c.id !== o.default)
        .forEach((c) => {
          const h = hunksFor(o, l, c.id);
          if (!h.length) warn(where, "“" + o.label + " → " + c.label + "” changes nothing in " + l + ".");
          else if (applyHunks(d.variants[l].code.split("\n"), h).conflicts.length) err(where, "“" + o.label + " → " + c.label + "” no longer fits the " + l + " code.");
        });
    });
  });

  // presets: the names must be unique and every pick must still exist
  const pids = new Set();
  (d.presets || []).forEach((p) => {
    const w = "presets";
    if (!p.label.trim()) err(w, "A preset has no name.");
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id)) err(w, "“" + (p.label || p.id) + "”: the id must be lowercase letters, numbers and dashes.");
    if (pids.has(p.id)) err(w, "Two presets share the id “" + p.id + "”.");
    pids.add(p.id);
    Object.entries(p.values || {}).forEach(([oid, cid]) => {
      const o = d.options.find((x) => x.id === oid);
      if (!o) warn(w, "“" + p.label + "” sets an option that no longer exists (" + oid + ").");
      else if (!o.choices.some((c) => c.id === cid)) warn(w, "“" + p.label + "” picks “" + cid + "” for “" + o.label + "”, which is gone.");
    });
    if (d.options.length && !d.options.some((o) => p.values && p.values[o.id] && p.values[o.id] !== o.default)) warn(w, "“" + p.label + "” changes nothing from the defaults.");
  });
  if ((d.presets || []).length && !d.options.length) warn("presets", "Presets need options to set.");

  // every language, every option on at once: do they still fit together?
  d.languages.forEach((l) => {
    const all = {};
    d.options.forEach((o) => {
      const alt = o.choices.find((c) => c.id !== o.default && hunksFor(o, l, c.id).length);
      if (alt) all[o.id] = alt.id;
    });
    if (Object.keys(all).length > 1) {
      const r = resolveCode(d.variants[l].code, d.options, l, all);
      if (r.conflicts.length) warn("options", l + ": some options edit the same lines, so they cannot all be on together.");
    }
  });

  return { errors, warnings };
}

export const availableLanguages = (d) => LANGUAGES.filter((l) => !d.languages.includes(l));
export { choiceOf };

// A visitor's submission, turned into a draft block the admin can finish.
export function fromSubmission(sub, taken = []) {
  const lang = LANGUAGES.includes(sub.language) ? sub.language : "TypeScript";
  let id = slug(sub.title) || "submitted-block";
  for (let n = 2; taken.includes(id); n++) id = slug(sub.title) + "-" + n;
  const d = emptyBlock();
  return {
    ...d,
    id,
    title: sub.title,
    category: sub.category || d.category,
    note: String(sub.problem || "").split(/[.\n]/)[0].slice(0, 110),
    about: sub.problem || "",
    languages: [lang],
    variants: { [lang]: { filename: defaultFile(lang, id), code: sub.code || starter(lang, sub.title), usage: "", tests: "" } },
    source: { submission: sub.id, by: sub.email },
  };
}
