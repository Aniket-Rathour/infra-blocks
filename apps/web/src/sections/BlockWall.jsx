import { goBrowse } from "../lib/route.js";

// A pyramid of isometric blocks, in the same finishes as the ones on the hero
// table. It lands at the very end so the page finishes where it started.

const FINISH = {
  porcelain: { top: "#ffffff", left: "#e7e9ec", right: "#c9ccd2", ink: "#111214" },
  black: { top: "#3d3e43", left: "#1a1b1e", right: "#08080a", ink: "#f4f4f1" },
  chrome: { top: "#f6f8fb", left: "#c5cad2", right: "#8d939c", ink: "#111214" },
  graphite: { top: "#6d7178", left: "#45484e", right: "#2a2c30", ink: "#f4f4f1" },
};

// column offsets and heights: 1, 2, 3, 2, 1
const CUBES = [
  { x: -208, y: 0, label: "AUTH", f: "porcelain" },
  { x: -104, y: 0, label: "SECURITY", f: "black" },
  { x: 0, y: 0, label: "RATE LIMIT", f: "chrome" },
  { x: 104, y: 0, label: "LOGS", f: "graphite" },
  { x: 208, y: 0, label: "RETRY", f: "porcelain" },
  { x: -104, y: -58, label: "CSRF", f: "chrome" },
  { x: 0, y: -58, label: "CORS", f: "porcelain" },
  { x: 104, y: -58, label: "CLIENT IP", f: "black" },
  { x: 0, y: -116, label: "SHIP", f: "black" },
];

function Cube({ c, i }) {
  const f = FINISH[c.f];
  const { x, y } = c;
  return (
    <g className="cube" style={{ "--i": i }} onClick={() => goBrowse()} role="link" aria-label={c.label + " block"}>
      <g transform={"translate(" + x + " " + y + ")"}>
        <polygon points="0,-58 50,-29 0,0 -50,-29" fill={f.top} stroke="rgba(255,255,255,0.55)" strokeWidth="0.6" />
        <polygon points="-50,-29 0,0 0,58 -50,29" fill={f.left} />
        <polygon points="0,0 50,-29 50,29 0,58" fill={f.right} />
        <path d="M-50,-29 L0,0 L50,-29" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.8" />
        <text
          transform="translate(-45 4) skewY(30)"
          fill={f.ink}
          fontFamily="JetBrains Mono, monospace"
          fontSize={c.label.length > 8 ? 7.4 : 9}
          fontWeight="600"
          letterSpacing="0.6"
          opacity="0.92"
        >
          {c.label}
        </text>
      </g>
    </g>
  );
}

export default function BlockWall({ landed }) {
  return (
    <svg
      className={"wall" + (landed ? " land" : "")}
      viewBox="-270 -182 540 248"
      role="img"
      aria-label="A stack of blocks: auth, security, rate limit, logs, retry, CSRF, CORS, client IP, and ship on top"
    >
      <ellipse cx="0" cy="62" rx="250" ry="12" fill="rgba(0,0,0,0.38)" />
      {CUBES.map((c, i) => (
        <Cube key={c.label} c={c} i={i} />
      ))}
    </svg>
  );
}
