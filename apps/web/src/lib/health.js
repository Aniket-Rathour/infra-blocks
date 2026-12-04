// How finished a block is, out of 100, and what would raise it.
// Same checks for the public badge and the workshop, so staff see exactly
// what visitors see, plus the to-do list.

const DAY = 86400000;

export function health(b) {
  const langs = b.languages || [];
  const v = (l) => (b.variants && b.variants[l]) || {};
  const checks = [
    { id: "langs", label: "Three or more languages", pts: 15, ok: langs.length >= 3, part: Math.min(1, langs.length / 3) },
    { id: "tests", label: "Tests in every language", pts: 20, part: langs.length ? langs.filter((l) => (v(l).tests || "").trim()).length / langs.length : 0 },
    { id: "usage", label: "A usage example in every language", pts: 15, part: langs.length ? langs.filter((l) => (v(l).usage || "").trim()).length / langs.length : 0 },
    { id: "about", label: "An explanation of what and why", pts: 10, part: Math.min(1, String(b.about || "").length / 140) },
    { id: "notes", label: "Notes on trade-offs (two or more)", pts: 10, part: Math.min(1, (b.notes || []).length / 2) },
    { id: "options", label: "Options people can switch", pts: 10, part: (b.options || []).length ? 1 : 0 },
    { id: "presets", label: "A preset for the common setup", pts: 5, part: (b.presets || []).length ? 1 : (b.options || []).length ? 0 : 1 },
    { id: "fresh", label: "Touched in the last 90 days", pts: 10, part: b.updated ? Math.max(0, Math.min(1, 1 - (Date.now() - new Date(b.updated)) / DAY / 180 + 0.5)) : 0 },
    { id: "deps", label: "Few outside dependencies", pts: 5, part: /none|standard library/i.test(b.deps || "") ? 1 : 0.5 },
  ];
  const score = Math.round(checks.reduce((s, c) => s + c.pts * (c.part ?? (c.ok ? 1 : 0)), 0));
  const todo = checks.filter((c) => (c.part ?? (c.ok ? 1 : 0)) < 0.999).map((c) => ({ ...c, gain: Math.round(c.pts * (1 - (c.part ?? 0))) })).sort((a, b) => b.gain - a.gain);
  return { score, grade: score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : "D", checks, todo };
}

export const gradeColor = (g) => ({ A: "#2ea062", B: "#7a9a2e", C: "#d9822b", D: "#c0453a" })[g];
