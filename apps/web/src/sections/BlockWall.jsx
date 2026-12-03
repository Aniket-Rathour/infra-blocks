import { goBrowse } from "../lib/route.js";

// A pyramid of isometric glass blocks on black, in the same pale tints as the
// ones on the hero table. Glass here means: a lit top, and two faces that let
// a little of the dark through.

const TINT = {
  blue: "#b9cdff",
  lilac: "#d3c4ff",
  apricot: "#ffd9a3",
  mint: "#b4ebe1",
  rose: "#ffc2d4",
};

// column heights 1, 2, 3, 2, 1
const CUBES = [
  { x: -208, y: 0, label: "AUTH", t: "blue" },
  { x: -104, y: 0, label: "SECURITY", t: "lilac" },
  { x: 0, y: 0, label: "RATE LIMIT", t: "apricot" },
  { x: 104, y: 0, label: "LOGS", t: "mint" },
  { x: 208, y: 0, label: "RETRY", t: "rose" },
  { x: -104, y: -58, label: "CSRF", t: "mint" },
  { x: 0, y: -58, label: "CORS", t: "rose" },
  { x: 104, y: -58, label: "CLIENT IP", t: "blue" },
  { x: 0, y: -116, label: "SHIP", t: "lilac" },
];

function Defs() {
  return (
    <defs>
      {Object.entries(TINT).map(([k, c]) => (
        <g key={k}>
          <linearGradient id={"top-" + k} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="1" stopColor={c} stopOpacity="0.8" />
          </linearGradient>
          <linearGradient id={"left-" + k} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={c} stopOpacity="0.5" />
            <stop offset="1" stopColor={c} stopOpacity="0.16" />
          </linearGradient>
          <linearGradient id={"right-" + k} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={c} stopOpacity="0.3" />
            <stop offset="1" stopColor={c} stopOpacity="0.07" />
          </linearGradient>
        </g>
      ))}
    </defs>
  );
}

function Cube({ c, i }) {
  const { x, y } = c;
  return (
    <g className="cube" style={{ "--i": i }} onClick={() => goBrowse()} role="link" aria-label={c.label + " block"}>
      <g transform={"translate(" + x + " " + y + ")"}>
        <polygon points="-50,-29 0,0 0,58 -50,29" fill={"url(#left-" + c.t + ")"} stroke="rgba(255,255,255,0.35)" strokeWidth="0.6" />
        <polygon points="0,0 50,-29 50,29 0,58" fill={"url(#right-" + c.t + ")"} stroke="rgba(255,255,255,0.25)" strokeWidth="0.6" />
        <polygon points="0,-58 50,-29 0,0 -50,-29" fill={"url(#top-" + c.t + ")"} stroke="rgba(255,255,255,0.9)" strokeWidth="0.7" />
        <path d="M0,0 L0,58" stroke="rgba(255,255,255,0.4)" strokeWidth="0.6" />
        <text
          transform="translate(-45 4) skewY(30)"
          fill="#ffffff"
          fontFamily="JetBrains Mono, monospace"
          fontSize={c.label.length > 8 ? 7.4 : 9}
          fontWeight="500"
          letterSpacing="0.6"
          opacity="0.95"
        >
          {c.label}
        </text>
      </g>
    </g>
  );
}

export default function BlockWall() {
  return (
    <svg
      className="wall"
      viewBox="-270 -182 540 248"
      role="img"
      aria-label="A stack of glass blocks: auth, security, rate limit, logs, retry, CSRF, CORS, client IP, and ship on top"
    >
      <Defs />
      <ellipse cx="0" cy="62" rx="250" ry="12" fill="rgba(255,255,255,0.08)" />
      {CUBES.map((c, i) => (
        <Cube key={c.label} c={c} i={i} />
      ))}
    </svg>
  );
}
