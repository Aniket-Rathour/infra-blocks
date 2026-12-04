import { useState } from "react";
import Page, { Command, PageHead } from "../components/Page.jsx";
import { toast } from "../components/Toast.jsx";
import { codeFor, variantOf } from "../data/blocks.js";
import { stackCommand } from "../data/stacks.js";
import { useStacks } from "../lib/content.js";
import { track } from "../lib/analytics.js";
import { downloadBlob } from "../lib/dom.js";
import { entriesOf } from "../lib/files.js";
import { Link } from "../lib/route.jsx";
import { useBlocks } from "../lib/store.js";
import { zipFiles } from "../lib/zip.js";
import NotFound from "./NotFound.jsx";
import "./pages.css";

// Stacks: blocks that belong together. One command, or one zip, for all of them.

function presetValues(b, presetId) {
  const p = (b.presets || []).find((x) => x.id === presetId);
  return p ? p.values : {};
}

function zipStack(stack, blocks, lang) {
  const files = [];
  stack.blocks.forEach((id) => {
    const b = blocks.find((x) => x.id === id);
    if (!b) return;
    const l = b.languages.includes(lang) ? lang : b.languages[0];
    const res = codeFor(b, l, presetValues(b, stack.presets?.[id]));
    entriesOf(variantOf(b, l), res.code).forEach((e) => files.push({ path: stack.id + "/" + id + "/" + e.path, text: e.code.endsWith("\n") ? e.code : e.code + "\n" }));
  });
  downloadBlob(stack.id + ".zip", zipFiles(files));
  track("download", { id: "stack:" + stack.id, lang });
  toast("Downloaded " + stack.id + ".zip", { sub: files.length + " files · " + lang, icon: "↓" });
}

function StackCard({ s, blocks }) {
  const list = s.blocks.map((id) => blocks.find((b) => b.id === id)).filter(Boolean);
  const langs = ["TypeScript", "Go", "Python"].filter((l) => list.every((b) => b.languages.includes(l)));
  return (
    <Link to={"/stacks/" + s.id} className="st-card mac" style={{ "--a": s.tone[0], "--b": s.tone[1] }}>
      <span className="st-glow" aria-hidden="true" />
      <span className="st-n mono">{list.length} blocks</span>
      <h3>{s.title}</h3>
      <p>{s.tagline}</p>
      <ul>
        {list.map((b) => (
          <li key={b.id}>
            <i aria-hidden="true" />
            {b.title}
          </li>
        ))}
      </ul>
      <small className="mono">{langs.length ? "Complete in " + langs.join(" · ") : "Mixed languages"}</small>
    </Link>
  );
}

export default function Stacks({ id }) {
  const blocks = useBlocks();
  const STACKS = useStacks();
  const stackById = (x) => STACKS.find((s) => s.id === x);
  const live = STACKS.filter((s) => s.blocks.every((b) => blocks.some((x) => x.id === b)));
  if (id) {
    const s = stackById(id);
    return s ? <StackPage s={s} blocks={blocks} /> : <NotFound what="stack" />;
  }
  return (
    <Page className="stacks">
      <PageHead
        eyebrow={"Stacks · " + live.length}
        title={
          <>
            Blocks that <i>belong together.</i>
          </>
        }
        lede="Each stack is a few blocks that solve one bigger job. Add them all with one command, or take the lot as a zip."
      />
      <div className="st-grid">
        {live.map((s) => (
          <StackCard key={s.id} s={s} blocks={blocks} />
        ))}
      </div>
    </Page>
  );
}

function StackPage({ s, blocks }) {
  const list = s.blocks.map((id) => blocks.find((b) => b.id === id)).filter(Boolean);
  const common = ["TypeScript", "Go", "Python"].filter((l) => list.some((b) => b.languages.includes(l)));
  const [lang, setLang] = useState(common[0] || "TypeScript");
  const cmd = stackCommand(s) + (lang !== "TypeScript" ? " --lang " + lang.toLowerCase() : "");
  const exp = list.map((b) => {
    const l = b.languages.includes(lang) ? lang : b.languages[0];
    const m = codeFor(b, l, {}).code.match(lang === "Go" ? /^func ([A-Z]\w*)/m : lang === "Python" ? /^def ([a-z]\w*)/m : /^export (?:async )?(?:function|class|const) (\w+)/m);
    return m ? m[1] : null;
  });
  const usage =
    lang === "TypeScript"
      ? "import { " + exp.filter(Boolean).join(", ") + ' } from "./blocks";'
      : lang === "Python"
        ? "from blocks import " + exp.filter(Boolean).join(", ")
        : list.map((b, i) => '// import ".../internal/blocks/' + b.id.replace(/-/g, "") + '"  →  ' + b.id.replace(/-/g, "") + "." + (exp[i] || "…")).join("\n");
  return (
    <Page className="stacks">
      <PageHead
        eyebrow={"Stack · " + list.length + " blocks"}
        title={<>{s.title}</>}
        lede={s.why}
      >
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link> / <Link to="/stacks">Stacks</Link> / <b>{s.title}</b>
        </nav>
      </PageHead>
      <div className="st-hero mac" style={{ "--a": s.tone[0], "--b": s.tone[1] }}>
        <div className="seg-row">
          {common.map((l) => (
            <button key={l} className={"chip" + (l === lang ? " on" : "")} onClick={() => setLang(l)} aria-pressed={l === lang}>
              {l}
            </button>
          ))}
        </div>
        <Command text={cmd} />
        <pre className="st-usage mono">{usage}</pre>
        <div className="auth-row">
          <button className="btn btn-ink" onClick={() => zipStack(s, blocks, lang)}>
            Download all as .zip ↓
          </button>
          <Link className="btn btn-line" to="/tools">
            Add from VS Code / Claude →
          </Link>
        </div>
      </div>
      <ol className="st-steps">
        {list.map((b, i) => (
          <li key={b.id} className="mac">
            <span className="st-i mono">{String(i + 1).padStart(2, "0")}</span>
            <div>
              <h3>
                <Link to={"/blocks/" + b.id}>{b.title}</Link>
              </h3>
              <p>{b.note}</p>
              <small className="mono">
                {b.languages.includes(lang) ? lang : b.languages[0] + " only"}
                {s.presets?.[b.id] && " · preset " + s.presets[b.id]}
                {exp[i] && " · " + exp[i] + "()"}
              </small>
            </div>
            <Link className="btn btn-line" to={"/blocks/" + b.id + (s.presets?.[b.id] ? "?o=" + Object.entries(presetValues(b, s.presets[b.id])).map(([k, v]) => k + ":" + v).join(",") : "")}>
              Open →
            </Link>
          </li>
        ))}
      </ol>
    </Page>
  );
}
