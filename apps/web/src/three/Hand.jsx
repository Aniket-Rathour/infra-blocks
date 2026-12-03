import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

// A real, sculpted hand (the WebXR generic hand, MIT; see public/models/CREDITS.md)
// dressed in code: warm skin that flushes at the fingertips, long almond nails
// with a french tip, a thin ring, two bracelets and a cotton shirt cuff.

const URL = "/models/hand.glb";
useGLTF.preload(URL);

const S = 12; // the model is in metres; the scene is in block-sized units
const PALM = new THREE.Vector3(0.038, 0.01, 0.008); // palm centre, in the model's space
const FLIP = 1; // which side of the model faces down (the palm)
const YAW = Math.PI - 0.55; // resting turn of the hand, when nothing says otherwise

const SKIN = new THREE.Color("#e2ad90");
const FLUSH = new THREE.Color("#d98c7c"); // fingertips and knuckles run a little pinker

const FINGERS = ["index-finger", "middle-finger", "ring-finger", "pinky-finger"];
const PARTS = ["phalanx-proximal", "phalanx-intermediate", "phalanx-distal", "tip"];
const THUMB = ["thumb-phalanx-proximal", "thumb-phalanx-distal", "thumb-tip"];

// fine pores and creases, so the skin is not plastic
function poreMap() {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(size, size);
  let s = 3;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const h = new Float32Array(size * size).map(() => r());
  // blur once so the pores are soft dimples, not static
  const b = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let t = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) t += h[((y + dy + size) % size) * size + ((x + dx + size) % size)];
      b[y * size + x] = t / 9;
    }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const dx = (b[y * size + ((x + 1) % size)] - b[y * size + ((x - 1 + size) % size)]) * 3;
      const dy = (b[((y + 1) % size) * size + x] - b[((y - 1 + size) % size) * size + x]) * 3;
      const l = Math.hypot(dx, dy, 1);
      img.data[i * 4] = ((dx / l) * 0.5 + 0.5) * 255;
      img.data[i * 4 + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      img.data[i * 4 + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[i * 4 + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 10);
  return t;
}

const gold = () => new THREE.MeshPhysicalMaterial({ color: "#e4b66a", metalness: 1, roughness: 0.18, envMapIntensity: 1.6 });
const pearl = () =>
  new THREE.MeshPhysicalMaterial({
    color: "#fbf5ec",
    roughness: 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    sheen: 1,
    sheenColor: new THREE.Color("#fff2e4"),
    iridescence: 0.6,
    iridescenceIOR: 1.4,
  });

// Put an object in the model's space, then hand it to a bone so it follows the pose.
function attachTo(bone, root, obj, pos, x, y, z) {
  obj.matrix.makeBasis(x, y, z).setPosition(pos);
  obj.matrix.decompose(obj.position, obj.quaternion, obj.scale);
  root.add(obj);
  root.updateMatrixWorld(true);
  bone.attach(obj);
}

function buildRig(gltfScene) {
  const scene = cloneSkinned(gltfScene);
  const bones = {};
  let mesh;
  scene.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (o.isSkinnedMesh) mesh = o;
  });

  // skin, with a flush of colour where blood sits close to the surface
  const geo = mesh.geometry;
  const idx = geo.attributes.skinIndex;
  const wt = geo.attributes.skinWeight;
  const names = mesh.skeleton.bones.map((b) => b.name);
  const flushOf = (name) =>
    /tip|distal/.test(name) ? 1 : /intermediate/.test(name) ? 0.45 : /proximal/.test(name) ? 0.15 : /wrist/.test(name) ? 0 : 0.05;
  const colors = new Float32Array(idx.count * 3);
  const col = new THREE.Color();
  for (let i = 0; i < idx.count; i++) {
    let f = 0;
    for (let k = 0; k < 4; k++) f += flushOf(names[idx.getComponent(i, k)]) * wt.getComponent(i, k);
    col.copy(SKIN).lerp(FLUSH, f * 0.75);
    colors.set([col.r, col.g, col.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  mesh.material = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.5,
    normalMap: poreMap(),
    normalScale: new THREE.Vector2(0.14, 0.14),
    sheen: 0.55,
    sheenColor: new THREE.Color("#f6c2a6"),
    sheenRoughness: 0.42,
    clearcoat: 0.12,
    clearcoatRoughness: 0.55,
    specularIntensity: 0.55,
    specularColor: new THREE.Color("#ffe8dc"),
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;

  // the palm faces -X in the model; its back faces +X
  const back = new THREE.Vector3(FLIP, 0, 0);
  const tmp = new THREE.Vector3();

  // fingers: each a chain of joints that bends about one axis
  const chains = FINGERS.map((f) => {
    const js = PARTS.map((p) => bones[f + "-" + p]);
    const pos = js.map((b) => b.position.clone());
    const quat = js.map((b) => b.quaternion.clone());
    const dir = pos[1].clone().sub(pos[0]).normalize();
    const axis = new THREE.Vector3().crossVectors(back, dir).normalize();
    return { js, pos, quat, axis };
  });
  const thumb = (() => {
    const js = THUMB.map((n) => bones[n]);
    const pos = js.map((b) => b.position.clone());
    const quat = js.map((b) => b.quaternion.clone());
    const dir = pos[1].clone().sub(pos[0]).normalize();
    const axis = new THREE.Vector3().crossVectors(back, dir).normalize();
    return { js, pos, quat, axis };
  })();

  // nails: long almond shapes with a white tip, sitting on the back of each fingertip
  const nailMat = new THREE.MeshPhysicalMaterial({ color: "#e9b9ad", roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.4 });
  const tipMat = new THREE.MeshPhysicalMaterial({ color: "#fbf8f3", roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 });
  const sphere = new THREE.SphereGeometry(1, 24, 16);
  const nailFor = (distal, tip, w) => {
    const D = bones[distal].position;
    const T = bones[tip].position;
    const len = D.distanceTo(T);
    const z = T.clone().sub(D).normalize();
    const y = back.clone().sub(tmp.copy(z).multiplyScalar(back.dot(z))).normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    const g = new THREE.Group();
    const nail = new THREE.Mesh(sphere, nailMat);
    nail.scale.set(w, w * 0.24, len * 0.95);
    const french = new THREE.Mesh(sphere, tipMat);
    french.scale.set(w * 0.5, w * 0.2, len * 0.2);
    french.position.set(0, w * 0.035, len * 0.84);
    g.add(nail, french);
    const at = D.clone().addScaledVector(z, len * 0.82).addScaledVector(y, w * 0.98);
    attachTo(bones[distal], scene, g, at, x, y, z);
  };
  nailFor("index-finger-phalanx-distal", "index-finger-tip", 0.0058);
  nailFor("middle-finger-phalanx-distal", "middle-finger-tip", 0.006);
  nailFor("ring-finger-phalanx-distal", "ring-finger-tip", 0.0057);
  nailFor("pinky-finger-phalanx-distal", "pinky-finger-tip", 0.0049);
  nailFor("thumb-phalanx-distal", "thumb-tip", 0.0068);

  // a fine gold band on the ring finger
  {
    const P = bones["ring-finger-phalanx-proximal"].position;
    const N = bones["ring-finger-phalanx-intermediate"].position;
    const z = N.clone().sub(P).normalize();
    const y = back.clone().sub(tmp.copy(z).multiplyScalar(back.dot(z))).normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.0088, 0.0011, 10, 40), gold());
    const g = new THREE.Group();
    g.add(band);
    attachTo(bones["ring-finger-phalanx-proximal"], scene, g, P.clone().lerp(N, 0.42), x, y, z);
  }

  // model space -> hand space: fingers point along -Z, the palm faces down
  const fix = new THREE.Group();
  const M = new THREE.Matrix4().set(0, 0, FLIP, 0, FLIP, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);
  M.multiply(new THREE.Matrix4().makeTranslation(-PALM.x, -PALM.y, -PALM.z));
  fix.matrix.copy(M);
  fix.matrixAutoUpdate = false;
  fix.add(scene);

  const R = new THREE.Quaternion();
  const step = new THREE.Quaternion();
  const off = new THREE.Vector3();
  const cur = new THREE.Vector3();
  const bend = (c, angles) => {
    R.identity();
    cur.copy(c.pos[0]);
    for (let i = 0; i < c.js.length; i++) {
      if (i > 0) {
        off.copy(c.pos[i]).sub(c.pos[i - 1]).applyQuaternion(R);
        cur.add(off);
      }
      if (i < angles.length) R.multiply(step.setFromAxisAngle(c.axis, angles[i]));
      c.js[i].position.copy(cur);
      c.js[i].quaternion.copy(R).multiply(c.quat[i]);
    }
  };

  // Joint positions of a chain for given angles, in the armature's space.
  const pts = [];
  for (let i = 0; i < 9; i++) pts.push(new THREE.Vector3());
  const chainPoints = (c, angles, M) => {
    R.identity();
    cur.copy(c.pos[0]);
    let n = 0;
    for (let i = 0; i < c.js.length; i++) {
      if (i > 0) {
        off.copy(c.pos[i]).sub(c.pos[i - 1]).applyQuaternion(R);
        pts[n++].copy(cur).addScaledVector(off, 0.5).applyMatrix4(M); // mid-bone
        cur.add(off);
        pts[n++].copy(cur).applyMatrix4(M);
      }
      if (i < angles.length) R.multiply(step.setFromAxisAngle(c.axis, angles[i]));
    }
    return n;
  };

  // Does any point of the chain sit inside a block (grown by the finger's thickness)?
  const hits = (c, angles, M, boxes) => {
    const n = chainPoints(c, angles, M);
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const pad = i === n - 1 ? 0.075 : 0.1;
      for (const b of boxes) {
        const dy = p.y - b.y;
        if (dy > b.h + pad || dy < -b.h - pad) continue;
        const dx = p.x - b.x;
        const dz = p.z - b.z;
        const cs = Math.cos(b.ry);
        const sn = Math.sin(b.ry);
        const lx = dx * cs - dz * sn;
        const lz = dx * sn + dz * cs;
        if (Math.abs(lx) < b.h + pad && Math.abs(lz) < b.h + pad) return true;
      }
    }
    return false;
  };

  // Curl each joint in turn as far as it wants to go, but stop it where it
  // meets a surface, so the fingers wrap around a block instead of sinking in.
  const solve = (c, rest, want, M, boxes) => {
    const a = rest.slice();
    if (!boxes || !M) return want;
    for (let j = 0; j < want.length; j++) {
      a[j] = want[j];
      if (!hits(c, a, M, boxes)) continue;
      let lo = rest[j] - 0.35;
      let hi = want[j];
      a[j] = lo;
      if (hits(c, a, M, boxes)) {
        a[j] = rest[j];
        continue;
      }
      for (let it = 0; it < 9; it++) {
        a[j] = (lo + hi) / 2;
        if (hits(c, a, M, boxes)) hi = a[j];
        else lo = a[j];
      }
      a[j] = lo;
    }
    return a;
  };

  const pose = (curl, t, idle, M, boxes) => {
    chains.forEach((c, i) => {
      const k = Math.min(1, curl * (i === 3 ? 1.05 : 1) + Math.sin(t * 1.7 + i * 0.9) * idle);
      // a relaxed, elegant stagger: the little finger always curls a bit more
      const rest = 0.12 + i * 0.07;
      const want = [rest + k * 1.25, 0.16 + i * 0.03 + k * 1.0, 0.08 + k * 0.55];
      bend(c, solve(c, [rest, 0.16 + i * 0.03, 0.08], want, M, boxes));
    });
    const k = Math.min(1, curl);
    bend(thumb, solve(thumb, [0.05, 0.08], [0.05 + k * 0.45, 0.08 + k * 0.5], M, boxes));
  };

  // the armature's place inside the hand group, for turning joints into world points
  fix.updateMatrixWorld(true);
  const inner = new THREE.Matrix4().makeScale(S, S, S).multiply(bones["wrist"].parent.matrixWorld);

  return { fix, pose, inner };
}

