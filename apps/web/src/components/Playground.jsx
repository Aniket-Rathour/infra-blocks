import { useEffect, useMemo, useRef, useState } from "react";
import { track } from "../lib/analytics.js";
import "./Playground.css";

// "Try it": a small live model of what the block does, driven by the same options
// the visitor picked in the customizer. Pure simulation, no network.

export const hasPlayground = (id) => id in SIMS;

export default function Playground({ block, values }) {
  const Sim = SIMS[block.id];
  const touched = useRef(false);
  if (!Sim) return null;
  const poke = () => {
    if (touched.current) return;
    touched.current = true;
    track("play", { id: block.id });
  };
  return (
    <section className="pg mac" onPointerDown={poke} onKeyDown={poke}>
      <header className="pg-head">
        <p className="eyebrow">Playground</p>
        <h2>
          Try it <i>before you take it.</i>
        </h2>
      </header>
      <Sim values={values || {}} />
    </section>
  );
}

// ---------------------------------------------------------------- shared bits

function Slider({ label, value, set, min, max, step = 1, unit = "" }) {
  return (
    <label className="pg-slider">
      <span>
        {label} <b className="mono">{value + unit}</b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} />
    </label>
  );
}

function Stat({ k, v, tone }) {
  return (
    <div className={"pg-stat" + (tone ? " t-" + tone : "")}>
      <b className="mono">{v}</b>
      <span>{k}</span>
    </div>
  );
}

// a scrolling strip of events over the last `span` ms
function Strip({ events, now, span = 6000, legend }) {
  return (
    <div className="pg-strip">
      <svg viewBox="0 0 600 44" preserveAspectRatio="none" aria-hidden="true">
        {events
          .filter((e) => now - e.t < span)
          .map((e, i) => {
            const x = 600 - ((now - e.t) / span) * 600;
            return <rect key={e.t + "-" + i} x={x - 1.5} y={e.kind === "ok" ? 6 : e.kind === "fast" ? 18 : 30} width="3" height="10" rx="1.5" className={"ev-" + e.kind} />;
          })}
      </svg>
      <div className="pg-legend mono">
        {legend.map(([k, l]) => (
          <span key={k}>
            <i className={"ev-" + k} /> {l}
          </span>
        ))}
        <span className="pg-ago">← last {span / 1000}s</span>
      </div>
    </div>
  );
}

function useClock(running, ms = 50) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(performance.now()), ms);
    return () => clearInterval(t);
  }, [running, ms]);
  return now;
}

// pause simulations that are off screen
function useVisible() {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) return setOn(true);
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, on];
}

const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// ---------------------------------------------------------------- retry with backoff

