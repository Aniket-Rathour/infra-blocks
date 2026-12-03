import { blocks, blockById, lineCount } from "../data/blocks.js";
import Page, { CodePanel, Command, SaveButton } from "../components/Page.jsx";
import { toast } from "../components/Toast.jsx";
import { copyText, downloadText, useFlash } from "../lib/dom.js";
import { actions } from "../lib/store.js";
import { goBlock, goBrowse, Link } from "../lib/route.jsx";
import NotFound from "./NotFound.jsx";
import "./pages.css";

const testName = (b) => b.filename.replace(/\.(\w+)$/, (m, ext) => (ext === "go" ? "_test.go" : ".test." + ext));

// One block, in full: source, usage, tests and notes, with everything you
// need to take it.
export default function BlockPage({ id }) {
  const b = blockById(id);
  const [copyLabel, flashCopy] = useFlash("Copy source", "Copied ✓");
  const [shareLabel, flashShare] = useFlash("Share", "Link copied");
  if (!b) return <NotFound what="block" />;

  const i = blocks.indexOf(b);
  const prev = blocks[(i - 1 + blocks.length) % blocks.length];
  const next = blocks[(i + 1) % blocks.length];
  const related = blocks.filter((x) => x.category === b.category && x.id !== b.id).slice(0, 3);
  const more = related.length < 3 ? blocks.filter((x) => x.category !== b.category).slice(0, 3 - related.length) : [];

  return (
    <Page className="block-page">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link> / <Link to="/browse">Blocks</Link> /{" "}
        <Link to="/browse" query={{ cat: b.category }}>
          {b.category}
        </Link>{" "}
        / <b>{b.title}</b>
      </nav>

      <header className="bp-head">
        <div>
          <p className="eyebrow">
            {b.category} · {b.language}
          </p>
          <h1>
            {b.title.split(" ").slice(0, -1).join(" ")} <i>{b.title.split(" ").slice(-1)}</i>
          </h1>
          <p className="bp-about">{b.about}</p>
        </div>
        <div className="bp-acts">
          <button
            className="btn btn-ink"
            onClick={async () => {
              if (await copyText(b.code)) {
                flashCopy();
                actions.countCopy();
                toast("Source copied", { sub: b.filename });
              }
            }}
          >
            {copyLabel}
          </button>
          <button
            className="btn btn-line"
            onClick={() => {
              downloadText(b.filename, b.code + "\n");
              toast("Downloaded", { sub: b.filename, icon: "↓" });
            }}
          >
            Download <span aria-hidden="true">↓</span>
          </button>
          <SaveButton id={b.id} title={b.title} wide />
          <button
            className="btn-ghost"
            onClick={async () => {
              const url = window.location.href;
              if (navigator.share) {
                try {
                  await navigator.share({ title: b.title + " · infra-blocks", url });
                  return;
                } catch {
                  /* cancelled: fall back to copying */
                }
              }
              if (await copyText(url)) {
                flashShare();
                toast("Link copied", { sub: url.replace(/^https?:\/\//, "") });
              }
            }}
          >
            {shareLabel}
          </button>
        </div>
      </header>

      <div className="bp-body">
        <div className="bp-main">
          <Command text={"npx infra-blocks add " + b.id} />
          <CodePanel
            title={b.title}
            tabs={[
              { label: b.filename, code: b.code },
              { label: "usage", code: b.usage },
              { label: testName(b), code: b.tests },
            ]}
          />
          <section className="bp-notes">
            <h2>
              Notes <i>& trade-offs</i>
            </h2>
            <ul>
              {b.notes.map((n, k) => (
                <li key={k}>
                  <span className="mono">{String(k + 1).padStart(2, "0")}</span>
                  {n}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="bp-side">
          <div className="card mac">
            <p className="eyebrow">At a glance</p>
            <dl className="bp-dl">
              <div>
                <dt>Category</dt>
                <dd>
                  <button onClick={() => goBrowse("", b.category)}>{b.category} ↗</button>
                </dd>
              </div>
              <div>
                <dt>Language</dt>
                <dd>{b.language}</dd>
              </div>
              <div>
                <dt>Size</dt>
                <dd>{lineCount(b)} lines</dd>
              </div>
              <div>
                <dt>Depends on</dt>
                <dd>{b.deps}</dd>
              </div>
              <div>
                <dt>Tests</dt>
                <dd>Included</dd>
              </div>
              <div>
                <dt>Updated</dt>
                <dd>{new Date(b.updated).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</dd>
              </div>
            </dl>
          </div>
          <div className="card mac bp-help">
            <p className="eyebrow">Found a problem?</p>
            <p>Every block is reviewed in public. Suggest a fix or a better approach.</p>
            <Link className="arrow-link" to="/submit" query={{ improve: b.id }}>
              Suggest an improvement <span aria-hidden="true">→</span>
            </Link>
          </div>
        </aside>
      </div>

      <section className="page-section">
        <div className="section-head">
          <h2>
            More like <i>this.</i>
          </h2>
          <Link className="arrow-link" to="/browse" query={{ cat: b.category }}>
            All {b.category.toLowerCase()} blocks <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="grid-3">
          {[...related, ...more].map((r) => (
            <button key={r.id} className="card mac rel-card" onClick={() => goBlock(r.id)}>
              <span className="rel-top">
                <span className="tag">{r.category}</span>
                <span className="mono rel-file">{r.filename}</span>
              </span>
              <h3>{r.title}</h3>
              <p>{r.note}</p>
              <span className="rel-go" aria-hidden="true">
                ↗
              </span>
            </button>
          ))}
        </div>
      </section>

      <nav className="pager" aria-label="Other blocks">
        <button onClick={() => goBlock(prev.id)}>
          <small className="mono">← Previous</small>
          {prev.title}
        </button>
        <button onClick={() => goBlock(next.id)}>
          <small className="mono">Next →</small>
          {next.title}
        </button>
      </nav>
    </Page>
  );
}