// forearm, bracelets, cuff and sleeve, in hand space (the wrist is at z ~ 0.55)
function Arm() {
  const skin = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: SKIN.clone(),
        roughness: 0.5,
        sheen: 0.55,
        sheenColor: new THREE.Color("#f6c2a6"),
        sheenRoughness: 0.42,
        clearcoat: 0.12,
        clearcoatRoughness: 0.55,
        specularIntensity: 0.55,
        specularColor: new THREE.Color("#ffe8dc"),
      }),
    [],
  );
  const g = useMemo(gold, []);
  const p = useMemo(pearl, []);
  const R = 0.3;
  const flowers = 7;
  const beads = 30;
  return (
    <group position={[0, 0.01, 0.62]} rotation={[-0.42, 0, 0]}>
      <mesh castShadow receiveShadow position={[0, 0, 0.46]} rotation={[Math.PI / 2, 0, 0]} scale={[1.04, 1, 0.8]} material={skin}>
        <cylinderGeometry args={[0.32, 0.28, 0.9, 40]} />
      </mesh>
      {/* a fine gold chain with little pearl flowers */}
      <group position={[0, 0, 0.18]} scale={[1.08, 0.82, 1]}>
        <mesh material={g}>
          <torusGeometry args={[R, 0.01, 8, 96]} />
        </mesh>
        {Array.from({ length: flowers }, (_, i) => {
          const a = (i / flowers) * Math.PI * 2 + 0.5;
          return (
            <group key={i} position={[Math.cos(a) * (R + 0.012), Math.sin(a) * (R + 0.012), 0]} rotation={[0, 0, a]}>
              {Array.from({ length: 5 }, (_, k) => {
                const b = (k / 5) * Math.PI * 2;
                return (
                  <mesh key={k} position={[0, Math.cos(b) * 0.026, Math.sin(b) * 0.026]} scale={[0.6, 1, 1]} material={p}>
                    <sphereGeometry args={[0.019, 12, 10]} />
                  </mesh>
                );
              })}
              <mesh position={[0.008, 0, 0]} material={g}>
                <sphereGeometry args={[0.012, 10, 8]} />
              </mesh>
            </group>
          );
        })}
      </group>
      {/* a strand of pearls and gold beads with one emerald */}
      <group position={[0, 0, 0.32]} scale={[1.08, 0.82, 1]}>
        {Array.from({ length: beads }, (_, i) => {
          const a = (i / beads) * Math.PI * 2 + 1.2;
          const gem = i === 0;
          return (
            <group key={i} position={[Math.cos(a) * (R + 0.02), Math.sin(a) * (R + 0.02), 0]} rotation={[0, 0, a]}>
              {gem ? (
                <>
                  <mesh scale={[0.6, 1, 1]} material={g}>
                    <torusGeometry args={[0.032, 0.008, 8, 24]} />
                  </mesh>
                  <mesh position={[0.012, 0, 0]} scale={[0.55, 1, 1.25]}>
                    <octahedronGeometry args={[0.032, 1]} />
                    <meshPhysicalMaterial color="#0f8a54" roughness={0.04} clearcoat={1} transmission={0.5} thickness={0.08} ior={1.57} attenuationColor="#06512f" attenuationDistance={0.06} />
                  </mesh>
                </>
              ) : (
                <mesh material={i % 3 === 0 ? g : p}>
                  <sphereGeometry args={[i % 3 === 0 ? 0.018 : 0.016, 12, 10]} />
                </mesh>
              )}
            </group>
          );
        })}
      </group>
      {/* a buttoned shirt cuff, and the sleeve gathered and draped above it */}
      <Shirt pearl={p} />
    </group>
  );
}