function RetrySim({ values }) {
  const [clients, setClients] = useState(24);
  const [outage, setOutage] = useState(2500);
  const [base, setBase] = useState(200);
  const [tries, setTries] = useState(6);
  const [seed, setSeed] = useState(7);
  const strategy = values.strategy || "exponential";
  const jitter = values.jitter === "on";
  const cap = 4000;

  const sim = useMemo(() => {
    const r = rng(seed);
    const rows = [];
    let wins = 0;
    for (let c = 0; c < clients; c++) {
      let t = r() * 120; // everyone shows up at about the same moment
      const hits = [];
      let ok = false;
      for (let i = 0; i < tries; i++) {
        const up = t >= outage;
        hits.push({ t, up });
        if (up) {
          ok = true;
          break;
        }
        let d = strategy === "fixed" ? base : strategy === "linear" ? Math.min(cap, base * (i + 1)) : Math.min(cap, base * 2 ** i);
        if (jitter) d += r() * d * 0.5;
        t += d;
      }
      if (ok) wins++;
      rows.push(hits);
    }
    const all = rows.flat();
    const end = Math.max(outage * 1.4, ...all.map((h) => h.t)) + 200;
    const bucket = 100;
    const counts = {};
    all.forEach((h) => (counts[Math.floor(h.t / bucket)] = (counts[Math.floor(h.t / bucket)] || 0) + 1));
    return { rows, wins, end, total: all.length, peak: Math.max(...Object.values(counts)), wasted: all.filter((h) => !h.up).length };
  }, [clients, outage, base, tries, strategy, jitter, seed]);

  const W = 600;
  const rowH = Math.max(6, Math.min(12, 220 / clients));
  const H = sim.rows.length * rowH + 22;
  const x = (t) => (t / sim.end) * W;
  return (
    <div className="pg-body">
      <p className="pg-lede">
        {clients} clients hit a service that is down for {(outage / 1000).toFixed(1)}s. Each dot is one attempt. Strategy <b>{strategy}</b>
        {jitter ? " with jitter" : " without jitter"} (change it in the options).
      </p>
      <svg className="pg-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Retry attempts over time">
        <rect x="0" y="0" width={x(outage)} height={H - 18} className="pg-down" />
        <text x={x(outage) - 4} y={H - 4} textAnchor="end" className="pg-ax">
          back up at {(outage / 1000).toFixed(1)}s
        </text>
        {sim.rows.map((hits, c) =>
          hits.map((h, i) => <circle key={c + "-" + i} cx={x(h.t)} cy={c * rowH + rowH / 2 + 2} r={Math.min(3.2, rowH / 2.6)} className={h.up ? "dot-ok" : "dot-fail"} />),
        )}
      </svg>
      <div className="pg-stats">
        <Stat k="got through" v={sim.wins + "/" + clients} tone={sim.wins === clients ? "ok" : "warn"} />
        <Stat k="attempts" v={sim.total} />
        <Stat k="wasted on a dead service" v={sim.wasted} />
        <Stat k="worst 100ms spike" v={sim.peak + " req"} tone={sim.peak > clients * 0.6 ? "bad" : "ok"} />
      </div>
      <div className="pg-controls">
        <Slider label="Clients" value={clients} set={setClients} min={4} max={60} />
        <Slider label="Outage" value={outage} set={setOutage} min={300} max={8000} step={100} unit="ms" />
        <Slider label="Base delay" value={base} set={setBase} min={50} max={1000} step={25} unit="ms" />
        <Slider label="Max attempts" value={tries} set={setTries} min={1} max={10} />
        <button className="btn btn-line" onClick={() => setSeed((s) => s + 1)}>
          Reshuffle ↻
        </button>
      </div>
      <p className="pg-tip">{jitter ? "Jitter spreads the herd out: the spike when the service comes back stays small." : "Turn on jitter in the options and watch the spike when the service recovers shrink."}</p>
    </div>
  );
}

// ---------------------------------------------------------------- token bucket

