// The changelog writes itself: every save in the workshop leaves a history entry
// (version, time, note). Published blocks' entries become public release notes,
// and the same list drafts the "what's new" mail.

const day = (iso) => String(iso).slice(0, 10);

/** changesOf(blocks, { since }) -> [{ id, title, version, note, at, isNew }] newest first */
export function changesOf(blocks, { since } = {}) {
  const out = [];
  for (const b of blocks) {
    if (b.published === false) continue;
    const hist = b.history || [];
    hist.forEach((h, i) => {
      if (!h.at || (since && h.at < since)) return;
      if (h.note === "Original") return;
      out.push({ id: b.id, title: b.title, version: h.version || b.version || "1.0.0", note: (h.note || "").trim(), at: h.at, isNew: i === hist.length - 1 && h.note !== "Original" && !hist.some((x) => x.note === "Original") });
    });
  }
  return out.sort((a, z) => (a.at < z.at ? 1 : -1));
}

/** grouped by day, the shape the changelog page shows */
export function changelogDays(blocks) {
  const byDay = new Map();
  for (const c of changesOf(blocks)) {
    const d = day(c.at);
    if (!byDay.has(d)) byDay.set(d, []);
    const list = byDay.get(d);
    // one line per block per day: keep the newest
    if (!list.some((x) => x.id === c.id)) list.push(c);
  }
  return [...byDay.entries()].map(([date, items]) => ({
    date,
    items,
    title: items.length === 1 ? (items[0].isNew ? "New: " : "") + items[0].title + " " + items[0].version : items.filter((x) => x.isNew).length ? items.filter((x) => x.isNew).length + " new, " + items.filter((x) => !x.isNew).length + " updated" : items.length + " blocks updated",
  }));
}

const line = (c) => "• " + c.title + " " + c.version + (c.isNew ? " (new)" : "") + (c.note ? ": " + c.note : "") + "\n  {{site}}/#/blocks/" + c.id;

/** a ready-to-edit mail for the last `days` days; null when nothing happened */
export function digestDraft(blocks, days = 7) {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const seen = new Set();
  const list = changesOf(blocks, { since }).filter((c) => (seen.has(c.id) ? false : seen.add(c.id)));
  if (!list.length) return null;
  const fresh = list.filter((c) => c.isNew);
  const upd = list.filter((c) => !c.isNew);
  const span = days === 7 ? "this week" : days === 30 ? "this month" : "lately";
  const subject = fresh.length ? "{{first}}, " + fresh.length + " new block" + (fresh.length === 1 ? "" : "s") + " " + span : "{{first}}, " + upd.length + " block" + (upd.length === 1 ? "" : "s") + " got better " + span;
  const body = [
    "Hi {{first}},",
    "",
    "Here's what changed in infra-blocks " + span + ".",
    ...(fresh.length ? ["", "New", ...fresh.map(line)] : []),
    ...(upd.length ? ["", "Updated", ...upd.map(line)] : []),
    "",
    "Already using one? `npx infra-blocks update` pulls the new version and never overwrites a file you edited.",
    "",
    "Happy shipping,",
    "The infra-blocks team",
    "",
    "Not for you any more? {{unsubscribe}}",
  ]
    .filter((x, i, a) => !(x === "" && a[i - 1] === ""))
    .join("\n");
  return { subject, body, count: list.length };
}
