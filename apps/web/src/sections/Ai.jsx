import { useEffect, useState } from "react";
import { blocks } from "../data/blocks.js";
import { CodeLines } from "../lib/highlight.jsx";
import { useInView, useReveal } from "../lib/dom.js";
import MacWindow, { WindowTray } from "../components/MacWindow.jsx";
import { useWindows } from "../lib/windows.js";
import { go, Link } from "../lib/route.jsx";
import "./Ai.css";

// Steps through stages: stage i lasts durations[i] ms, then the loop restarts.
function useStages(durations, run, restartAfter = 2600) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (!run) {
      setStage(0);
      return;
    }
    let k = 0;
    let t;
    const go = () => {
      setStage(k);
      const d = durations[k];
      k++;
      if (k >= durations.length) {
        k = 0;
        t = setTimeout(go, d + restartAfter);
      } else t = setTimeout(go, d);
    };
    go();
    return () => clearTimeout(t);
  }, [durations, run, restartAfter]);
  return stage;
}

function useTyped(text, on, speed = 42) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on) {
      setN(0);
      return;
    }
    setN(0);
    let i = 0;
    const id = setInterval(() => {
      i++;
      setN(i);
      if (i >= text.length) clearInterval(id);
    }, speed);
    return () => clearInterval(id);
  }, [text, on, speed]);
  return text.slice(0, n);
}

const bucket = blocks.find((b) => b.id === "token-bucket");

const LOGIN_BEFORE = [
  'import { Router } from "express";',
  'import { verifyPassword } from "./auth";',
  "",
  "export const login = Router();",
  "",
  'login.post("/login", async (req, res) => {',
  "  const user = await findUser(req.body.email);",
  "  if (!user || !verifyPassword(req.body.password, user.hash)) {",
  '    return res.status(401).json({ error: "invalid credentials" });',
  "  }",
  "  res.json({ token: issueToken(user) });",
  "});",
].join("\n");

const LOGIN_AFTER = [
  'import { Router } from "express";',
  'import { verifyPassword } from "./auth";',
  'import { TokenBucket } from "./token-bucket";',
  "",
  "export const login = Router();",
  "const limiter = new TokenBucket(5, 5 / 60);",
  "",
  'login.post("/login", async (req, res) => {',
  '  if (!limiter.take()) return res.status(429).end();',
  "  const user = await findUser(req.body.email);",
  "  if (!user || !verifyPassword(req.body.password, user.hash)) {",
  '    return res.status(401).json({ error: "invalid credentials" });',
  "  }",
  "  res.json({ token: issueToken(user) });",
  "});",
].join("\n");

function Tool({ name, arg, result, state }) {
  return (
    <div className={"tool " + state}>
      <span className="tool-ico" aria-hidden="true">
        {state === "done" ? "✓" : <i className="spin" />}
      </span>
      <span className="tool-name mono">
        {name}
        <em>({arg})</em>
      </span>
      {state === "done" && <span className="tool-res mono">{result}</span>}
    </div>
  );
}

const CLAUDE_STAGES = [2600, 1000, 1000, 1100, 2400, 4200];
const PROMPT = "Add rate limiting to my login route";

export function ClaudeDemo({ run }) {
  const stage = useStages(CLAUDE_STAGES, run);
  const typed = useTyped(PROMPT, run && stage === 0, 55);
  const toolState = (n) => (stage > n ? "done" : stage === n ? "run" : "wait");
  const answered = stage >= 5;
  return (
    <div className="split2">
      <div className="pane chat">
        <div className="pane-head mono">Claude · infra-blocks plugin</div>
        <div className="bubble user">{stage === 0 ? typed : PROMPT}{stage === 0 && <i className="caret" />}</div>
        <div className="tools">
          {stage >= 1 && <Tool name="search_blocks" arg={'"rate limit"'} result="2 blocks" state={toolState(1)} />}
          {stage >= 2 && <Tool name="get_block" arg={'"token-bucket"'} result="1 file, 18 lines" state={toolState(2)} />}
          {stage >= 3 && <Tool name="add_block" arg={'"token-bucket"'} result="wrote src/token-bucket.ts" state={toolState(3)} />}
        </div>
        {answered && (
          <div className="bubble bot">
            Added <b>token-bucket.ts</b> and wired it into <b>routes/login.ts</b>:
            5 attempts, refilled once a minute. Tests pass.
            <span className="chips mono">
              <i className="add">+ 24</i>
              <i className="del">− 0</i>
              <i>✓ 3 tests</i>
            </span>
          </div>
        )}
      </div>
      <div className="pane editor">
        <div className="tabs mono">
          <span className={stage < 4 ? "on" : ""}>routes/login.ts</span>
          {stage >= 4 && <span className={stage === 4 ? "on new" : ""}>token-bucket.ts</span>}
          {stage >= 5 && <span className="on">routes/login.ts</span>}
        </div>
        <div className="code mono">
          {stage < 3 && <CodeLines code={LOGIN_BEFORE} />}
          {stage === 3 && <div className="dim"><CodeLines code={LOGIN_BEFORE} /></div>}
          {stage === 4 && (
            <div className="reveal-lines">
              <CodeLines code={bucket.code} max={15} animate />
            </div>
          )}
          {stage >= 5 && <CodeLines code={LOGIN_AFTER} />}
        </div>
      </div>
    </div>
  );
}

const VS_STAGES = [2400, 1500, 2600, 3600];
const PALETTE = "infra: add block rate";

