import Page, { PageHead } from "../components/Page.jsx";
import { blocks, categories } from "../data/blocks.js";
import { goBrowse, Link } from "../lib/route.jsx";
import "./pages.css";

const PRINCIPLES = [
  ["Production-ready by default", "Blocks handle errors, validation and edge cases instead of showing only the happy path."],
  ["Small and copy-friendly", "Minimal dependencies and no hidden framework lock-in. Take what you need and leave the rest."],
  ["Easy to understand", "Every block explains what it does, when to use it, and what trade-offs it makes."],
  ["Tested", "Blocks ship with tests that show how they behave and protect them from regressions."],
];

const STATS = [
  [blocks.length, "blocks"],
  [categories.length - 1, "categories"],
  [2, "languages"],
  [0, "dependencies to install"],
];

export default function About() {
  return (
    <Page className="about">
      <PageHead
        plate="fog"
        eyebrow="About"
        title={
          <>
            Code you keep rewriting, <i>written once.</i>
          </>
        }
        lede="Every backend needs the same twenty pieces. Most teams write them from scratch, under pressure, and get one edge case wrong. infra-blocks is those pieces, done properly once."
      >
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link> / <b>About</b>
        </nav>
      </PageHead>

      <div className="stats">
        {STATS.map(([n, l]) => (
          <div key={l} className="stat">
            <b>{n}</b>
            <span className="mono">{l}</span>
          </div>
        ))}
      </div>

      <section className="page-section about-split">
        <h2>
          What a block <i>is.</i>
        </h2>
        <div className="about-text">
          <p>
            A block is a unit of code with a source file, a description of the problem it solves, a short usage example,
            honest notes about its limits, and tests. It is small enough to read in one sitting.
          </p>
          <p>
            You copy it into your project and own it. No package to upgrade, no breaking change arriving on a Friday. When
            a block improves, the <Link to="/changelog">changelog</Link> tells you, and you decide.
          </p>
        </div>
      </section>

      <section className="page-section">
        <div className="section-head">
          <h2>
            Four <i>principles.</i>
          </h2>
        </div>
        <ol className="principles">
          {PRINCIPLES.map(([t, d], i) => (
            <li key={t}>
              <span className="mono">{String(i + 1).padStart(2, "0")}</span>
              <h3>{t}</h3>
              <p>{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="page-section about-cta card mac">
        <div>
          <p className="eyebrow">Built in public</p>
          <h2>
            Read the source, <i>or add to it.</i>
          </h2>
        </div>
        <div className="about-acts">
          <button className="btn btn-ink" onClick={() => goBrowse()}>
            Browse blocks ↗
          </button>
          <Link className="btn btn-line" to="/submit">
            Submit a block
          </Link>
          <a className="btn btn-line" href="https://github.com/Aniket-Rathour/infra-blocks" target="_blank" rel="noreferrer">
            GitHub ↗
          </a>
        </div>
      </section>
    </Page>
  );
}
