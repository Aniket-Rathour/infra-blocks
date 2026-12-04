// Printed surfaces for the hero blocks, drawn once in code (no photos, nothing
// to license): flagstone, rippled glass, newsprint, an ink star chart and
// crumpled paper. Each is a transparent overlay, so the block's own colour
// shows through and the same image works on light and dark pages.

const cache = new Map();

function rng(seed) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function canvas(size) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")];
}

// `lo` is the shade used for marks that must show on a light base, `hi` for a dark one
function stone(S, ink) {
  const [c, ctx] = canvas(S);
  const r = rng(11);
  for (let i = 0; i < 2600; i++) {
    const a = 0.04 + r() * 0.16;
    ctx.fillStyle = "rgba(" + ink + "," + a + ")";
    const s = 0.6 + r() * 1.8;
    ctx.fillRect(r() * S, r() * S, s, s);
  }
  ctx.filter = "blur(0.7px)";
  for (let k = 0; k < 7; k++) {
    ctx.strokeStyle = "rgba(" + ink + "," + (0.06 + r() * 0.1) + ")";
    ctx.lineWidth = 0.6 + r() * 2.2;
    ctx.beginPath();
    let x = r() * S;
    let y = r() * S;
    ctx.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      const nx = x + (r() - 0.4) * S * 0.6;
      const ny = y + (r() - 0.5) * S * 0.5;
      ctx.bezierCurveTo(x + (r() - 0.5) * 80, y + (r() - 0.5) * 80, nx + (r() - 0.5) * 60, ny + (r() - 0.5) * 60, nx, ny);
      x = nx;
      y = ny;
    }
    ctx.stroke();
  }
  return c;
}

function glass(S, ink) {
  const [c, ctx] = canvas(S);
  // soft diagonal bands of light
  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0, "rgba(255,255,255,0.5)");
  g.addColorStop(0.28, "rgba(255,255,255,0)");
  g.addColorStop(0.5, "rgba(255,255,255,0.28)");
  g.addColorStop(0.62, "rgba(255,255,255,0)");
  g.addColorStop(1, "rgba(255,255,255,0.4)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  // fine ripple lines, like reeded glass
  for (let x = 0; x < S; x += 7) {
    const h = ctx.createLinearGradient(x, 0, x + 7, 0);
    h.addColorStop(0, "rgba(" + ink + ",0.07)");
    h.addColorStop(0.5, "rgba(255,255,255,0.1)");
    h.addColorStop(1, "rgba(" + ink + ",0)");
    ctx.fillStyle = h;
    ctx.fillRect(x, 0, 7, S);
  }
  return c;
}

// an old newspaper: columns of tiny type, a headline, a halftone picture
function newsprint(S, ink) {
  const [c, ctx] = canvas(S);
  const r = rng(23);
  const col = (x, w, y0, y1) => {
    for (let y = y0; y < y1; y += 4) {
      let x0 = x;
      while (x0 < x + w - 2) {
        const len = 5 + r() * 18;
        ctx.fillStyle = "rgba(" + ink + "," + (0.1 + r() * 0.1) + ")";
        ctx.fillRect(x0, y, Math.min(len, x + w - x0), 1.6);
        x0 += len + 2.5;
      }
    }
  };
  ctx.fillStyle = "rgba(" + ink + ",0.2)";
  ctx.fillRect(10, 12, S - 20, 13); // headline
  ctx.fillRect(10, 29, S * 0.55, 4);
  col(10, S * 0.3, 44, S - 8);
  col(10 + S * 0.33, S * 0.3, 44, S - 8);
  // halftone picture
  const px = 10 + S * 0.66;
  for (let y = 0; y < 62; y += 4) {
    for (let x = 0; x < S * 0.27; x += 4) {
      const v = (Math.sin(x * 0.11) + Math.cos(y * 0.14) + 2) / 4;
      ctx.fillStyle = "rgba(" + ink + ",0.28)";
      ctx.beginPath();
      ctx.arc(px + x, 46 + y, v * 1.9, 0, 6.3);
      ctx.fill();
    }
  }
  col(px, S * 0.27, 118, S - 8);
  return c;
}

// an ink star chart: rings, a crosshair, small stars joined by thin lines
function chart(S, ink) {
  const [c, ctx] = canvas(S);
  const r = rng(31);
  ctx.strokeStyle = "rgba(" + ink + ",0.2)";
  ctx.lineWidth = 0.9;
  for (let k = 1; k <= 5; k++) {
    ctx.beginPath();
    ctx.arc(S * 0.62, S * 0.4, k * S * 0.15, 0, 6.3);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(S * 0.62, 0);
  ctx.lineTo(S * 0.62, S);
  ctx.moveTo(0, S * 0.4);
  ctx.lineTo(S, S * 0.4);
  ctx.stroke();
  const pts = Array.from({ length: 14 }, () => [r() * S, r() * S]);
  ctx.strokeStyle = "rgba(" + ink + ",0.22)";
  ctx.beginPath();
  pts.slice(0, 8).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  pts.forEach(([x, y], i) => {
    ctx.fillStyle = "rgba(" + ink + "," + (0.35 + r() * 0.35) + ")";
    ctx.beginPath();
    ctx.arc(x, y, 0.9 + (i % 3) * 0.9, 0, 6.3);
    ctx.fill();
  });
  return c;
}

// crumpled paper: sharp straight creases, each lit on one side and shaded on the other
function crumpled(S, ink) {
  const [c, ctx] = canvas(S);
  const r = rng(47);
  for (let k = 0; k < 44; k++) {
    const a = r() * Math.PI;
    const px = r() * S;
    const py = r() * S;
    const len = S * (0.2 + r() * 0.55);
    const dx = Math.cos(a) * len;
    const dy = Math.sin(a) * len;
    ctx.lineWidth = 1 + r() * 1.4;
    ctx.strokeStyle = "rgba(" + ink + "," + (0.1 + r() * 0.16) + ")";
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + dx, py + dy);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255," + (0.35 + r() * 0.3) + ")";
    ctx.beginPath();
    ctx.moveTo(px + 1.6, py + 1.6);
    ctx.lineTo(px + dx + 1.6, py + dy + 1.6);
    ctx.stroke();
  }
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = "rgba(" + ink + "," + r() * 0.08 + ")";
    ctx.fillRect(r() * S, r() * S, 1.2, 1.2);
  }
  return c;
}

const MAKERS = { stone, glass, news: newsprint, chart, crumpled };

// A data URL for a surface. `inkOn` is "light" for marks that show on a pale base
// and "dark" for marks that show on a dark base.
export function surfaceURL(kind, inkOn = "light", size = 240) {
  const key = kind + inkOn + size;
  if (cache.has(key)) return cache.get(key);
  const ink = inkOn === "light" ? "40,42,48" : "225,226,230";
  const url = MAKERS[kind](size, ink).toDataURL("image/png");
  cache.set(key, url);
  return url;
}
