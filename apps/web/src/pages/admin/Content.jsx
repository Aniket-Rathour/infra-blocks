import { useMemo, useState } from "react";
import Page, { PageHead } from "../../components/Page.jsx";
import Markdown from "../../lib/markdown.jsx";
import { toast } from "../../components/Toast.jsx";
import { ADMIN, clone, slug } from "../../lib/admin.js";
import { content, SEEDS, useDocs, useIsCustom, useRoadmap, useStacks, useTools } from "../../lib/content.js";
import { useAllBlocks } from "../../lib/store.js";
import { Link } from "../../lib/route.jsx";
import Bar from "./Bar.jsx";
import { Combo, Field, IdInput, TagInput } from "./Editor.jsx";
import "./admin.css";

// Everything the visitor reads that is not a block: the docs, the stacks, the
// roadmap and the integrations. Each part is edited as a whole list, saved with
// one button, and can be put back to how it shipped.

const KINDS = [
  ["docs", "Docs", "The pages under /docs. Written in Markdown; they scroll one into the next, in this order."],
  ["stacks", "Stacks", "Blocks that belong together, installed with one command."],
  ["roadmap", "Roadmap", "What is being built, what is next, and how far along each thing is."],
  ["tools", "Integrations", "The Claude plugin, the VS Code extension and the command line, and how much of each is done."],
];

function useDraft(saved) {
  const [d, setD] = useState(() => clone(saved));
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);
  return [d, setD, dirty];
}

function SaveBar({ kind, dirty, problems, onSave, onDiscard, onReset }) {
  const custom = useIsCustom(kind);
  return (
    <div className="ct-save mac">
      <span className="mono ct-state">
        {dirty ? <b className="warn">Unsaved changes</b> : custom ? "Saved · your version is live" : "As shipped"}
      </span>
      {problems.length > 0 && <span className="ct-problem">{problems[0]}</span>}
      <span className="ct-btns">
        <button className="btn btn-line" disabled={!custom} onClick={onReset} title="Throw away your version and go back to the original">
          Back to the original
        </button>
        <button className="btn btn-line" disabled={!dirty} onClick={onDiscard}>
          Discard
        </button>
        <button className="btn btn-ink" disabled={!dirty || problems.length > 0} onClick={onSave}>
          Save changes
        </button>
      </span>
    </div>
  );
}

function Slider({ value, onChange, label }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="ct-slider">
      <span className="ct-slider-label">
        <span>{label}</span>
        <b className="mono">{v}%</b>
      </span>
      <div className="ct-slider-row">
        <input type="range" min="0" max="100" step="5" value={v} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
        <input type="number" min="0" max="100" value={v} onChange={(e) => onChange(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} aria-label={label + " number"} />
      </div>
      <span className="ct-bar" aria-hidden="true">
        <i style={{ width: v + "%" }} />
      </span>
    </div>
  );
}

// a list on the left, the selected item on the right
function Shell({ title, count, children, side }) {
  return (
    <div className="ed-pane ed-opts ct-shell">
      <aside className="ed-optlist">
        <p className="ed-sub mono">
          {title} · {count}
        </p>
        {side}
      </aside>
      <div className="ed-optedit">{children}</div>
    </div>
  );
}

function ItemButtons({ i, n, move, remove, label }) {
  return (
    <span className="ed-optbtns">
      <button className="ad-ic" onClick={() => move(-1)} disabled={i === 0} aria-label="Move up" title="Move up">
        ↑
      </button>
      <button className="ad-ic" onClick={() => move(1)} disabled={i === n - 1} aria-label="Move down" title="Move down">
        ↓
      </button>
      <button
        className="ad-ic danger"
        onClick={() => window.confirm("Delete “" + label + "”?") && remove()}
        aria-label="Delete"
        title="Delete"
      >
        ×
      </button>
    </span>
  );
}

const swap = (arr, i, dir) => {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return arr;
  const next = [...arr];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};

const counted = (list) => {
  const m = new Map();
  list.filter(Boolean).forEach((x) => m.set(x, (m.get(x) || 0) + 1));
  return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
};

// ------------------------------------------------------------------ docs

