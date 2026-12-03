import * as THREE from "three";

// Surfaces for the hero blocks, drawn once in code instead of loaded as
// photos, in the spirit of black-and-white posters: crumpled paper, an old
// newspaper, an ink star chart, chalk on black, a dithered print, flagstone
// and rippled glass. Each gives a colour map and a normal map, so light rakes
// across the folds, the paper tooth and the grooves.

const cache = new Map();

function rng(seed) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// smooth value noise, tiled at `period` cells
function valueNoise(size, cells, seed) {
  const r = rng(seed);
  const g = new Float32Array(cells * cells).map(() => r());
  const at = (x, y) => g[((y % cells) + cells) % cells * cells + (((x % cells) + cells) % cells)];
  const out = new Float32Array(size * size);
  const step = cells / size;
  for (let y = 0; y < size; y++) {
    const fy = y * step;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < size; x++) {
      const fx = x * step;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
      const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
      out[y * size + x] = a + (b - a) * sy;
    }
  }
  return out;
}

function fbm(size, base, octaves, seed) {
  const out = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = valueNoise(size, base << o, seed + o * 97);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

// height field -> tangent-space normal map
function normalsFrom(h, size, strength) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(size, size);
  const H = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (H(x - 1, y) - H(x + 1, y)) * strength;
      const dy = (H(x, y - 1) - H(x, y + 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = ((dx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// height field -> colour map: a base tone, darkened in the creases
function colourFrom(h, size, tone, depth, tint) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const k = 1 - depth * (1 - h[i]);
    const tt = tint ? tint[i] : [0, 0, 0];
    img.data[i * 4] = Math.min(255, tone[0] * k + tt[0]);
    img.data[i * 4 + 1] = Math.min(255, tone[1] * k + tt[1]);
    img.data[i * 4 + 2] = Math.min(255, tone[2] * k + tt[2]);
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const norm = (h) => {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of h) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const d = hi - lo || 1;
  for (let i = 0; i < h.length; i++) h[i] = (h[i] - lo) / d;
  return h;
};

// Crumpled paper: many straight creases, each one a sharp ridge or valley that
// fades out, laid over soft folds.
function crumpled(size, seed, creases = 46) {
  const r = rng(seed);
  const h = fbm(size, 3, 3, seed).map((v) => v * 0.9);
  for (let k = 0; k < creases; k++) {
    const a = r() * Math.PI;
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    const px = r() * size;
    const py = r() * size;
    const sign = r() < 0.5 ? -1 : 1;
    const amp = (0.25 + r() * 0.55) * sign;
    const width = size * (0.04 + r() * 0.1);
    const reach = size * (0.25 + r() * 0.5);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - px;
        const dy = y - py;
        const d = Math.abs(dx * nx + dy * ny);
        if (d > width) continue;
        const along = Math.abs(-dx * ny + dy * nx);
        const fade = Math.max(0, 1 - along / reach);
        h[y * size + x] += amp * (1 - d / width) * fade * 0.5;
      }
    }
  }
  const fine = fbm(size, 32, 2, seed + 5);
  for (let i = 0; i < h.length; i++) h[i] += fine[i] * 0.06;
  return norm(h);
}

// Cold-press watercolour paper: fine, even tooth.
function coldPress(size, seed) {
  const a = fbm(size, 48, 3, seed);
  const b = fbm(size, 6, 2, seed + 3);
  return norm(a.map((v, i) => v * 0.85 + b[i] * 0.15));
}

// Voronoi cells: distance to nearest and second-nearest seed, and the seed id.
function voronoi(size, count, seed, jitter = 1) {
  const r = rng(seed);
  const pts = [];
  const g = Math.ceil(Math.sqrt(count));
  for (let j = 0; j < g; j++)
    for (let i = 0; i < g; i++) pts.push([((i + 0.5 + (r() - 0.5) * jitter) / g) * size, ((j + 0.5 + (r() - 0.5) * jitter) / g) * size]);
  const n = pts.length;
  const f1 = new Float32Array(size * size);
  const f2 = new Float32Array(size * size);
  const id = new Uint16Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let a = Infinity;
      let b = Infinity;
      let ai = 0;
      for (let k = 0; k < n; k++) {
        // wrap so the pattern tiles
        let dx = Math.abs(x - pts[k][0]);
        let dy = Math.abs(y - pts[k][1]);
        if (dx > size / 2) dx = size - dx;
        if (dy > size / 2) dy = size - dy;
        const d = dx * dx + dy * dy;
        if (d < a) {
          b = a;
          a = d;
          ai = k;
        } else if (d < b) b = d;
      }
      const i = y * size + x;
      f1[i] = Math.sqrt(a);
      f2[i] = Math.sqrt(b);
      id[i] = ai;
    }
  }
  return { f1, f2, id, n };
}

