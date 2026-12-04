import { useMemo, useState } from "react";
import Page, { PageHead } from "../../components/Page.jsx";
import { toast } from "../../components/Toast.jsx";
import { addSample, clearSample, summarize, useEvents } from "../../lib/analytics.js";
import { health, gradeColor } from "../../lib/health.js";
import { ADMIN } from "../../lib/admin.js";
import { useAllBlocks } from "../../lib/store.js";
import { go, Link } from "../../lib/route.jsx";
import Bar from "./Bar.jsx";
import "./admin.css";

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const delta = ({ now, before }) => (before ? Math.round(((now - before) / before) * 100) : now ? 100 : 0);

// line chart, hand-drawn SVG: views as an area, copies + installs as a line
function Trend({ series }) {
  const W = 760;
  const H = 200;
  const P = 26;
  const max = Math.max(4, ...series.map((d) => d.view));
  const x = (i) => P + (i * (W - P * 2)) / Math.max(1, series.length - 1);
  const y = (v) => H - P - (v / max) * (H - P * 2);
  const path = (k) => series.map((d, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(d[k]).toFixed(1)).join(" ");
  const take = series.map((d) => ({ ...d, take: d.copy + d.install }));
  const takePath = take.map((d, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(d.take).toFixed(1)).join(" ");
  const [hover, setHover] = useState(null);
  return (
    <svg className="an-trend" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Views and copies per day" onMouseLeave={() => setHover(null)}>
      <defs>
        <linearGradient id="an-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e9c479" stopOpacity=".45" />
          <stop offset="1" stopColor="#e9c479" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}>
          <line x1={P} x2={W - P} y1={y(max * f)} y2={y(max * f)} className="an-grid" />
          <text x={4} y={y(max * f) + 4} className="an-axis">
            {Math.round(max * f)}
          </text>
        </g>
      ))}
      <path d={path("view") + ` L${x(series.length - 1)} ${H - P} L${P} ${H - P} Z`} fill="url(#an-g)" />
      <path d={path("view")} className="an-line view" />
      <path d={takePath} className="an-line take" />
      {series.map((d, i) => (
        <rect key={i} x={x(i) - (W - P * 2) / series.length / 2} y={0} width={(W - P * 2) / series.length} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
      ))}
      {hover != null && (
        <g pointerEvents="none">
          <line x1={x(hover)} x2={x(hover)} y1={P / 2} y2={H - P} className="an-cursor" />
          <circle cx={x(hover)} cy={y(series[hover].view)} r="4" className="an-dot view" />
          <circle cx={x(hover)} cy={y(take[hover].take)} r="4" className="an-dot take" />
          <g transform={`translate(${Math.min(x(hover) + 10, W - 150)}, 14)`}>
            <rect width="140" height="54" rx="9" className="an-tip" />
            <text x="10" y="18" className="an-tipt">
              {series[hover].day.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}
            </text>
            <text x="10" y="34" className="an-tipv">
              {series[hover].view} views
            </text>
            <text x="10" y="48" className="an-tipv gold">
              {take[hover].take} taken
            </text>
          </g>
        </g>
      )}
    </svg>
  );
}

function Spark({ values }) {
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => (i * 60) / Math.max(1, values.length - 1) + "," + (18 - (v / max) * 16)).join(" ");
  return (
    <svg viewBox="0 0 60 20" className="an-spark" aria-hidden="true">
      <polyline points={pts} />
    </svg>
  );
}