function DocsEditor() {
  const saved = useDocs();
  const [d, setD, dirty] = useDraft(saved);
  const [sel, setSel] = useState(0);
  const i = Math.min(sel, d.length - 1);
  const cur = d[i];
  const upd = (patch) => setD((x) => x.map((v, k) => (k === i ? { ...v, ...patch } : v)));
  const groups = counted(d.map((x) => x.group)).map((g) => ({ name: g.name, count: g.count }));
  const nBlocks = useAllBlocks().length;

  const problems = [];
  const ids = new Set();
  d.forEach((x) => {
    if (!x.title.trim()) problems.push("Every page needs a title.");
    if (!x.id) problems.push("Every page needs an address.");
    if (ids.has(x.id)) problems.push("Two pages share the address “" + x.id + "”.");
    ids.add(x.id);
  });

  const add = () => {
    let n = d.length + 1;
    while (d.some((x) => x.id === "new-page-" + n)) n++;
    setD((x) => [...x, { id: "new-page-" + n, group: groups[0]?.name || "Start here", title: "New page", summary: "", body: "Write here. **Bold**, `code`, and [links](/browse) work." }]);
    setSel(d.length);
  };

  return (
    <>
      <Shell
        title="Pages"
        count={d.length}
        side={
          <>
            <ul>
              {d.map((x, k) => (
                <li key={k}>
                  <button className={k === i ? "on" : ""} onClick={() => setSel(k)}>
                    <b>{x.title || "Untitled"}</b>
                    <small className="mono">{x.group}</small>
                  </button>
                </li>
              ))}
            </ul>
            <div className="ed-addrow">
              <button className="btn btn-line" onClick={add}>
                + Page
              </button>
            </div>
          </>
        }
      >
        {cur && (
          <>
            <div className="ed-optbar">
              <Field label="Title" hint="In the side list and as the page heading.">
                <input
                  value={cur.title}
                  onChange={(e) => {
                    const title = e.target.value;
                    const auto = /^new-page-\d+$/.test(cur.id);
                    const id = auto && slug(title) && !d.some((x, k) => k !== i && x.id === slug(title)) ? slug(title) : cur.id;
                    upd({ title, id });
                  }}
                />
              </Field>
              <Field label="Address" hint={"/docs/" + cur.id}>
                <IdInput value={cur.id} taken={(v) => d.some((x, k) => k !== i && x.id === v)} onCommit={(id) => upd({ id })} />
              </Field>
              <ItemButtons i={i} n={d.length} label={cur.title} move={(dir) => (setD((x) => swap(x, i, dir)), setSel(i + dir))} remove={() => (setD((x) => x.filter((_, k) => k !== i)), setSel(0))} />
            </div>
            <div className="ed-cols">
              <div className="field">
                <span>Group</span>
                <Combo value={cur.group} options={groups} placeholder="Start here" onChange={(group) => upd({ group })} />
                <small>Pages with the same group sit together in the side list.</small>
              </div>
              <Field label="One-line summary" hint="Shown under the title and in search.">
                <input value={cur.summary} onChange={(e) => upd({ summary: e.target.value })} />
              </Field>
            </div>

            <div className="ct-md">
              <label className="field">
                <span>Page text</span>
                <textarea className="ct-md-in mono" value={cur.body} spellCheck rows={22} onChange={(e) => upd({ body: e.target.value })} />
              </label>
              <div className="field ct-md-out">
                <span>How it looks</span>
                <div className="doc ct-doc">
                  <h1>{cur.title}</h1>
                  <p className="doc-summary">{cur.summary}</p>
                  <div className="doc-body">
                    <Markdown source={cur.body} vars={{ blocks: nBlocks }} />
                  </div>
                </div>
              </div>
            </div>
            <details className="ed-explain" open={false}>
              <summary>Writing guide</summary>
              <pre className="mono ct-guide">{`### A heading
A paragraph with **bold**, \`code\` and a [link](/browse).
- a bullet
1. a numbered step
> a note in a box
$ npx infra-blocks add token-bucket      (a command with a copy button)
Term :: what it means                    (a definition list)
\`\`\`login.ts
code goes here
\`\`\`                                      (several in a row become tabs)
{{blocks}} = the number of blocks`}</pre>
            </details>
          </>
        )}
      </Shell>
      <SaveBar
        kind="docs"
        dirty={dirty}
        problems={problems}
        onSave={() => (content.save("docs", clone(d)), toast("Docs saved", { sub: d.length + " pages are live" }))}
        onDiscard={() => setD(clone(saved))}
        onReset={() => window.confirm("Put the docs back to how they shipped? Your edits will be lost.") && (content.reset("docs"), setD(clone(SEEDS.docs)), toast("Docs reset"))}
      />
    </>
  );
}