// Flagstone: irregular stones with deep grout, each stone its own tone and
// a pitted, chipped face.
function flagstone(size, seed) {
  const v = voronoi(size, 30, seed, 1.5);
  const pits = fbm(size, 24, 3, seed + 1);
  const r = rng(seed + 2);
  const lift = Array.from({ length: v.n }, () => 0.75 + r() * 0.25);
  const h = new Float32Array(size * size);
  const tint = new Array(size * size);
  const tones = Array.from({ length: v.n }, () => {
    const w = r() * 2 - 1;
    const warm = r() * 2 - 1;
    return [w * 26 + warm * 6, w * 26 + warm * 2, w * 26 - warm * 5];
  });
  for (let i = 0; i < h.length; i++) {
    const edge = v.f2[i] - v.f1[i];
    const g = Math.min(1, Math.max(0, (edge - 2) / 9));
    h[i] = g * lift[v.id[i]] * (0.8 + pits[i] * 0.2);
    tint[i] = tones[v.id[i]];
  }
  return { h, tint };
}

// Rippled glass, like a cast glass brick or a block of ice: soft swells
// with a few sharper ripples running through them.
function ripples(size, seed, sharp) {
  const a = fbm(size, 4, 4, seed);
  const b = fbm(size, 9, 2, seed + 7);
  return norm(a.map((v, i) => v + Math.abs(b[i] - 0.5) * sharp));
}

// ---- the poster surfaces: newsprint, an engraved star chart, chalk and dither ----

function canvas2d(size) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")];
}