export default function Analytics() {
  const events = useEvents();
  const blocks = useAllBlocks();
  const [days, setDays] = useState(30);
  const s = useMemo(() => summarize(events, days), [events, days]);
  const byId = Object.fromEntries(blocks.map((b) => [b.id, b]));
  const t = s.totals;
  const take = t.copy.now + t.download.now + t.install.now;
  const langTotal = Object.values(s.langs).reduce((a, b) => a + b, 0);
  const daily = (id) => {
    const day = 86400000;
    const from = Date.now() - 14 * day;
    return Array.from({ length: 14 }, (_, i) => events.filter((e) => e.id === id && e.e === "view" && e.t > from + i * day && e.t <= from + (i + 1) * day).length);
  };
  // views with no take: the blocks people look at and walk away from
  const leaky = s.blocks.filter((r) => r.view >= 8 && r.rate < 0.2).slice(0, 3);
  const quiet = blocks.filter((b) => b.published !== false && !s.blocks.some((r) => r.id === b.id));

  const kpis = [
    ["view", "Views", t.view],
    ["copy", "Copies", t.copy],
    ["install", "CLI installs", t.install],
    ["download", "Downloads", t.download],
    ["save", "Saves", t.save],
    ["search", "Searches", t.search],
  ];

  return (
    <Page className="admin an" cta={false}>
      <Bar tab="analytics" />
      <PageHead
        eyebrow={"Analytics · last " + days + " days" + (s.sample ? " · includes sample traffic" : "")}
        title={
          <>
            What gets <i>taken.</i>
          </>
        }
        lede="Views tell you what is interesting; copies, downloads and installs tell you what is useful. Until the API collects everyone's traffic, this shows this browser plus optional sample data."
      />
      <div className="ad-bar">
        <div className="ad-seg mac" role="group" aria-label="Period">
          {[7, 30, 90].map((d) => (
            <button key={d} className={days === d ? "on" : ""} onClick={() => setDays(d)} aria-pressed={days === d}>
              {d} days
            </button>
          ))}
        </div>
        <div className="ad-acts">
          {s.sample || events.some((e) => e.s) ? (
            <button className="btn btn-line" onClick={() => (clearSample(), toast("Sample traffic removed"))}>
              Remove sample traffic
            </button>
          ) : (
            <button className="btn btn-line" onClick={() => toast("Sample traffic added", { sub: addSample(blocks.filter((b) => b.published !== false)) + " events, marked as sample" })}>
              Load sample traffic
            </button>
          )}
        </div>
      </div>

      <div className="an-kpis">
        {kpis.map(([k, label, v]) => {
          const d = delta(v);
          return (
            <div key={k} className="an-kpi mac">
              <span className="mono">{label}</span>
              <b>{v.now.toLocaleString()}</b>
              <small className={d > 0 ? "up" : d < 0 ? "down" : ""}>{v.before || v.now ? (d > 0 ? "▲ " : d < 0 ? "▼ " : "") + Math.abs(d) + "% vs previous" : "no data yet"}</small>
            </div>
          );
        })}
      </div>

      <section className="an-card mac">
        <header>
          <h3>Every day</h3>
          <span className="an-legend mono">
            <i className="view" /> views <i className="take" /> copies + installs
          </span>
        </header>
        {s.events ? <Trend series={s.series} /> : <p className="ed-hint">No traffic yet. Browse a few blocks, or load sample traffic.</p>}
      </section>

      <div className="an-two">
        <section className="an-card mac">
          <header>
            <h3>Funnel</h3>
            <span className="mono">{pct(take, t.view.now)}% of views end in a take</span>
          </header>
          {[
            ["Viewed a block", t.view.now],
            ["Copied", t.copy.now],
            ["Downloaded", t.download.now],
            ["Installed with the CLI", t.install.now],
          ].map(([l, n]) => (
            <div key={l} className="an-fun">
              <span>{l}</span>
              <span className="an-barwrap">
                <span className="an-bar" style={{ width: Math.max(2, pct(n, t.view.now || 1)) + "%" }} />
              </span>
              <b className="mono">{n}</b>
            </div>
          ))}
        </section>
        <section className="an-card mac">
          <header>
            <h3>Languages people take</h3>
            <span className="mono">{langTotal} takes</span>
          </header>
          {Object.entries(s.langs)
            .sort((a, b) => b[1] - a[1])
            .map(([l, n]) => (
              <div key={l} className="an-fun">
                <span>{l}</span>
                <span className="an-barwrap">
                  <span className="an-bar lang" style={{ width: pct(n, langTotal) + "%" }} />
                </span>
                <b className="mono">{pct(n, langTotal)}%</b>
              </div>
            ))}
          {!langTotal && <p className="ed-hint">Nothing taken yet.</p>}
        </section>
      </div>

      <section className="an-card mac">
        <header>
          <h3>Blocks</h3>
          <span className="mono">sorted by takes · completeness: docs, tests and options filled in</span>
        </header>
        <div className="an-table" role="table">
          <div className="an-tr an-th mono" role="row">
            <span>Block</span>
            <span>Views · 14d</span>
            <span>Views</span>
            <span>Taken</span>
            <span>Take rate</span>
            <span>Complete</span>
          </div>
          {s.blocks.map((r) => {
            const b = byId[r.id];
            const h = b ? health(b) : null;
            return (
              <button key={r.id} className="an-tr" role="row" onClick={() => b && go(ADMIN + "/edit/" + r.id)}>
                <span>
                  <b>{b ? b.title : r.id}</b>
                  <small className="mono">{r.id}</small>
                </span>
                <Spark values={daily(r.id)} />
                <span className="mono">{r.view}</span>
                <span className="mono">{r.take}</span>
                <span className="an-rate">
                  <span className="an-barwrap">
                    <span className="an-bar" style={{ width: Math.min(100, Math.round(r.rate * 100)) + "%" }} />
                  </span>
                  <small className="mono">{Math.round(r.rate * 100)}%</small>
                </span>
                <span>{h && <i className="an-grade" style={{ "--g": gradeColor(h.grade) }}>{h.grade} · {h.score}</i>}</span>
              </button>
            );
          })}
        </div>
        {!s.blocks.length && <p className="ed-hint">No block has been opened in this period.</p>}
      </section>

      <div className="an-two">
        <section className="an-card mac">
          <header>
            <h3>What people search</h3>
            <span className="mono">{s.searches.length} different searches</span>
          </header>
          <ul className="an-q">
            {s.searches.slice(0, 12).map((q) => (
              <li key={q.q}>
                <span>“{q.q}”</span>
                <b className="mono">{q.n}</b>
                {q.empty / q.n > 0.5 && <i className="tag">no results</i>}
              </li>
            ))}
          </ul>
          {!s.searches.length && <p className="ed-hint">No searches yet.</p>}
        </section>
        <section className="an-card mac an-ideas">
          <header>
            <h3>Worth doing next</h3>
          </header>
          <ul>
            {s.missing.slice(0, 4).map((m) => (
              <li key={m.q}>
                <b>Build “{m.q}”.</b> Searched {m.n} times, nothing found.{" "}
                <Link to={ADMIN + "/new"}>Start a block →</Link>
              </li>
            ))}
            {leaky.map((r) => (
              <li key={r.id}>
                <b>{byId[r.id]?.title || r.id} leaks.</b> {r.view} views, only {Math.round(r.rate * 100)}% take it. A better example or a preset might help.{" "}
                <Link to={ADMIN + "/edit/" + r.id}>Open →</Link>
              </li>
            ))}
            {quiet.slice(0, 3).map((b) => (
              <li key={b.id}>
                <b>Nobody opened {b.title}.</b> Feature it in the next digest, or check its title.
              </li>
            ))}
            {!s.missing.length && !leaky.length && !quiet.length && <li>Nothing stands out. Ship more blocks.</li>}
          </ul>
        </section>
      </div>
    </Page>
  );
}