// ------------------------------------------------------------------ stacks

function StacksEditor() {
  const saved = useStacks();
  const blocks = useAllBlocks();
  const [d, setD, dirty] = useDraft(saved);
  const [sel, setSel] = useState(0);
  const i = Math.min(sel, d.length - 1);
  const cur = d[i];
  const upd = (patch) => setD((x) => x.map((v, k) => (k === i ? { ...v, ...patch } : v)));
  const options = blocks.map((b) => ({ name: b.id, count: "" }));

  const problems = [];
  const ids = new Set();
  d.forEach((x) => {
    if (!x.title.trim()) problems.push("Every stack needs a title.");
    if (ids.has(x.id)) problems.push("Two stacks share the address “" + x.id + "”.");
    ids.add(x.id);
    if (!x.blocks.length) problems.push("“" + x.title + "” has no blocks.");
    const bad = x.blocks.filter((b) => !blocks.some((y) => y.id === b));
    if (bad.length) problems.push("“" + x.title + "” lists a block that does not exist: " + bad[0] + ".");
  });

  const add = () => {
    let n = d.length + 1;
    while (d.some((x) => x.id === "new-stack-" + n)) n++;
    setD((x) => [...x, { id: "new-stack-" + n, title: "New stack", tagline: "", blocks: [], why: "", tone: ["#e6e6e2", "#8a8d93"] }]);
    setSel(d.length);
  };

  return (
    <>
      <Shell
        title="Stacks"
        count={d.length}
        side={
          <>
            <ul>
              {d.map((x, k) => (
                <li key={k}>
                  <button className={k === i ? "on" : ""} onClick={() => setSel(k)}>
                    <b>{x.title || "Untitled"}</b>
                    <small className="mono">{x.blocks.length} blocks</small>
                  </button>
                </li>
              ))}
            </ul>
            <div className="ed-addrow">
              <button className="btn btn-line" onClick={add}>
                + Stack
              </button>
            </div>
          </>
        }
      >
        {cur && (
          <>
            <div className="ed-optbar">
              <Field label="Title">
                <input
                  value={cur.title}
                  onChange={(e) => {
                    const title = e.target.value;
                    const auto = /^new-stack-\d+$/.test(cur.id);
                    const id = auto && slug(title) && !d.some((x, k) => k !== i && x.id === slug(title)) ? slug(title) : cur.id;
                    upd({ title, id });
                  }}
                />
              </Field>
              <Field label="Address and install name" hint={"npx infra-blocks add stack:" + cur.id}>
                <IdInput value={cur.id} taken={(v) => d.some((x, k) => k !== i && x.id === v)} onCommit={(id) => upd({ id })} />
              </Field>
              <ItemButtons i={i} n={d.length} label={cur.title} move={(dir) => (setD((x) => swap(x, i, dir)), setSel(i + dir))} remove={() => (setD((x) => x.filter((_, k) => k !== i)), setSel(0))} />
            </div>
            <Field label="Tagline" hint="One line on the card.">
              <input value={cur.tagline} onChange={(e) => upd({ tagline: e.target.value })} />
            </Field>
            <Field label="Why these together" hint="A short paragraph at the top of the stack page.">
              <textarea rows={3} value={cur.why} onChange={(e) => upd({ why: e.target.value })} />
            </Field>
            <div className="field">
              <span>Blocks in the stack</span>
              <TagInput tags={cur.blocks} options={options} onChange={(b) => upd({ blocks: b })} />
              <small>Type a block's address or pick one. They are installed in this order.</small>
            </div>
            <div className="ed-cols">
              {[0, 1].map((k) => (
                <label key={k} className="field">
                  <span>{k ? "Colour, deep" : "Colour, light"}</span>
                  <input
                    type="color"
                    className="ct-color"
                    value={cur.tone?.[k] || "#cccccc"}
                    onChange={(e) => upd({ tone: k ? [cur.tone?.[0] || "#e6e6e2", e.target.value] : [e.target.value, cur.tone?.[1] || "#8a8d93"] })}
                  />
                </label>
              ))}
            </div>
          </>
        )}
      </Shell>
      <SaveBar
        kind="stacks"
        dirty={dirty}
        problems={problems}
        onSave={() => (content.save("stacks", clone(d)), toast("Stacks saved", { sub: d.length + " stacks are live" }))}
        onDiscard={() => setD(clone(saved))}
        onReset={() => window.confirm("Put the stacks back to how they shipped?") && (content.reset("stacks"), setD(clone(SEEDS.stacks)), toast("Stacks reset"))}
      />
    </>
  );
}