function tex(c, colour = true) {
  const t = new THREE.CanvasTexture(c);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// lay fibre grain over whatever is already drawn
function grain(ctx, size, seed, amount, dark) {
  const n = fbm(size, 64, 2, seed);
  const img = ctx.getImageData(0, 0, size, size);
  const r = rng(seed + 9);
  for (let i = 0; i < size * size; i++) {
    const g = (n[i] - 0.5) * amount + (r() - 0.5) * amount * 0.8;
    const k = dark ? 1 + g * 1.6 : 1 + g;
    img.data[i * 4] = Math.min(255, img.data[i * 4] * k);
    img.data[i * 4 + 1] = Math.min(255, img.data[i * 4 + 1] * k);
    img.data[i * 4 + 2] = Math.min(255, img.data[i * 4 + 2] * k);
  }
  ctx.putImageData(img, 0, 0);
}

// An old broadsheet: a masthead, rules, columns of grey type and a halftone picture.
function newsprint(size) {
  const [c, ctx] = canvas2d(size);
  const r = rng(77);
  ctx.fillStyle = "#ebe6da";
  ctx.fillRect(0, 0, size, size);
  const ink = (a) => "rgba(28,26,24," + a + ")";
  const m = size * 0.06;
  ctx.fillStyle = ink(0.92);
  ctx.font = "italic 400 " + Math.round(size * 0.085) + "px 'Instrument Serif', Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("The Infra Times.", size / 2, m * 0.9);
  ctx.fillRect(m, m * 2.7, size - m * 2, 2);
  ctx.fillRect(m, m * 2.95, size - m * 2, 0.8);
  ctx.font = "500 " + Math.round(size * 0.018) + "px 'JetBrains Mono', monospace";
  ctx.fillStyle = ink(0.7);
  ctx.fillText("VOL. 01 · NO. 13 · EVERY BLOCK THAT IS FIT TO SHIP", size / 2, m * 3.15);
  const top = m * 3.9;
  const cols = 4;
  const gut = size * 0.022;
  const cw = (size - m * 2 - gut * (cols - 1)) / cols;
  for (let k = 0; k < cols; k++) {
    const x0 = m + k * (cw + gut);
    let y = top;
    if (k > 0) {
      ctx.fillStyle = ink(0.35);
      ctx.fillRect(x0 - gut / 2, top, 0.8, size - top - m);
    }
    while (y < size - m) {
      if (r() < 0.12) {
        // a headline: two heavy lines
        ctx.fillStyle = ink(0.85);
        ctx.fillRect(x0 + cw * 0.08, y + 4, cw * 0.84, size * 0.012);
        ctx.fillRect(x0 + cw * 0.2, y + 4 + size * 0.017, cw * 0.6, size * 0.01);
        y += size * 0.045;
      } else if (k === 1 && y > top + size * 0.25 && y < top + size * 0.3) {
        // a halftone photo
        const ph = size * 0.2;
        const n = fbm(64, 3, 3, 5);
        for (let yy = 0; yy < ph; yy += 4)
          for (let xx = 0; xx < cw; xx += 4) {
            const v = n[Math.floor((yy / ph) * 63) * 64 + Math.floor((xx / cw) * 63)];
            ctx.fillStyle = ink(0.9);
            ctx.beginPath();
            ctx.arc(x0 + xx + 2, y + yy + 2, 1.9 * (1 - v), 0, Math.PI * 2);
            ctx.fill();
          }
        y += ph + 8;
      } else {
        // a paragraph of grey type, ragged on the last line
        const lines = 4 + Math.floor(r() * 9);
        for (let l = 0; l < lines && y < size - m; l++) {
          const w = l === lines - 1 ? cw * (0.3 + r() * 0.5) : cw;
          ctx.fillStyle = ink(0.32 + r() * 0.12);
          let x = x0;
          while (x < x0 + w) {
            const word = 4 + r() * 18;
            ctx.fillRect(x, y, Math.min(word, x0 + w - x), size * 0.0065);
            x += word + 2.2;
          }
          y += size * 0.0125;
        }
        y += size * 0.012;
      }
    }
  }
  grain(ctx, size, 3, 0.1);
  return c;
}

// Ink engraving on cold-press paper: a sun with rays, orbits, constellations.
function engraving(px) {
  const [c, ctx] = canvas2d(px);
  // drawn on a small grid and scaled up, so the ink lines survive at block size
  ctx.scale(px / 256, px / 256);
  const size = 256;
  const r = rng(91);
  ctx.fillStyle = "#efebe2";
  ctx.fillRect(0, 0, size, size);
  const cx = size * 0.32;
  const cy = size * 0.42;
  ctx.strokeStyle = "rgba(20,19,18,0.75)";
  for (let k = 0; k < 150; k++) {
    const a = r() * Math.PI * 2;
    const r0 = size * (0.07 + r() * 0.02);
    const r1 = r0 + size * (0.1 + r() * 0.35);
    ctx.lineWidth = 0.5 + r() * 0.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.fillStyle = "#efebe2";
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 0.7;
  for (let k = 0; k < 5; k++) {
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.075 - k * 3.6, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.lineWidth = 1.1;
  [0.42, 0.62, 0.86].forEach((rr) => {
    ctx.beginPath();
    ctx.arc(cx, cy, size * rr, -1.2, 1.5);
    ctx.stroke();
  });
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0, cy);
  ctx.lineTo(size, cy);
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, size);
  ctx.stroke();
  // stars and the lines that join them
  const stars = Array.from({ length: 40 }, () => [size * (0.45 + r() * 0.52), size * (0.05 + r() * 0.9)]);
  ctx.lineWidth = 0.6;
  for (let k = 0; k < stars.length - 1; k++)
    if (r() < 0.55) {
      ctx.beginPath();
      ctx.moveTo(...stars[k]);
      ctx.lineTo(...stars[k + 1]);
      ctx.stroke();
    }
  ctx.fillStyle = "rgba(20,19,18,0.85)";
  stars.forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, 1 + r() * 2.4, 0, Math.PI * 2);
    ctx.fill();
  });
  // a dark band of stippled sky along the bottom
  for (let k = 0; k < 2600; k++) {
    const x = r() * size;
    const band = size * (0.78 + Math.sin((x / size) * 3) * 0.08);
    const y = band + (r() - 0.5) * size * 0.16 * r();
    ctx.fillRect(x, y, 1.1, 1.1);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  grain(ctx, px, 8, 0.12);
  return c;
}

