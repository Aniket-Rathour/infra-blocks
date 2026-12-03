// Point-cloud targets for the footer. Every shape fills the same number of
// points, so the field can morph from any shape to the next by blending each
// point between two positions.
//
// 0 dotted tiles, 1 galaxy, 2 orbits, 3 black hole, 4 sphere with light streaks.

const TAU = Math.PI * 2;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRng(seed) {
  const r = mulberry32(seed);
  const g = () => {
    let u = 0;
    while (u === 0) u = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * r());
  };
  return { r, g };
}

// Rotate about X, then Y, then Z. Writes into out[o..o+2].
function put(out, o, x, y, z, rx, ry, rz) {
  let c = Math.cos(rx);
  let s = Math.sin(rx);
  let ny = y * c - z * s;
  let nz = y * s + z * c;
  y = ny;
  z = nz;
  c = Math.cos(ry);
  s = Math.sin(ry);
  let nx = x * c + z * s;
  nz = -x * s + z * c;
  x = nx;
  z = nz;
  c = Math.cos(rz);
  s = Math.sin(rz);
  nx = x * c - y * s;
  ny = x * s + y * c;
  out[o] = nx;
  out[o + 1] = ny;
  out[o + 2] = z;
}

// A cluster of skewed plates filled with stipple dots and bright corner nodes.
function tiles(n, rng) {
  const pos = new Float32Array(n * 3);
  const br = new Float32Array(n);
  const plates = [];
  for (let j = 0; j < 5; j++) {
    for (let i = 0; i < 6; i++) {
      const cx = (i - 2.5 + (j % 2) * 0.5) * 1.42;
      const cy = (j - 2) * 1.2;
      if (Math.abs(cx) * 0.5 + Math.abs(cy) * 0.62 < 1.9) plates.push([cx, cy]);
    }
  }
  const size = 1.08;
  const corner = (u, v, cx, cy) => [
    cx + (u + v * 0.28) * size,
    cy + (v - u * 0.22) * size,
  ];
  for (let i = 0; i < n; i++) {
    const [cx, cy] = plates[Math.floor(rng.r() * plates.length)];
    let x;
    let y;
    let b;
    if (rng.r() < 0.014) {
      const cu = rng.r() < 0.5 ? -0.5 : 0.5;
      const cv = rng.r() < 0.5 ? -0.5 : 0.5;
      [x, y] = corner(cu, cv, cx, cy);
      x += rng.g() * 0.012;
      y += rng.g() * 0.012;
      b = 1;
    } else {
      const u = rng.r() - 0.5;
      const v = rng.r() - 0.5;
      [x, y] = corner(u, v, cx, cy);
      // denser toward one diagonal, like light falling across a plate
      b = 0.2 + 0.5 * rng.r() * (0.6 + 0.8 * (0.5 + u * 0.6 - v * 0.5));
    }
    put(pos, i * 3, x, y, rng.g() * 0.025, 0.5, -0.5, -0.18);
    br[i] = b;
  }
  return { pos, br };
}

// An accretion disc around a dark centre, brightest on one side, with a thin
// bright ring hugging the shadow.
function blackHole(n, rng) {
  const pos = new Float32Array(n * 3);
  const br = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 3;
    if (rng.r() < 0.09) {
      // photon ring facing the viewer
      const th = rng.r() * TAU;
      const r = 1.24 + rng.g() * 0.035;
      put(pos, o, Math.cos(th) * r, Math.sin(th) * r * 0.62, rng.g() * 0.03, 0, 0, -0.26);
      br[i] = 0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.cos(th - 3.3), 2);
      continue;
    }
    // radius density falls off as 1/r
    const r = 1.4 + 2.6 * Math.pow(rng.r(), 1.55);
    const th = rng.r() * TAU;
    const y = rng.g() * (0.035 + 0.03 * r);
    put(pos, o, Math.cos(th) * r, y, Math.sin(th) * r, 0.62, 0, -0.26);
    const side = Math.pow(0.5 + 0.5 * Math.cos(th - Math.PI), 3);
    br[i] = Math.min(1, 0.14 + 0.9 * side * (1.35 - r / 4.2) + 0.18 * rng.r());
  }
  return { pos, br };
}

function galaxy(n, rng) {
  const pos = new Float32Array(n * 3);
  const br = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 3;
    if (rng.r() < 0.16) {
      // bright core
      const r = Math.abs(rng.g()) * 0.55;
      const th = rng.r() * TAU;
      put(pos, o, Math.cos(th) * r, rng.g() * 0.12, Math.sin(th) * r, 1.05, 0, 0.35);
      br[i] = 0.5 + 0.5 * rng.r();
      continue;
    }
    const arm = rng.r() < 0.5 ? 0 : 1;
    const t = Math.pow(rng.r(), 0.75);
    const r = 0.35 + 4.1 * t;
    const th = arm * Math.PI + 3.4 * Math.log(1 + 3.2 * t) + rng.g() * (0.1 + 0.16 * t);
    const scatter = rng.g() * (0.05 + 0.2 * t);
    const x = Math.cos(th) * (r + scatter);
    const z = Math.sin(th) * (r + scatter);
    put(pos, o, x, rng.g() * 0.05, z, 1.05, 0, 0.35);
    br[i] = Math.min(1, 0.12 + 0.75 * rng.r() * (1.1 - t * 0.7));
  }
  return { pos, br };
}