// ------------------------------------------------------------------ roadmap

function RoadmapEditor() {
  const saved = useRoadmap();
  const tools = useTools();
  const docs = useDocs();
  const [d, setD, dirty] = useDraft(saved);
  const [sel, setSel] = useState({ c: 0, i: 0 });
  const col = d[sel.c] || d[0];
  const cur = col?.items[sel.i];
  const updItem = (patch) => setD((x) => x.map((c, ci) => (ci !== sel.c ? c : { ...c, items: c.items.map((it, k) => (k === sel.i ? { ...it, ...patch } : it)) })));
  const updCol = (ci, patch) => setD((x) => x.map((c, k) => (k === ci ? { ...c, ...patch } : c)));
  const all = d.flatMap((c) => c.items);
  const tagOptions = counted(all.map((x) => x.tag));
  const links = [...tools.map((t) => ({ name: "/tools/" + t.id, count: "" })), ...docs.map((x) => ({ name: "/docs/" + x.id, count: "" }))];

  const problems = [];
  const seen = new Set();
  all.forEach((x) => {
    if (!x.t.trim()) problems.push("Every item needs a title.");
    if (seen.has(x.id)) problems.push("Two items share the id “" + x.id + "”.");
    seen.add(x.id);
  });

  const addItem = (ci) => {
    let n = all.length + 1;
    while (all.some((x) => x.id === "item-" + n)) n++;
    setD((x) => x.map((c, k) => (k === ci ? { ...c, items: [...c.items, { id: "item-" + n, progress: 0, t: "New item", d: "", tag: "Platform", base: 0 }] } : c)));
    setSel({ c: ci, i: d[ci].items.length });
  };
  const moveToColumn = (to) => {
    if (to === sel.c) return;
    const item = cur;
    setD((x) => x.map((c, k) => (k === sel.c ? { ...c, items: c.items.filter((_, j) => j !== sel.i) } : k === to ? { ...c, items: [...c.items, item] } : c)));
    setSel({ c: to, i: d[to].items.length });
  };

  return (
    <>
      <Shell
        title="Items"
        count={all.length}
        side={
          <>
            {d.map((c, ci) => (
              <div key={c.id} className="ct-col">
                <div className="ct-col-head">
                  <input value={c.title} aria-label="Column name" onChange={(e) => updCol(ci, { title: e.target.value })} />
                  <input className="mono" value={c.note} aria-label="Column note" onChange={(e) => updCol(ci, { note: e.target.value })} />
                </div>
                <ul>
                  {c.items.map((x, k) => (
                    <li key={x.id + k}>
                      <button className={sel.c === ci && sel.i === k ? "on" : ""} onClick={() => setSel({ c: ci, i: k })}>
                        <b>{x.t || "Untitled"}</b>
                        <small className="mono">{typeof x.progress === "number" ? x.progress + "% done" : x.tag}</small>
                      </button>
                    </li>
                  ))}
                </ul>
                <button className="btn btn-line ct-add" onClick={() => addItem(ci)}>
                  + Add to {c.title}
                </button>
              </div>
            ))}
          </>
        }
      >
        {cur && (
          <>
            <div className="ed-optbar">
              <Field label="Title">
                <input value={cur.t} onChange={(e) => updItem({ t: e.target.value })} />
              </Field>
              <Field label="Id" hint="Votes are remembered by this.">
                <IdInput value={cur.id} taken={(v) => all.some((x) => x !== cur && x.id === v)} onCommit={(id) => updItem({ id })} />
              </Field>
              <ItemButtons
                i={sel.i}
                n={col.items.length}
                label={cur.t}
                move={(dir) => (setD((x) => x.map((c, k) => (k === sel.c ? { ...c, items: swap(c.items, sel.i, dir) } : c))), setSel({ c: sel.c, i: sel.i + dir }))}
                remove={() => (setD((x) => x.map((c, k) => (k === sel.c ? { ...c, items: c.items.filter((_, j) => j !== sel.i) } : c))), setSel({ c: sel.c, i: 0 }))}
              />
            </div>
            <Field label="Description">
              <textarea rows={3} value={cur.d} onChange={(e) => updItem({ d: e.target.value })} />
            </Field>
            <Slider label="How much is done" value={cur.progress ?? 0} onChange={(progress) => updItem({ progress })} />
            <div className="ed-cols">
              <label className="field">
                <span>Column</span>
                <select value={sel.c} onChange={(e) => moveToColumn(Number(e.target.value))}>
                  {d.map((c, k) => (
                    <option key={c.id} value={k}>
                      {c.title} · {c.note}
                    </option>
                  ))}
                </select>
                <small>Moving an item to Now or Later is how the plan changes.</small>
              </label>
              <div className="field">
                <span>Label</span>
                <Combo value={cur.tag} options={tagOptions} placeholder="Platform" onChange={(tag) => updItem({ tag })} />
              </div>
              <Field label="Votes so far" hint="Visitors add theirs on top.">
                <input type="number" min="0" value={cur.base} onChange={(e) => updItem({ base: Math.max(0, Number(e.target.value) || 0) })} />
              </Field>
              <div className="field">
                <span>Link</span>
                <Combo value={cur.link || ""} options={links} placeholder="/tools/cli (optional)" onChange={(link) => updItem({ link: link || undefined })} />
              </div>
            </div>
          </>
        )}
      </Shell>
      <SaveBar
        kind="roadmap"
        dirty={dirty}
        problems={problems}
        onSave={() => (content.save("roadmap", clone(d)), toast("Roadmap saved", { sub: all.length + " items are live" }))}
        onDiscard={() => setD(clone(saved))}
        onReset={() => window.confirm("Put the roadmap back to how it shipped?") && (content.reset("roadmap"), setD(clone(SEEDS.roadmap)), toast("Roadmap reset"))}
      />
    </>
  );
}

