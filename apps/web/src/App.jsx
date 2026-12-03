import { useEffect, useState } from "react";
import { blocks, categories } from "./data/blocks.js";
import {
  copyText,
  downloadText,
  useFlash,
  useReveal,
  useScrollVar,
} from "./utils.js";

const GITHUB = "https://github.com/Aniket-Rathour/infra-blocks";

// Ask the blocks section to filter, then scroll to it.
function showBlocks(detail) {
  window.dispatchEvent(new CustomEvent("infra:filter", { detail }));
  document.getElementById("blocks")?.scrollIntoView({ behavior: "smooth" });
}

function CopyButton({ text }) {
  const [label, flash] = useFlash("Copy", "Copied");
  return (
    <button
      className="btn btn-line"
      onClick={async () => {
        if (await copyText(text)) flash();
      }}
    >
      {label}
    </button>
  );
}

function DownloadButton({ filename, text }) {
  const [label, flash] = useFlash("Download", "Saved");
  return (
    <button
      className="btn btn-ink"
      onClick={() => {
        downloadText(filename, text);
        flash();
      }}
    >
      {label}
    </button>
  );
}

function Reveal({ children, className = "" }) {
  const ref = useReveal();
  return (
    <div ref={ref} className={"reveal " + className}>
      {children}
    </div>
  );
}

// Shared SVG filters that rough up edges so shapes read as ink on paper.
function InkDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <defs>
        <filter id="ink" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.018 0.03" numOctaves="3" seed="4" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="14" />
          <feGaussianBlur stdDeviation="0.5" />
        </filter>
        <filter id="wash" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.01 0.018" numOctaves="4" seed="9" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="44" />
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
      </defs>
    </svg>
  );
}

function Mountains() {
  return (
    <svg
      className="mountains"
      viewBox="0 0 1200 420"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <g filter="url(#wash)">
        <path
          d="M0 300 L110 232 L210 272 L350 160 L470 262 L610 196 L760 284 L900 182 L1040 262 L1200 214 L1200 420 L0 420Z"
          fill="#c4c4c8"
          opacity="0.55"
        />
        <path
          d="M0 340 L140 270 L260 312 L420 214 L560 306 L700 244 L860 326 L1010 250 L1200 300 L1200 420 L0 420Z"
          fill="#9c9ca2"
          opacity="0.5"
        />
        <path
          d="M0 382 L180 330 L330 368 L520 300 L700 372 L900 318 L1080 366 L1200 340 L1200 420 L0 420Z"
          fill="#6e6e75"
          opacity="0.4"
        />
      </g>
    </svg>
  );
}

function Branch() {
  return (
    <svg className="branch" viewBox="0 0 520 260" aria-hidden="true">
      <g filter="url(#ink)" fill="none" stroke="#141417" strokeLinecap="round">
        <path d="M520 40 C 430 52, 380 40, 300 86 S 150 110, 40 160" strokeWidth="7" />
        <path d="M300 86 C 270 60, 250 40, 214 30" strokeWidth="3.4" />
        <path d="M200 104 C 176 84, 150 72, 118 70" strokeWidth="3" />
        <path d="M120 130 C 100 112, 84 100, 56 96" strokeWidth="2.4" />
        <path d="M420 48 C 410 24, 398 12, 380 4" strokeWidth="2.6" />
      </g>
      <g filter="url(#ink)" fill="#141417">
        {[
          [214, 30, 20],
          [118, 70, 25],
          [56, 96, -12],
          [380, 4, 40],
          [260, 52, 70],
          [160, 92, 10],
        ].map(([x, y, r]) => (
          <path
            key={x + "-" + y}
            transform={"translate(" + x + " " + y + ") rotate(" + r + ")"}
            d="M0 0 L8 -7 L6 -2 L14 -2 L7 3 L10 10 L2 6 L-4 12 L-4 4 L-12 2 L-5 -2 Z"
          />
        ))}
      </g>
    </svg>
  );
}