function BucketSim({ values }) {
  const [cap, setCap] = useState(10);
  const [rate, setRate] = useState(5);
  const [traffic, setTraffic] = useState(4);
  const [ref, visible] = useVisible();
  const now = useClock(visible);
  const st = useRef({ tokens: 10, last: performance.now(), nextReq: performance.now(), events: [] });

  const take = (t) => {
    const s = st.current;
    s.tokens = Math.min(cap, s.tokens + ((t - s.last) / 1000) * rate);
    s.last = t;
    const ok = s.tokens >= 1;
    if (ok) s.tokens -= 1;
    s.events.push({ t, kind: ok ? "ok" : "no" });
    if (s.events.length > 400) s.events.splice(0, s.events.length - 400);
  };
  // drive steady traffic
  const s = st.current;
  if (visible && traffic > 0) {
    while (s.nextReq <= now) {
      take(s.nextReq);
      s.nextReq += 1000 / traffic;
    }
  } else s.nextReq = now;
  s.tokens = Math.min(cap, s.tokens + ((now - s.last) / 1000) * rate);
  s.last = now;

  const burst = () => {
    const t = performance.now();
    for (let i = 0; i < 15; i++) take(t + i * 4);
  };
  const recent = s.events.filter((e) => now - e.t < 6000);
  const ok = recent.filter((e) => e.kind === "ok").length;
  return (
    <div className="pg-body" ref={ref}>
      <p className="pg-lede">
        A bucket holds up to {cap} tokens and refills {rate}/s. Every request takes one; an empty bucket means 429.
        {values["retry-after"] === "on" && " With retryAfter() the caller is told to wait " + Math.ceil((Math.max(0, 1 - s.tokens) / rate) * 1000) + "ms."}
      </p>
      <div className="pg-bucket">
        <div className="pg-tank" aria-label={"Tokens: " + s.tokens.toFixed(1)}>
          <i style={{ height: (s.tokens / cap) * 100 + "%" }} />
          <b className="mono">{s.tokens.toFixed(1)}</b>
        </div>
        <Strip events={s.events} now={now} legend={[["ok", "allowed"], ["no", "429 rejected"]]} />
      </div>
      <div className="pg-stats">
        <Stat k="allowed (6s)" v={ok} tone="ok" />
        <Stat k="rejected (6s)" v={recent.length - ok} tone={recent.length - ok ? "bad" : null} />
        <Stat k="sustained limit" v={rate + "/s"} />
      </div>
      <div className="pg-controls">
        <Slider label="Capacity" value={cap} set={setCap} min={1} max={40} />
        <Slider label="Refill" value={rate} set={setRate} min={1} max={30} unit="/s" />
        <Slider label="Traffic" value={traffic} set={setTraffic} min={0} max={40} unit=" req/s" />
        <button className="btn btn-ink" onClick={burst}>
          Burst ×15
        </button>
      </div>
      <p className="pg-tip">Capacity is how big a burst you forgive; refill is the speed you allow forever. Push traffic past refill and watch the red start.</p>
    </div>
  );
}

// ---------------------------------------------------------------- circuit breaker