// A small planet with three tilted rings and a few moons.
function orbits(n, rng) {
  const pos = new Float32Array(n * 3);
  const br = new Float32Array(n);
  const rings = [
    { r: 2.0, minor: 0.9, rx: 1.22, ry: 0, rz: 0.28 },
    { r: 2.85, minor: 0.88, rx: 1.02, ry: 0.15, rz: -0.5 },
    { r: 3.6, minor: 0.92, rx: 1.4, ry: -0.2, rz: 0.1 },
  ];
  const L = [-0.5, 0.6, 0.62];
  for (let i = 0; i < n; i++) {
    const o = i * 3;
    const k = rng.r();
    if (k < 0.26) {
      // planet shell
      const u = rng.r() * 2 - 1;
      const th = rng.r() * TAU;
      const s = Math.sqrt(1 - u * u);
      const nx = s * Math.cos(th);
      const ny = u;
      const nz = s * Math.sin(th);
      const R = 1.12;
      put(pos, o, nx * R, ny * R, nz * R, 0, 0, 0);
      br[i] = 0.1 + 0.8 * Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]) + 0.1 * rng.r();
    } else if (k < 0.92) {
      const ring = rings[Math.floor(rng.r() * rings.length)];
      const th = rng.r() * TAU;
      // gaps in the rings
      const gap = Math.sin(th * 3 + ring.r * 5);
      const keep = gap > -0.55 ? 1 : 0.18;
      if (rng.r() > keep) {
        const th2 = rng.r() * TAU;
        put(pos, o, Math.cos(th2) * ring.r, 0, Math.sin(th2) * ring.r * ring.minor, ring.rx, ring.ry, ring.rz);
      } else {
        put(
          pos,
          o,
          Math.cos(th) * (ring.r + rng.g() * 0.02),
          rng.g() * 0.012,
          Math.sin(th) * (ring.r + rng.g() * 0.02) * ring.minor,
          ring.rx,
          ring.ry,
          ring.rz,
        );
      }
      br[i] = 0.25 + 0.75 * Math.pow(rng.r(), 2.2);
    } else {
      // distant stars
      const R = 4.6 + rng.r() * 3;
      const u = rng.r() * 2 - 1;
      const th = rng.r() * TAU;
      const s = Math.sqrt(1 - u * u);
      put(pos, o, s * Math.cos(th) * R, u * R * 0.6, s * Math.sin(th) * R * 0.5 - 1, 0, 0, 0);
      br[i] = 0.18 + 0.5 * rng.r();
    }
  }
  return { pos, br };
}

// A sphere with light streaming off its poles in fine streaks.
function sphere(n, rng) {
  const pos = new Float32Array(n * 3);
  const br = new Float32Array(n);
  const R = 1.45;
  for (let i = 0; i < n; i++) {
    const o = i * 3;
    const k = rng.r();
    if (k < 0.36) {
      const u = rng.r() * 2 - 1;
      const th = rng.r() * TAU;
      const s = Math.sqrt(1 - u * u);
      const nx = s * Math.cos(th);
      const ny = u;
      const nz = s * Math.sin(th);
      put(pos, o, nx * R, ny * R, nz * R, 0, 0, 0);
      br[i] = 0.08 + 0.55 * Math.max(0, nx * -0.55 + ny * 0.3 + nz * 0.78) + 0.1 * rng.r();
    } else if (k < 0.985) {
      const sign = rng.r() < 0.5 ? 1 : -1;
      const phi = rng.r() * TAU;
      const alpha = Math.abs(rng.g()) * 0.5 + (rng.r() < 0.1 ? rng.r() * 1.2 : 0);
      const len = R * 0.98 + Math.pow(rng.r(), 1.5) * 3.3;
      const dx = Math.sin(alpha) * Math.cos(phi);
      const dy = sign * Math.cos(alpha);
      const dz = Math.sin(alpha) * Math.sin(phi);
      put(pos, o, dx * len, dy * len, dz * len, 0, 0, 0);
      const f = 1 - (len - R) / 3.3;
      br[i] = Math.min(1, Math.pow(Math.max(0, f), 1.2) * 0.95 + 0.08 * rng.r());
    } else {
      // the thin rod through the middle
      put(pos, o, rng.g() * 0.008, (rng.r() * 2 - 1) * 3.9, rng.g() * 0.008, 0, 0, 0);
      br[i] = 0.4 + 0.6 * rng.r();
    }
  }
  return { pos, br };
}

export function buildShapes(n) {
  const gens = [tiles, galaxy, orbits, blackHole, sphere];
  const out = gens.map((g, i) => g(n, makeRng(101 + i * 17)));
  const rand = new Float32Array(n * 2);
  const rng = makeRng(7);
  for (let i = 0; i < n; i++) {
    rand[i * 2] = rng.r();
    rand[i * 2 + 1] = rng.r();
  }
  return { shapes: out, rand };
}