// ---------------------------------------------------------------- the shirt

// Cotton poplin: fine over-under threads, drawn once as a tile.
function weave(stitches) {
  const W = stitches ? 1024 : 256;
  const H = stitches ? 192 : 256;
  const cell = 4;
  const hc = document.createElement("canvas");
  hc.width = W;
  hc.height = H;
  let s = 19;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const h = new Float32Array(W * H);
  const slub = Array.from({ length: H }, () => 0.85 + r() * 0.3); // uneven threads
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const cx = Math.floor(x / cell);
      const cy = Math.floor(y / cell);
      const fx = (x % cell) / cell;
      const fy = (y % cell) / cell;
      const warpOver = (cx + cy) % 2 === 0;
      const v = warpOver ? Math.sin(Math.PI * fx) * slub[y] : Math.sin(Math.PI * fy);
      h[y * W + x] = v * 0.8 + r() * 0.2;
    }
  // stitch rows along both edges of the cuff: little sunken dashes
  const stitchRows = stitches ? [Math.round(H * 0.14), Math.round(H * 0.86)] : [];
  for (const sy of stitchRows)
    for (let x = 0; x < W; x++) {
      if (x % 14 > 9) continue;
      for (let dy = -2; dy <= 2; dy++) h[(sy + dy) * W + x] = 1.25 - Math.abs(dy) * 0.25;
    }

  const make = (fn, colour) => {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) fn(img.data, (y * W + x) * 4, x, y);
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const H_ = (x, y) => h[((y + H) % H) * W + ((x + W) % W)];
  const normal = make((d, i, x, y) => {
    const dx = (H_(x - 1, y) - H_(x + 1, y)) * 1.6;
    const dy = (H_(x, y - 1) - H_(x, y + 1)) * 1.6;
    const l = Math.hypot(dx, dy, 1);
    d[i] = ((dx / l) * 0.5 + 0.5) * 255;
    d[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255;
    d[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
    d[i + 3] = 255;
  });
  const map = make((d, i, x, y) => {
    const v = H_(x, y);
    const stitch = stitchRows.some((sy) => Math.abs(y - sy) <= 2 && x % 14 <= 9);
    const k = stitch ? 0.9 : 0.94 + v * 0.06;
    d[i] = 246 * k;
    d[i + 1] = 243 * k;
    d[i + 2] = 236 * k;
    d[i + 3] = 255;
  }, true);
  return { map, normal };
}

// A sleeve is a tube that gathers into the cuff, puffs a little above it and
// falls in long soft folds. Valleys get a touch of shadow, like real cloth.
function sleeveGeometry(len) {
  const g = new THREE.CylinderGeometry(1, 1, len, 120, 90, true);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const th = Math.atan2(v.z, v.x);
    const d = v.y + len / 2; // distance from the cuff
    const ease = 1 - Math.exp(-d / 0.55);
    const base = 0.43 + 0.15 * ease + 0.05 * Math.exp(-(((d - 0.7) / 0.5) ** 2)) + d * 0.012;
    const pleats = 0.03 * Math.sin(th * 9 + 0.4) * Math.exp(-d / 0.7); // gathered into the cuff
    const drape = 0.045 * Math.sin(th * 3 + d * 0.8) + 0.025 * Math.sin(th * 5 - d * 1.6 + 1.3);
    const bunch = 0.03 * Math.sin(d * 5.2 + th * 1.3) * Math.exp(-d / 2.2); // creases where the arm bends
    const f = pleats + drape * ease + bunch;
    const rr = base + f;
    pos.setXYZ(i, Math.cos(th) * rr, v.y, Math.sin(th) * rr);
    const shade = 0.83 + 0.17 * Math.min(1, Math.max(0, 0.5 + f * 9));
    col.set([shade, shade, shade], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  // the tube's seam has doubled vertices: give both sides one shared normal
  const n = g.attributes.normal;
  const seen = new Map();
  for (let i = 0; i < pos.count; i++) {
    const key = pos.getX(i).toFixed(4) + "," + pos.getY(i).toFixed(4) + "," + pos.getZ(i).toFixed(4);
    if (!seen.has(key)) seen.set(key, []);
    seen.get(key).push(i);
  }
  for (const ids of seen.values()) {
    if (ids.length < 2) continue;
    v.set(0, 0, 0);
    ids.forEach((j) => v.add(new THREE.Vector3().fromBufferAttribute(n, j)));
    v.normalize();
    ids.forEach((j) => n.setXYZ(j, v.x, v.y, v.z));
  }
  // uv: wrap the weave a few times round and along the arm
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 9, uv.getY(i) * len * 3);
  return g;
}

function Shirt({ pearl }) {
  const cloth = useMemo(() => weave(false), []);
  const cuffCloth = useMemo(() => {
    const w = weave(true);
    w.map.repeat.set(1, 1);
    return w;
  }, []);
  const sleeve = useMemo(() => sleeveGeometry(8.2), []);
  const fabric = (extra) => ({
    roughness: 0.92,
    sheen: 1,
    sheenColor: "#ffffff",
    sheenRoughness: 0.75,
    normalScale: [0.6, 0.6],
    ...extra,
  });
  return (
    <group>
      {/* the cuff: a firm band, rolled at both edges, stitched near each edge */}
      <group position={[0, 0, 0.8]} scale={[1.08, 0.86, 1]}>
        <mesh castShadow receiveShadow rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.45, 0.45, 0.32, 96, 1, true]} />
          <meshPhysicalMaterial map={cuffCloth.map} normalMap={cuffCloth.normal} side={THREE.DoubleSide} {...fabric({ normalScale: [0.8, 0.8] })} />
        </mesh>
        {[-0.16, 0.16].map((z) => (
          <mesh key={z} castShadow position={[0, 0, z]}>
            <torusGeometry args={[0.45, 0.012, 10, 96]} />
            <meshPhysicalMaterial color="#f3f0ea" {...fabric({})} />
          </mesh>
        ))}
        {/* the placket where the cuff overlaps, with two shirt buttons */}
        <group rotation={[0, 0, 0.75]}>
          <mesh castShadow position={[0.455, 0, 0]}>
            <boxGeometry args={[0.022, 0.12, 0.33]} />
            <meshPhysicalMaterial color="#f5f2ec" {...fabric({})} />
          </mesh>
          {[-0.065, 0.065].map((z) => (
            <group key={z} position={[0.472, 0, z]} rotation={[0, 0, Math.PI / 2]}>
              <mesh material={pearl}>
                <cylinderGeometry args={[0.028, 0.028, 0.012, 24]} />
              </mesh>
              {[
                [-0.008, -0.008],
                [0.008, -0.008],
                [-0.008, 0.008],
                [0.008, 0.008],
              ].map(([a, b]) => (
                <mesh key={a + "" + b} position={[a, 0.0065, b]}>
                  <cylinderGeometry args={[0.0035, 0.0035, 0.002, 8]} />
                  <meshBasicMaterial color="#c9c3b8" />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      </group>
      {/* the sleeve, tucked into the cuff */}
      <mesh castShadow receiveShadow geometry={sleeve} position={[0, 0, 0.88 + 4.1]} rotation={[Math.PI / 2, 0, 0]} scale={[1.06, 1, 0.9]}>
        <meshPhysicalMaterial color="#f6f3ed" vertexColors map={cloth.map} normalMap={cloth.normal} side={THREE.DoubleSide} {...fabric({})} />
      </mesh>
    </group>
  );
}

export default function Hand({ stateRef, still = false }) {
  const { scene } = useGLTF(URL);
  const rig = useMemo(() => buildRig(scene), [scene]);
  const root = useRef();

  const world = useMemo(() => new THREE.Matrix4(), []);

  useFrame(({ clock }) => {
    const s = stateRef.current;
    if (!s || !root.current) return;
    const t = still ? 0 : clock.elapsedTime;
    const calm = 1 - Math.min(1, s.p / 0.05);
    const h = s.hand;
    root.current.position.set(h.x, h.y + Math.sin(t * 1.3) * 0.04 * calm, h.z);
    root.current.rotation.y = h.yaw ?? YAW;
    root.current.updateWorldMatrix(true, false);
    world.multiplyMatrices(root.current.matrixWorld, rig.inner);
    rig.pose(h.curl, t, 0.04 * calm, world, s.boxes);
  });

  return (
    <group ref={root} rotation={[0, YAW, 0]}>
      <group scale={S}>
        <primitive object={rig.fix} />
      </group>
      <Arm />
    </group>
  );
}
