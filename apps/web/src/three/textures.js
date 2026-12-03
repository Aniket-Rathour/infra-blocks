import * as THREE from "three";

// Surfaces for the hero blocks, drawn once in code instead of loaded as
// photos: crumpled paper, cold-press paper, a white subway-brick wall, a
// flagstone wall, white low-poly facets and rippled glass. Each one gives a
// colour map and a normal map, so light rakes across the folds and grooves.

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

// White subway bricks with bevelled edges, every other row offset by half.
function bricks(size) {
  const rows = 6;
  const cols = 3;
  const bh = size / rows;
  const bw = size / cols;
  const grout = size * 0.012;
  const bevel = size * 0.03;
  const grain = fbm(size, 40, 2, 9);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / bh);
    const yy = y - row * bh;
    for (let x = 0; x < size; x++) {
      const xs = (x + (row % 2 ? bw / 2 : 0)) % size;
      const xx = xs % bw;
      const e = Math.min(xx, bw - xx, yy, bh - yy) - grout;
      const v = e <= 0 ? 0 : Math.min(1, e / bevel);
      h[y * size + x] = Math.sqrt(v) * 0.94 + grain[y * size + x] * 0.06;
    }
  }
  return h;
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

// White low-poly: every cell is a flat facet tipped a different way.
function facets(size, seed) {
  const v = voronoi(size, 22, seed, 1.7);
  const r = rng(seed + 4);
  const planes = Array.from({ length: v.n }, () => [(r() - 0.5) * 0.9, (r() - 0.5) * 0.9]);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const nimg = ctx.createImageData(size, size);
  const cc = document.createElement("canvas");
  cc.width = cc.height = size;
  const cctx = cc.getContext("2d");
  const cimg = cctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const [dx, dy] = planes[v.id[i]];
    const l = Math.hypot(dx, dy, 1);
    nimg.data[i * 4] = ((dx / l) * 0.5 + 0.5) * 255;
    nimg.data[i * 4 + 1] = ((dy / l) * 0.5 + 0.5) * 255;
    nimg.data[i * 4 + 2] = ((1 / l) * 0.5 + 0.5) * 255;
    nimg.data[i * 4 + 3] = 255;
    // a hair-thin seam where two facets meet
    const seam = v.f2[i] - v.f1[i] < 1.2 ? 0.93 : 1;
    const shade = (0.95 + (dx - dy) * 0.05) * seam;
    cimg.data[i * 4] = 250 * shade;
    cimg.data[i * 4 + 1] = 250 * shade;
    cimg.data[i * 4 + 2] = 251 * shade;
    cimg.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(nimg, 0, 0);
  cctx.putImageData(cimg, 0, 0);
  const normal = new THREE.CanvasTexture(c);
  const map = new THREE.CanvasTexture(cc);
  map.colorSpace = THREE.SRGBColorSpace;
  [normal, map].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  });
  return { map, normal };
}

// Rippled glass, like a cast glass brick or a block of ice: soft swells
// with a few sharper ripples running through them.
function ripples(size, seed, sharp) {
  const a = fbm(size, 4, 4, seed);
  const b = fbm(size, 9, 2, seed + 7);
  return norm(a.map((v, i) => v + Math.abs(b[i] - 0.5) * sharp));
}

const build = {
  crumpled: () => {
    const h = crumpled(512, 31);
    return { map: colourFrom(h, 512, [250, 250, 248], 0.2), normal: normalsFrom(h, 512, 10), rough: 0.86 };
  },
  paper: () => {
    const h = coldPress(512, 5);
    return { map: colourFrom(h, 512, [251, 250, 246], 0.07), normal: normalsFrom(h, 512, 3.2), rough: 0.9 };
  },
  brick: () => {
    const h = bricks(512);
    return { map: colourFrom(h, 512, [246, 246, 244], 0.16), normal: normalsFrom(h, 512, 9), rough: 0.35 };
  },
  stone: () => {
    const { h, tint } = flagstone(512, 17);
    return { map: colourFrom(h, 512, [224, 219, 211], 0.42, tint), normal: normalsFrom(h, 512, 6), rough: 0.92 };
  },
  facets: () => ({ ...facets(512, 12), rough: 0.5 }),
  ice: () => ({ normal: normalsFrom(ripples(512, 23, 1.6), 512, 14) }),
  glass: () => ({ normal: normalsFrom(ripples(256, 41, 0.4), 256, 5) }),
};

export function surface(kind) {
  if (!build[kind]) return null;
  if (!cache.has(kind)) cache.set(kind, build[kind]());
  return cache.get(kind);
}
