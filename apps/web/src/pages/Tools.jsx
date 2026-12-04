import { useState } from "react";
import Page, { Command, PageHead } from "../components/Page.jsx";
import MacWindow from "../components/MacWindow.jsx";
import { ClaudeDemo, CliDemo, VsCodeDemo } from "../sections/Ai.jsx";
import { toast } from "../components/Toast.jsx";
import { actions, useStore, validEmail } from "../lib/store.js";
import { go, Link } from "../lib/route.jsx";
import NotFound from "./NotFound.jsx";
import "../sections/Ai.css";
import "./pages.css";

export const TOOLS = [
  {
    id: "claude",
    name: "Claude plugin",
    short: "Claude",
    title: "Claude · infra-blocks",
    Demo: ClaudeDemo,
    status: "In design",
    progress: 0.45,
    lede: "Describe the problem in plain words. Claude searches the library, imports the right block and runs its tests before it says done.",
    install: "claude plugin install infra-blocks",
    features: [
      ["search_blocks", "Finds tested blocks by the problem you describe."],
      ["get_block", "Reads the source, tests and notes before deciding."],
      ["add_block", "Writes the files into your project and wires them in."],
    ],
  },
  {
    id: "vscode",
    name: "VS Code extension",
    short: "VS Code",
    title: "login.ts · VS Code",
    Demo: VsCodeDemo,
    status: "In design",
    progress: 0.3,
    lede: "Search the library from the command palette and drop a block next to the file you are editing. No context switch.",
    install: "code --install-extension infra-blocks.infra",
    features: [
      ["infra: add block", "Fuzzy search across every block, with previews."],
      ["infra: update block", "Shows what changed upstream since you copied it."],
      ["Inline notes", "Hover a block's file to read its notes and trade-offs."],
    ],
  },
  {
    id: "cli",
    name: "Command line",
    short: "CLI",
    title: "terminal · infra",
    Demo: CliDemo,
    status: "In development",
    progress: 0.65,
    lede: "One command per block, from any terminal. Works in CI, in scripts, and on machines without an editor.",
    install: "npx infra-blocks add token-bucket",
    features: [
      ["infra search", "Search by problem, category or language."],
      ["infra add", "Writes the source and its tests where you want them."],
      ["infra list", "Everything in the library, filterable, as a table or JSON."],
    ],
  },
];

function Waitlist({ tool }) {
  const joined = useStore((s) => s.waitlist[tool.id]);
  const user = useStore((s) => s.user);
  const [email, setEmail] = useState(user?.email || "");
  const [bad, setBad] = useState(false);

  if (joined)
    return (
      <div className="wl-done mac">
        <span className="wl-check" aria-hidden="true">
          ✓
        </span>
        <div>
          <b>You are on the {tool.short} waitlist.</b>
          <p>
            We will write to {joined} when it is ready.{" "}
            <button
              onClick={() => {
                actions.leaveWaitlist(tool.id);
                toast("Left the waitlist", { sub: tool.name });
              }}
            >
              Leave
            </button>
          </p>
        </div>
      </div>
    );

  return (
    <form
      className="wl"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!validEmail(email)) return setBad(true);
        actions.joinWaitlist(tool.id, email.trim());
        toast("You are on the list", { sub: tool.name });
      }}
    >
      <div className={"inline-form mac" + (bad ? " bad" : "")}>
        <input
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setBad(false);
          }}
          placeholder="you@company.com"
          aria-label="Your email"
        />
        <button className="btn btn-ink" type="submit">
          Join the waitlist
        </button>
      </div>
      {bad && <em className="wl-err">Enter a valid email address.</em>}
    </form>
  );
}

export default function Tools({ id }) {
  const tool = TOOLS.find((t) => t.id === (id || "claude"));
  const waitlist = useStore((s) => s.waitlist);
  if (!tool) return <NotFound what="tool" />;

  return (
    <Page className="tools-page">
      <PageHead
        eyebrow="For your AI and your editor"
        title={
          <>
            Proven code, <i>where you work.</i>
          </>
        }
        lede="Three ways to bring blocks into your project without opening a browser. All three share one search, so they find the same block."
      >
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link> / <Link to="/tools">Integrations</Link> / <b>{tool.name}</b>
        </nav>
      </PageHead>

      <div className="seg mac" role="tablist" aria-label="Integrations">
        {TOOLS.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === tool.id} className={t.id === tool.id ? "on" : ""} onClick={() => go("/tools/" + t.id)}>
            {t.name}
            {waitlist[t.id] ? <i className="soon mono">joined</i> : <i className="soon mono">soon</i>}
          </button>
        ))}
      </div>

      <div className="tools-stage">
        <MacWindow id={"tool-" + tool.id} title={tool.title} className="ai-win mac-dark win">
          <div className="ai-body" key={tool.id}>
            <tool.Demo run />
          </div>
        </MacWindow>

        <div className="tools-info" key={tool.id}>
          <p className="eyebrow">
            <span className="status-dot" /> {tool.status}
          </p>
          <h2>{tool.name}</h2>
          <p className="tools-lede">{tool.lede}</p>
          <div className="progress" aria-label={"Progress " + Math.round(tool.progress * 100) + "%"}>
            <i style={{ width: tool.progress * 100 + "%" }} />
            <span className="mono">{Math.round(tool.progress * 100)}% built</span>
          </div>
          <ul className="tools-feats">
            {tool.features.map(([k, d]) => (
              <li key={k}>
                <b className="mono">{k}</b>
                <span>{d}</span>
              </li>
            ))}
          </ul>
          <p className="eyebrow">When it ships</p>
          <Command text={tool.install} />
          <Waitlist tool={tool} />
        </div>
      </div>

      <section className="page-section">
        <div className="section-head">
          <h2>
            One library, <i>three doors.</i>
          </h2>
          <Link className="arrow-link" to="/docs/claude">
            Read the docs <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="grid-3">
          {TOOLS.map((t, k) => (
            <button key={t.id} className={"card mac tool-card" + (t.id === tool.id ? " on" : "")} onClick={() => go("/tools/" + t.id)}>
              <span className="mono tool-n">0{k + 1}</span>
              <h3>{t.name}</h3>
              <p>{t.lede}</p>
              <span className="tool-foot mono">
                {waitlist[t.id] ? "✓ On the waitlist" : t.status} <b aria-hidden="true">↗</b>
              </span>
            </button>
          ))}
        </div>
      </section>
    </Page>
  );
}