// Category tags hung from a branch, like paper charms. Clicking one filters.
function HangingTags() {
  const list = categories.filter((c) => c !== "All");
  return (
    <div className="tags" role="group" aria-label="Browse by category">
      {list.map((c, i) => (
        <button
          key={c}
          className="tag"
          style={{ "--i": i }}
          onClick={() => showBlocks({ category: c, query: "" })}
        >
          <span className="tag-string" aria-hidden="true" />
          <span className="tag-paper">{c}</span>
        </button>
      ))}
    </div>
  );
}

function Nav() {
  return (
    <header className="nav">
      <a className="logo" href="#top" aria-label="infra-blocks home">
        <span className="logo-mark" aria-hidden="true">
          ib
        </span>
      </a>
      <nav className="nav-links" aria-label="Primary">
        <a href="#top">Home</a>
        <a href="#blocks">Blocks</a>
        <a href="#how">How it works</a>
        <a href="#ai">For AI</a>
        <a className="btn btn-ink btn-sm" href="#blocks">
          Browse
        </a>
      </nav>
    </header>
  );
}

function Hero() {
  const [query, setQuery] = useState("");
  const featured = blocks.find((b) => b.id === "client-ip") ?? blocks[0];
  const featuredFile = featured.files[0];

  return (
    <section className="hero" id="top">
      <div className="hero-bg" aria-hidden="true">
        <Mountains />
        <Branch />
      </div>

      <Nav />

      <div className="hero-inner">
        <h1 className="wordmark" aria-label="infra blocks">
          <span className="wordmark-small mono">infra.</span>
          BLOCKS
        </h1>

        <div className="hero-grid">
          <div className="hero-copy">
            <p className="eyebrow mono">Production-ready code blocks</p>
            <blockquote className="quote">
              <p>
                “Write it once, properly. <br />
                Ship it everywhere.”
              </p>
            </blockquote>
            <p className="lede">
              A library of tested code you can find in seconds, copy in one
              click, or download as a file. Your AI can search it too.
            </p>

            <form
              className="search"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                showBlocks({ query, category: "All" });
              }}
            >
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find a block: password, cors, rate limit…"
                aria-label="Search blocks"
              />
              <button className="btn btn-ink" type="submit">
                Find <span aria-hidden="true">↗</span>
              </button>
            </form>
          </div>

          <div className="hero-card">
            <div className="frame">
              <div className="frame-head mono">
                <span>{featuredFile.name}</span>
                <span>{featured.category}</span>
              </div>
              <pre className="code mono">
                <code>{featuredFile.code}</code>
              </pre>
              <div className="code-actions">
                <CopyButton text={featuredFile.code} />
                <DownloadButton filename={featuredFile.name} text={featuredFile.code} />
              </div>
            </div>
          </div>

          <HangingTags />
        </div>
      </div>
    </section>
  );
}

function BlockCard({ block, index }) {
  const [active, setActive] = useState(0);
  const file = block.files[active];
  const allCode = block.files.map((f) => "// " + f.name + "\n" + f.code).join("\n\n");

  return (
    <article className="frame block-card">
      <div className="frame-head mono">
        <span>{String(index + 1).padStart(2, "0")}</span>
        <span>{block.category}</span>
      </div>
      <h3>{block.title}</h3>
      <p className="muted">{block.description}</p>
      <p className="meta mono">
        <span>{block.language}</span>
        <span>
          {block.dependencies.length
            ? block.dependencies.join(", ")
            : "no dependencies"}
        </span>
      </p>

      <div className="file-tabs" role="tablist" aria-label={block.title + " files"}>
        {block.files.map((f, i) => (
          <button
            key={f.path}
            role="tab"
            aria-selected={i === active}
            className={"file-tab mono" + (i === active ? " active" : "")}
            onClick={() => setActive(i)}
          >
            {f.name}
          </button>
        ))}
      </div>

      <pre className="code mono small" tabIndex={0}>
        <code>{file.code}</code>
      </pre>
      <div className="code-actions">
        <CopyButton text={file.code} />
        <DownloadButton filename={file.name} text={file.code} />
        {block.files.length > 1 && <CopyAllButton text={allCode} />}
      </div>
    </article>
  );
}