// White chalk dragged across black paper.
function chalk(size) {
  const [c, ctx] = canvas2d(size);
  const r = rng(53);
  ctx.fillStyle = "#121212";
  ctx.fillRect(0, 0, size, size);
  for (let k = 0; k < 900; k++) {
    const x = r() * size;
    const y = r() * size;
    const a = -0.9 + (r() - 0.5) * 0.5;
    const len = 6 + r() * 40;
    ctx.strokeStyle = "rgba(236,232,224," + (0.04 + r() * 0.16) + ")";
    ctx.lineWidth = 0.6 + r() * 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  // broken speckle, where chalk skips over the tooth of the paper
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < size * size; i++)
    if (r() < 0.035) {
      const v = 150 + r() * 90;
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    }
  ctx.putImageData(img, 0, 0);
  return c;
}

// Ordered dither: a soft glow broken into hard white pixels on black.
function dither(size) {
  const [c, ctx] = canvas2d(size);
  const img = ctx.createImageData(size, size);
  const n = fbm(size, 3, 4, 12);
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const cx = Math.floor(x / 2);
      const cy = Math.floor(y / 2);
      const v = Math.pow(n[i], 1.8) * 1.25;
      const on = v * 16 > B[(cy % 4) * 4 + (cx % 4)] + 0.5;
      const k = on ? 232 : 14;
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = k;
      img.data[i * 4 + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return c;
}

// grain-only normal map, so even flat prints catch light like paper
function paperNormal(seed, strength = 3) {
  return normalsFrom(coldPress(256, seed), 256, strength);
}

const build = {
  crumpled: () => {
    const h = crumpled(512, 31);
    return { map: colourFrom(h, 512, [250, 250, 248], 0.2), normal: normalsFrom(h, 512, 10), rough: 0.86 };
  },
  stone: () => {
    const { h, tint } = flagstone(512, 17);
    return { map: colourFrom(h, 512, [224, 219, 211], 0.42, tint), normal: normalsFrom(h, 512, 6), rough: 0.92 };
  },
  ice: () => ({ normal: normalsFrom(ripples(512, 23, 1.6), 512, 14) }),
  news: () => ({ map: tex(newsprint(1024)), normal: normalsFrom(crumpled(256, 61, 14), 256, 4), rough: 0.88 }),
  chart: () => ({ map: tex(engraving(1024)), normal: paperNormal(4, 3.4), rough: 0.9 }),
  chalk: () => ({ map: tex(chalk(512)), normal: paperNormal(6, 4), rough: 0.95, dark: true }),
  dither: () => ({ map: tex(dither(512)), normal: paperNormal(7, 2), rough: 0.7, dark: true }),
  glass: () => ({ normal: normalsFrom(ripples(256, 41, 0.4), 256, 5) }),
};

export function surface(kind) {
  if (!build[kind]) return null;
  if (!cache.has(kind)) cache.set(kind, build[kind]());
  return cache.get(kind);
}
