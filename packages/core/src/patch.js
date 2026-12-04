// Vendored from apps/web/src/lib/patch.js: keep the two in step (npm run sync-patch).

// Code options, the way an admin defines them.
//
// The admin writes the main code once. For every toggle (or every choice of a
// select) they then edit that code the way they want it to look when the
// option is on. We store only the difference, as "hunks":
//
//   { at: 4, del: 1, ins: ["new line"] }   // at base line 4, remove 1 line, add these
//
// When a visitor flips options, the hunks of every chosen option are laid over
// the base code. Hunks are plain JSON, so this is ready to live in a database.

const lines = (text) => String(text ?? "").split("\n");

// The difference between two arrays of lines, as hunks against `a`.
export function diffHunks(a, b) {
  const n = a.length;
  const m = b.length;
  // longest common subsequence, filled from the end
  const w = m + 1;
  const dp = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] = a[i] === b[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }
  const hunks = [];
  let cur = null;
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      if (cur) hunks.push(cur);
      cur = null;
      i++;
      j++;
    } else if (j < m && (i === n || dp[i * w + j + 1] >= dp[(i + 1) * w + j])) {
      cur = cur || { at: i, del: 0, ins: [] };
      cur.ins.push(b[j++]);
    } else {
      cur = cur || { at: i, del: 0, ins: [] };
      cur.del++;
      i++;
    }
  }
  if (cur) hunks.push(cur);
  return hunks;
}

// Lay hunks over base code. Returns the new lines, which of them were added
// (so the page can highlight them), and any hunks that clashed with another.
export function applyHunks(baseLines, hunks) {
  const sorted = [...(hunks || [])].sort((x, y) => x.at - y.at || x.del - y.del);
  const out = [];
  const added = [];
  const conflicts = [];
  let pos = 0;
  for (const h of sorted) {
    if (h.at < pos || h.at > baseLines.length) {
      conflicts.push(h);
      continue;
    }
    for (; pos < h.at; pos++) out.push(baseLines[pos]);
    for (const l of h.ins) {
      added.push(out.length);
      out.push(l);
    }
    pos = h.at + h.del;
  }
  for (; pos < baseLines.length; pos++) out.push(baseLines[pos]);
  return { lines: out, added: new Set(added), conflicts };
}

// The choice an option currently has: the visitor's pick, or its default.
export function choiceOf(option, values) {
  const v = values && values[option.id];
  return option.choices.some((c) => c.id === v) ? v : option.default;
}

export function hunksFor(option, lang, choice) {
  return (option.patches && option.patches[lang] && option.patches[lang][choice]) || [];
}

// Base code with every option applied.
export function resolveCode(base, options, lang, values) {
  const all = [];
  (options || []).forEach((o) => all.push(...hunksFor(o, lang, choiceOf(o, values))));
  const r = applyHunks(lines(base), all);
  return { code: r.lines.join("\n"), added: r.added, conflicts: r.conflicts };
}

// What the code looks like with just one hunk list applied (for the admin editor).
export function previewText(base, hunks) {
  return applyHunks(lines(base), hunks).lines.join("\n");
}

export function hunksFromText(base, text) {
  return diffHunks(lines(base), lines(text));
}

export function stat(hunks) {
  return (hunks || []).reduce((s, h) => ({ add: s.add + h.ins.length, del: s.del + h.del }), { add: 0, del: 0 });
}

// When the admin edits the base code, move saved hunks to where their lines
// went. Hunks whose lines were changed or removed are dropped (reported back).
export function rebaseHunks(oldBase, newBase, hunks) {
  if (!hunks || !hunks.length || oldBase === newBase) return { hunks: hunks || [], dropped: 0 };
  const a = lines(oldBase);
  const b = lines(newBase);
  const map = new Array(a.length).fill(-1);
  // pair up the lines that survived, by walking the same LCS
  const n = a.length;
  const m = b.length;
  const w = m + 1;
  const dp = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] = a[i] === b[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) map[i++] = j++;
    else if (dp[i * w + j + 1] >= dp[(i + 1) * w + j]) j++;
    else i++;
  }
  // the new index for "before old line k": the next surviving line at or after k
  const before = (k) => {
    for (let x = k; x < n; x++) if (map[x] >= 0) return map[x];
    return m;
  };
  const out = [];
  let dropped = 0;
  for (const h of hunks) {
    if (h.del > 0) {
      let ok = true;
      for (let x = 0; x < h.del; x++) {
        if (map[h.at + x] < 0 || (x > 0 && map[h.at + x] !== map[h.at + x - 1] + 1)) ok = false;
      }
      if (ok) out.push({ ...h, at: map[h.at] });
      else dropped++;
    } else {
      out.push({ ...h, at: before(h.at) });
    }
  }
  return { hunks: out, dropped };
}

// ---- helpers for writing seed options in code (see data/blocks.js) ----

const indentOf = (l) => (l.match(/^\s*/) || [""])[0];

function find(base, text, nth = 0) {
  const ls = lines(base);
  let seen = 0;
  for (let i = 0; i < ls.length; i++) {
    if (ls[i].trim() === text.trim() && seen++ === nth) return i;
  }
  throw new Error("patch anchor not found: " + text);
}

// replace one line (indentation is kept)
export function rep(base, text, to) {
  const i = find(base, text);
  return { at: i, del: 1, ins: [indentOf(lines(base)[i]) + to] };
}

// add lines after one line (indentation is kept)
export function after(base, text, ...add) {
  const i = find(base, text);
  const pad = indentOf(lines(base)[i]);
  return { at: i + 1, del: 0, ins: add.map((l) => (l ? pad + l : l)) };
}

// add lines at the very end, or before the last line if `beforeLast`
export function append(base, add, beforeLast = false) {
  const n = lines(base).length;
  return { at: beforeLast ? n - 1 : n, del: 0, ins: add };
}