function BreakerSim() {
  const [limit, setLimit] = useState(5);
  const [cool, setCool] = useState(3000);
  const [healthy, setHealthy] = useState(true);
  const [ref, visible] = useVisible();
  const now = useClock(visible, 60);
  const st = useRef({ state: "closed", fails: 0, openedAt: 0, nextReq: performance.now(), events: [], log: [] });
  const s = st.current;
  const note = (t, text) => {
    s.log.unshift({ t, text });
    s.log.length = Math.min(s.log.length, 6);
  };
  if (visible) {
    while (s.nextReq <= now) {
      const t = s.nextReq;
      s.nextReq += 200;
      if (s.state === "open") {
        if (t - s.openedAt >= cool) {
          s.state = "half-open";
          note(t, "cool-down over → half-open, one probe goes through");
        } else {
          s.events.push({ t, kind: "fast" });
          continue;
        }
      }
      const ok = healthy;
      s.events.push({ t, kind: ok ? "ok" : "no" });
      if (ok) {
        if (s.state === "half-open") note(t, "probe succeeded → closed");
        s.state = "closed";
        s.fails = 0;
      } else if (s.state === "half-open") {
        s.state = "open";
        s.openedAt = t;
        note(t, "probe failed → open again");
      } else if (++s.fails >= limit) {
        s.state = "open";
        s.openedAt = t;
        note(t, limit + " failures in a row → open, failing fast");
      }
    }
    if (s.events.length > 300) s.events.splice(0, s.events.length - 300);
  } else s.nextReq = now;

  const recent = s.events.filter((e) => now - e.t < 6000);
  const left = s.state === "open" ? Math.max(0, cool - (now - s.openedAt)) : 0;
  return (
    <div className="pg-body" ref={ref}>
      <p className="pg-lede">5 requests a second go to a downstream service. Break it and watch the breaker stop the bleeding, then probe its way back.</p>
      <div className="pg-breaker">
        <div className={"pg-state s-" + s.state} role="status">
          <b>{s.state}</b>
          <span className="mono">{s.state === "open" ? "retry in " + (left / 1000).toFixed(1) + "s" : s.state === "closed" ? s.fails + "/" + limit + " failures" : "probing…"}</span>
        </div>
        <button className={"pg-switch" + (healthy ? " on" : "")} onClick={() => setHealthy((h) => !h)} aria-pressed={!healthy}>
          <i />
          {healthy ? "Downstream healthy" : "Downstream failing"}
        </button>
      </div>
      <Strip events={s.events} now={now} legend={[["ok", "success"], ["fast", "rejected instantly"], ["no", "failed (slow)"]]} />
      <div className="pg-stats">
        <Stat k="calls that hit a dead service" v={recent.filter((e) => e.kind === "no").length} tone="bad" />
        <Stat k="saved by failing fast" v={recent.filter((e) => e.kind === "fast").length} tone="ok" />
      </div>
      <div className="pg-controls">
        <Slider label="Trip after" value={limit} set={setLimit} min={1} max={15} unit=" fails" />
        <Slider label="Cool-down" value={cool} set={setCool} min={500} max={10000} step={250} unit="ms" />
      </div>
      <ol className="pg-log mono">
        {s.log.map((l) => (
          <li key={l.t}>{l.text}</li>
        ))}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------- idempotency keys

function IdemSim() {
  const [on, setOn] = useState(true);
  const [key, setKey] = useState(() => crypto.randomUUID().slice(0, 8));
  const storeRef = useRef({});
  const [, bump] = useState(0);
  const store = storeRef.current;
  const [log, setLog] = useState([]);
  const [charged, setCharged] = useState(0);
  const pay = (laggy) => {
    const hit = on && storeRef.current[key];
    const id = "ch_" + Math.random().toString(36).slice(2, 8);
    if (hit) setLog((l) => [{ k: key, text: "replayed " + hit + " (no new charge)", kind: "ok" }, ...l].slice(0, 7));
    else {
      setCharged((c) => c + 499);
      if (on) storeRef.current = { ...storeRef.current, [key]: id };
      bump((n) => n + 1);
      setLog((l) => [{ k: key, text: "charged ₹499 → " + id + (laggy ? " (client timed out, retrying…)" : ""), kind: on ? "ok" : "no" }, ...l].slice(0, 7));
    }
  };
  return (
    <div className="pg-body">
      <p className="pg-lede">The network drops the reply, so the client retries the payment. Same key, same answer, one charge.</p>
      <div className="pg-breaker">
        <button className={"pg-switch" + (on ? " on" : "")} onClick={() => setOn((v) => !v)} aria-pressed={on}>
          <i />
          {on ? "Idempotency on" : "Idempotency off"}
        </button>
        <span className="mono pg-key">Idempotency-Key: {key}</span>
      </div>
      <div className="pg-controls">
        <button className="btn btn-ink" onClick={() => pay(false)}>
          Pay ₹499
        </button>
        <button
          className="btn btn-line"
          onClick={() => {
            pay(true);
            setTimeout(() => pay(false), 0);
          }}
        >
          Pay, then retry on timeout
        </button>
        <button className="btn btn-line" onClick={() => setKey(crypto.randomUUID().slice(0, 8))}>
          New checkout (new key)
        </button>
      </div>
      <div className="pg-stats">
        <Stat k="customer was charged" v={"₹" + charged} tone={charged > 499 * Object.keys(store).length ? "bad" : "ok"} />
        <Stat k="keys remembered" v={Object.keys(store).length} />
      </div>
      <ol className="pg-log mono">
        {log.map((l, i) => (
          <li key={i} className={"k-" + l.kind}>
            [{l.k}] {l.text}
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------- JWT signing

const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uText = (s) => b64u(new TextEncoder().encode(s));
async function hmac(secret, data) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data)));
}

function JwtSim() {
  const [secret, setSecret] = useState("change-me-to-32-random-bytes");
  const [payload, setPayload] = useState('{"sub":"user_42","role":"member"}');
  const [ttl, setTtl] = useState(900);
  const [token, setToken] = useState("");
  const [verdict, setVerdict] = useState(null);
  const sign = async () => {
    let p;
    try {
      p = JSON.parse(payload);
    } catch {
      return setVerdict({ ok: false, why: "payload is not valid JSON" });
    }
    const body = { ...p, exp: Math.floor(Date.now() / 1000) + ttl };
    const head = b64uText(JSON.stringify({ alg: "HS256", typ: "JWT" })) + "." + b64uText(JSON.stringify(body));
    setToken(head + "." + (await hmac(secret, head)));
    setVerdict(null);
  };
  const verify = async () => {
    const [h, b, sig] = token.split(".");
    if (!sig) return setVerdict({ ok: false, why: "not a JWT" });
    let head, body;
    try {
      head = JSON.parse(atob(h.replace(/-/g, "+").replace(/_/g, "/")));
      body = JSON.parse(atob(b.replace(/-/g, "+").replace(/_/g, "/")));
    } catch {
      return setVerdict({ ok: false, why: "header or payload is not valid base64 JSON" });
    }
    if (head.alg !== "HS256") return setVerdict({ ok: false, why: 'alg is "' + head.alg + '": rejected (strict algorithm check)' });
    if ((await hmac(secret, h + "." + b)) !== sig) return setVerdict({ ok: false, why: "signature does not match: someone changed the token" });
    if (body.exp * 1000 < Date.now()) return setVerdict({ ok: false, why: "expired" });
    setVerdict({ ok: true, why: "valid · " + body.sub + " as " + body.role + " · expires in " + Math.round(body.exp - Date.now() / 1000) + "s" });
  };
  const tamper = () => {
    const [h, b, sig] = token.split(".");
    if (!sig) return;
    const body = JSON.parse(atob(b.replace(/-/g, "+").replace(/_/g, "/")));
    setToken(h + "." + b64uText(JSON.stringify({ ...body, role: "admin" })) + "." + sig);
    setVerdict(null);
  };
  const algNone = () => {
    const [, b] = token.split(".");
    if (!b) return;
    setToken(b64uText(JSON.stringify({ alg: "none", typ: "JWT" })) + "." + b + ".x");
    setVerdict(null);
  };
  const [h, b, sig] = token.split(".");
  return (
    <div className="pg-body">
      <p className="pg-lede">Sign a token with a real HMAC in your browser, then try to cheat it.</p>
      <div className="pg-jwt">
        <label className="field">
          <span>Payload</span>
          <input className="mono" value={payload} onChange={(e) => setPayload(e.target.value)} />
        </label>
        <label className="field">
          <span>Secret</span>
          <input className="mono" value={secret} onChange={(e) => setSecret(e.target.value)} />
        </label>
      </div>
      <div className="pg-controls">
        <Slider label="Lifetime" value={ttl} set={setTtl} min={-60} max={3600} step={30} unit="s" />
        <button className="btn btn-ink" onClick={sign}>
          Sign
        </button>
        <button className="btn btn-line" onClick={verify} disabled={!token}>
          Verify
        </button>
        <button className="btn btn-line" onClick={tamper} disabled={!token}>
          Make me admin 😈
        </button>
        <button className="btn btn-line" onClick={algNone} disabled={!token}>
          Try alg: none
        </button>
      </div>
      {token && (
        <p className="pg-token mono">
          <span className="j-h">{h}</span>.<span className="j-b">{b}</span>.<span className="j-s">{sig}</span>
        </p>
      )}
      {verdict && <p className={"pg-verdict " + (verdict.ok ? "ok" : "bad")}>{(verdict.ok ? "✓ " : "✗ ") + verdict.why}</p>}
    </div>
  );
}

const SIMS = {
  "retry-backoff": RetrySim,
  "token-bucket": BucketSim,
  "circuit-breaker": BreakerSim,
  "idempotency-key": IdemSim,
  "jwt-signing": JwtSim,
};