export function VsCodeDemo({ run }) {
  const stage = useStages(VS_STAGES, run);
  const typed = useTyped(PALETTE, run && stage === 0, 70);
  const inserted = stage >= 2;
  return (
    <div className="vs">
      <div className="vs-side mono">
        <div className="vs-h">EXPLORER</div>
        <div>▾ src</div>
        <div className="f">&nbsp;&nbsp;routes/login.ts</div>
        <div className="f">&nbsp;&nbsp;auth.ts</div>
        <div className={"f" + (inserted ? " new" : " hide")}>&nbsp;&nbsp;token-bucket.ts</div>
      </div>
      <div className="vs-main">
        <div className="code mono">
          <CodeLines code={inserted ? LOGIN_AFTER : LOGIN_BEFORE} />
        </div>
        {stage < 2 && (
          <div className="palette mac-dark">
            <div className="pal-in mono">
              <span>&gt;</span> {stage === 0 ? typed : PALETTE}
              {stage === 0 && <i className="caret" />}
            </div>
            {stage >= 1 && (
              <ul className="pal-list">
                <li className="sel">
                  <b>infra: add block</b> <span>Rate limiter</span>
                  <small className="mono">TypeScript</small>
                </li>
                <li>
                  <b>infra: add block</b> <span>Rate limit with backoff</span>
                  <small className="mono">Go</small>
                </li>
              </ul>
            )}
          </div>
        )}
      </div>
      <div className={"vs-status mono" + (stage >= 3 ? " ok" : "")}>
        {stage >= 3 ? "✓ token-bucket added · 3 tests passing" : "infra-blocks"}
      </div>
    </div>
  );
}

const CLI_LINES = [
  ['$ infra search "rate limit"', "cmd"],
  ["  token-bucket        Reliability  TypeScript", "dim"],
  ["  rate-limit-backoff  Security     Go", "dim"],
  ["$ infra add token-bucket", "cmd"],
  ["  ✓ fetched token-bucket", "ok"],
  ["  ✓ wrote src/token-bucket.ts", "ok"],
  ["  ✓ tests passing (3)", "ok"],
];

export function CliDemo({ run }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!run) {
      setN(0);
      return;
    }
    const id = setInterval(() => setN((v) => (v >= CLI_LINES.length + 4 ? 0 : v + 1)), 800);
    return () => clearInterval(id);
  }, [run]);
  return (
    <div className="cli mono">
      {CLI_LINES.slice(0, Math.min(n, CLI_LINES.length)).map(([t, c], i) => (
        <div key={i} className={"cl " + c}>
          {t}
        </div>
      ))}
      <i className="caret" />
    </div>
  );
}

const TABS = [
  { id: "claude", label: "Claude plugin", title: "Claude · infra-blocks", Demo: ClaudeDemo },
  { id: "vscode", label: "VS Code", title: "login.ts · VS Code", Demo: VsCodeDemo },
  { id: "cli", label: "Command line", title: "terminal · infra", Demo: CliDemo },
];

const POINTS = [
  { t: "It searches the library", d: "Your assistant looks for a tested block by the problem you described, instead of improvising one from memory." },
  { t: "It imports, not pastes", d: "The block lands as a real file in your project, with its tests, wired in where you asked." },
  { t: "It checks that it works", d: "Tests run before it tells you it is done, so you review a result instead of a guess." },
];

export default function Ai() {
  const [tab, setTab] = useState("claude");
  const [viewRef, inView] = useInView("-80px");
  const head = useReveal();
  const stageRef = useReveal(0.1);
  const wm = useWindows();
  const cur = TABS.find((t) => t.id === tab);
  return (
    <section className="ai" id="ai">
      <div className="ai-glow ai-glow-a" aria-hidden="true" />
      <div className="ai-glow ai-glow-b" aria-hidden="true" />
      <div className="ai-inner">
        <header className="ai-head reveal" ref={head}>
          <div>
            <p className="eyebrow">( 03 ) For your AI</p>
            <h2>
              Your AI reaches for <i>proven code.</i>
            </h2>
          </div>
          <p className="ai-lede">
            A Claude plugin and a VS Code extension are on the way. They search
            this library for you, import the block, and run its tests before
            they say done.
          </p>
        </header>

        <div
          className="ai-stage reveal"
          ref={(el) => {
            stageRef.current = el;
            viewRef.current = el;
          }}
          style={{ "--d": ".1s" }}
        >
          <div className="seg mac" role="tablist" aria-label="Integrations">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)} onDoubleClick={() => go("/tools/" + t.id)}>
                {t.label}
                <i className="soon mono">soon</i>
              </button>
            ))}
          </div>

          <WindowTray wm={wm} labels={{ ai: cur.title }} />

          <MacWindow id="ai" wm={wm} title={cur.title} className="ai-win mac-dark win">
            <div className="ai-body" key={tab}>
              <cur.Demo run={inView} />
            </div>
          </MacWindow>
        </div>

        <div className="ai-cta">
          <Link className="btn btn-ink" to={"/tools/" + tab}>
            Join the {TABS.find((t) => t.id === tab).label} waitlist <span aria-hidden="true">↗</span>
          </Link>
          <Link className="btn btn-line" to={"/docs/" + tab}>
            Read the docs
          </Link>
        </div>

        <div className="ai-points">
          {POINTS.map((p, i) => (
            <div key={p.t}>
              <span className="mono">{String(i + 1).padStart(2, "0")}</span>
              <h3>{p.t}</h3>
              <p>{p.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