function CopyAllButton({ text }) {
  const [label, flash] = useFlash("Copy all", "Copied");
  return (
    <button
      className="btn btn-quiet"
      onClick={async () => {
        if (await copyText(text)) flash();
      }}
    >
      {label}
    </button>
  );
}

function Blocks() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");

  // The hero search and the hanging tags hand their choice to this section.
  useEffect(() => {
    const handler = (e) => {
      if (e.detail.query !== undefined) setQuery(e.detail.query);
      if (e.detail.category !== undefined) setCategory(e.detail.category);
    };
    window.addEventListener("infra:filter", handler);
    return () => window.removeEventListener("infra:filter", handler);
  }, []);

  const q = query.trim().toLowerCase();
  const visible = blocks.filter((b) => {
    const text = (b.title + " " + b.description + " " + b.category).toLowerCase();
    return (!q || text.includes(q)) && (category === "All" || b.category === category);
  });

  return (
    <section className="section" id="blocks">
      <Reveal>
        <p className="eyebrow mono">01 / Find</p>
        <h2>Blocks</h2>
        <p className="lede">
          Search by problem, filter by category, then copy the code or download
          the file. Every block is small, typed, and handles its edge cases.
        </p>
      </Reveal>

      <div className="filters">
        <input
          className="field"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search blocks"
          aria-label="Search blocks"
        />
        <div className="chips" role="group" aria-label="Categories">
          {categories.map((c) => (
            <button
              key={c}
              aria-pressed={category === c}
              className={"chip-btn" + (category === c ? " active" : "")}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {visible.length ? (
        <div className="grid">
          {visible.map((b, i) => (
            <Reveal key={b.id}>
              <BlockCard block={b} index={i} />
            </Reveal>
          ))}
        </div>
      ) : (
        <p className="empty mono">No blocks match that yet.</p>
      )}
    </section>
  );
}

// A dark ink band with a glowing form and coordinate labels. Short on purpose.
function Slam() {
  return (
    <section className="slam" aria-label="Highlights">
      <svg className="drip" viewBox="0 0 1200 120" preserveAspectRatio="none" aria-hidden="true">
        <path
          filter="url(#wash)"
          fill="#0c0c10"
          d="M0 120 L0 40 C 120 10, 200 70, 320 40 S 520 0, 640 38 S 900 80, 1020 36 S 1160 20, 1200 40 L1200 120Z"
        />
      </svg>
      <div className="glow" aria-hidden="true" />
      <span className="mono hud hud-a">x: 379 y: 510</span>
      <span className="mono hud hud-b">x: 715 y: 694</span>
      <span className="mono hud hud-c">x: 307 y: 614</span>
      <p className="slam-text">
        Tested. Typed. <em>Boring in production.</em>
      </p>
    </section>
  );
}

const steps = [
  { n: "01", title: "Find", text: "Search the library by problem, not by package name." },
  {
    n: "02",
    title: "Copy or download",
    text: "Take the code with one click, or save the file straight to disk.",
  },
  {
    n: "03",
    title: "Ship",
    text: "Drop it in, read the notes, and move on. It is already tested.",
  },
];

function How() {
  return (
    <section className="section" id="how">
      <Reveal>
        <p className="eyebrow mono">02 / How it works</p>
        <h2>
          Three steps.
          <br />
          No rewrites.
        </h2>
      </Reveal>
      <div className="steps">
        {steps.map((s) => (
          <Reveal key={s.n}>
            <div className="step">
              <span className="step-n">{s.n}</span>
              <h3>{s.title}</h3>
              <p className="muted">{s.text}</p>
            </div>
          </Reveal>
        ))}
      </div>
      <Reveal className="stats">
        <div>
          <span className="stat-n">{String(blocks.length).padStart(2, "0")}</span>
          <span className="mono">blocks to start</span>
        </div>
        <div>
          <span className="stat-n">{String(categories.length - 1).padStart(2, "0")}</span>
          <span className="mono">categories</span>
        </div>
        <div>
          <span className="stat-n">1</span>
          <span className="mono">click to copy</span>
        </div>
      </Reveal>
    </section>
  );
}

// Light-theme wireframe with coordinate labels.
function Wireframe() {
  const pts = [
    [70, 250],
    [150, 90],
    [270, 130],
    [340, 70],
    [360, 250],
    [210, 300],
  ];
  return (
    <svg className="wire" viewBox="0 0 420 360" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1">
        <rect x="40" y="40" width="340" height="280" strokeDasharray="3 5" />
        <polygon points="70,250 150,90 270,130 340,70 360,250 210,300" />
        <polyline points="150,90 210,300 270,130" />
        <circle cx="210" cy="180" r="62" strokeDasharray="2 4" />
      </g>
      <g fill="currentColor">
        {pts.map(([x, y]) => (
          <circle key={x + "-" + y} cx={x} cy={y} r="2.6" />
        ))}
      </g>
      <g fontFamily="JetBrains Mono, monospace" fontSize="9" fill="currentColor">
        <text x="40" y="32">x: 040 y: 040</text>
        <text x="296" y="32">x: 380 y: 040</text>
        <text x="40" y="336">x: 040 y: 320</text>
        <text x="286" y="336">x: 380 y: 320</text>
        <text x="154" y="82">x: 150 y: 090</text>
        <text x="344" y="62">x: 340 y: 070</text>
      </g>
    </svg>
  );
}

function AI() {
  const [label, flash] = useFlash("Copy", "Copied");
  const cmd = "infra add password-hashing";
  return (
    <section className="section blush" id="ai">
      <Reveal className="ai">
        <div>
          <p className="eyebrow mono">03 / For your AI</p>
          <h2>
            Your AI can search it too.
            <br />
            And import it.
          </h2>
          <p className="lede">
            A Claude plugin and a VS Code extension are on the way. Ask for a
            rate limiter and your assistant finds the block here, then imports
            it straight into your project.
          </p>
          <ul className="soon">
            <li>
              <span className="chip">Soon</span> Claude plugin
            </li>
            <li>
              <span className="chip">Soon</span> VS Code extension
            </li>
            <li>
              <span className="chip">Soon</span> Command-line tool
            </li>
          </ul>
        </div>

        <div className="ai-visual">
          <Wireframe />
          <div className="frame term">
            <div className="frame-head mono">
              <span>terminal</span>
              <span>infra</span>
            </div>
            <pre className="code mono">
              <code>
                {"$ " + cmd + "\n"}
                <span className="ok">✓</span> fetched password-hashing{"\n"}
                <span className="ok">✓</span> wrote password.go, policy.go{"\n"}
                <span className="ok">✓</span> added golang.org/x/crypto
              </code>
            </pre>
            <div className="code-actions">
              <button
                className="btn btn-line"
                onClick={async () => {
                  if (await copyText(cmd)) flash();
                }}
              >
                {label}
              </button>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <p className="footer-word" aria-hidden="true">
        BLOCKS
      </p>
      <div className="footer-row">
        <span className="mono">infra-blocks · early stage</span>
        <a className="mono link" href={GITHUB} target="_blank" rel="noreferrer">
          github.com/Aniket-Rathour/infra-blocks
        </a>
      </div>
    </footer>
  );
}

export default function App() {
  useScrollVar();
  return (
    <>
      <InkDefs />
      <Hero />
      <Blocks />
      <Slam />
      <How />
      <AI />
      <Footer />
    </>
  );
}