// ------------------------------------------------------------------ integrations

const STATUSES = ["Idea", "In design", "In development", "Beta", "Live"].map((name) => ({ name, count: "" }));

function ToolsEditor() {
  const saved = useTools();
  const [d, setD, dirty] = useDraft(saved);
  const [sel, setSel] = useState(0);
  const i = Math.min(sel, d.length - 1);
  const cur = d[i];
  const upd = (patch) => setD((x) => x.map((v, k) => (k === i ? { ...v, ...patch } : v)));

  const problems = [];
  const ids = new Set();
  d.forEach((x) => {
    if (!x.name.trim()) problems.push("Every integration needs a name.");
    if (ids.has(x.id)) problems.push("Two integrations share the address “" + x.id + "”.");
    ids.add(x.id);
  });

  const add = () => {
    let n = d.length + 1;
    while (d.some((x) => x.id === "tool-" + n)) n++;
    setD((x) => [...x, { id: "tool-" + n, name: "New integration", short: "New", title: "terminal · new", demo: "cli", status: "Idea", progress: 0, lede: "", install: "", features: [["feature", "What it does."]] }]);
    setSel(d.length);
  };

  return (
    <>
      <Shell
        title="Integrations"
        count={d.length}
        side={
          <>
            <ul>
              {d.map((x, k) => (
                <li key={k}>
                  <button className={k === i ? "on" : ""} onClick={() => setSel(k)}>
                    <b>{x.name || "Untitled"}</b>
                    <small className="mono">
                      {x.status} · {x.progress}%
                    </small>
                  </button>
                </li>
              ))}
            </ul>
            <div className="ed-addrow">
              <button className="btn btn-line" onClick={add}>
                + Integration
              </button>
            </div>
          </>
        }
      >
        {cur && (
          <>
            <div className="ed-optbar">
              <Field label="Name">
                <input value={cur.name} onChange={(e) => upd({ name: e.target.value })} />
              </Field>
              <Field label="Address" hint={"/tools/" + cur.id}>
                <IdInput value={cur.id} taken={(v) => d.some((x, k) => k !== i && x.id === v)} onCommit={(id) => upd({ id })} />
              </Field>
              <ItemButtons i={i} n={d.length} label={cur.name} move={(dir) => (setD((x) => swap(x, i, dir)), setSel(i + dir))} remove={() => (setD((x) => x.filter((_, k) => k !== i)), setSel(0))} />
            </div>
            <div className="ed-cols">
              <Field label="Short name" hint="Used on small buttons.">
                <input value={cur.short} onChange={(e) => upd({ short: e.target.value })} />
              </Field>
              <Field label="Window title" hint="On the demo window.">
                <input value={cur.title} onChange={(e) => upd({ title: e.target.value })} />
              </Field>
              <label className="field">
                <span>Demo</span>
                <select value={cur.demo} onChange={(e) => upd({ demo: e.target.value })}>
                  <option value="claude">Claude chat</option>
                  <option value="vscode">VS Code</option>
                  <option value="cli">Terminal</option>
                </select>
                <small>Which animated demo plays.</small>
              </label>
              <div className="field">
                <span>Stage</span>
                <Combo value={cur.status} options={STATUSES} placeholder="In design" onChange={(status) => upd({ status })} />
              </div>
            </div>
            <Slider label="How much is built" value={cur.progress} onChange={(progress) => upd({ progress })} />
            <Field label="What it does" hint="The paragraph under the name.">
              <textarea rows={3} value={cur.lede} onChange={(e) => upd({ lede: e.target.value })} />
            </Field>
            <Field label="Install command" hint="Shown under “When it ships”.">
              <input className="mono" value={cur.install} onChange={(e) => upd({ install: e.target.value })} />
            </Field>
            <div className="ed-notes">
              <span className="ed-sub mono">Features</span>
              {cur.features.map(([k, v], fi) => (
                <div className="ed-note ct-feat" key={fi}>
                  <input className="mono" value={k} aria-label="Feature name" onChange={(e) => upd({ features: cur.features.map((f, j) => (j === fi ? [e.target.value, f[1]] : f)) })} />
                  <input value={v} aria-label="Feature description" onChange={(e) => upd({ features: cur.features.map((f, j) => (j === fi ? [f[0], e.target.value] : f)) })} />
                  <button className="ad-ic danger" aria-label="Remove feature" onClick={() => upd({ features: cur.features.filter((_, j) => j !== fi) })}>
                    ×
                  </button>
                </div>
              ))}
              <button className="btn btn-line ed-add" onClick={() => upd({ features: [...cur.features, ["", ""]] })}>
                Add a feature +
              </button>
            </div>
          </>
        )}
      </Shell>
      <SaveBar
        kind="tools"
        dirty={dirty}
        problems={problems}
        onSave={() => (content.save("tools", clone(d)), toast("Integrations saved", { sub: d.length + " are live" }))}
        onDiscard={() => setD(clone(saved))}
        onReset={() => window.confirm("Put the integrations back to how they shipped?") && (content.reset("tools"), setD(clone(SEEDS.tools)), toast("Integrations reset"))}
      />
    </>
  );
}

// ------------------------------------------------------------------ the page

export default function Content({ kind }) {
  const k = KINDS.some(([id]) => id === kind) ? kind : "docs";
  const [, , blurb] = KINDS.find(([id]) => id === k);
  const Editor = { docs: DocsEditor, stacks: StacksEditor, roadmap: RoadmapEditor, tools: ToolsEditor }[k];
  return (
    <Page className="admin" cta={false}>
      <Bar tab="content" />
      <PageHead
        eyebrow="Content"
        title={
          <>
            The <i>words and plans.</i>
          </>
        }
        lede={blurb}
      />
      <div className="ed-tabs" role="tablist">
        {KINDS.map(([id, label]) => (
          <Link key={id} to={ADMIN + "/content/" + id} role="tab" aria-selected={k === id} className={k === id ? "on" : ""}>
            {label}
          </Link>
        ))}
      </div>
      <Editor key={k} />
    </Page>
  );
}
