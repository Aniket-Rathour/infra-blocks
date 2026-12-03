import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Edges, Environment, Lightformer, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { BLOCK_NAMES, layoutFor, makeTimeline } from "./timeline.js";
import { surface } from "./textures.js";
import { useTheme } from "../lib/theme.js";

const FONT = '"JetBrains Mono", ui-monospace, monospace';
const SANS = '"Inter Tight", system-ui, sans-serif';

// Every block is a different material: paper, plaster brick, stone, facets,
// and three kinds of glass. Surfaces come from three/textures.js.
const BLOCKS = [
  { lang: "go", kind: "stone" }, // AUTH       flagstone
  { lang: "go", kind: "ribbed", tint: "#c4d6e8" }, // SECURITY   cast glass brick
  { lang: "ts", kind: "brick" }, // RATE LIMIT white subway brick (the one that moves)
  { lang: "go", kind: "paper" }, // LOGS       cold-press paper
  { lang: "ts", kind: "crumpled" }, // RETRY      crumpled paper
];

// Loose blocks that wait on the table beside the one that gets picked up.
const SPARE = [
  { name: "CACHE", kind: "facets", lang: "ts", dx: -1.7, dz: 0.1, ry: 0.18 },
  { name: "QUEUE", kind: "glass", tint: "#b9d0ea", lang: "go", dx: -0.6, dz: 1.5, ry: -0.12 },
  { name: "CORS", kind: "ice", tint: "#a9cfe6", lang: "go", dx: 1.0, dz: 1.15, ry: 0.1 },
  { name: "JWT", kind: "crumpled", lang: "ts", dx: -1.45, dz: -1.35, ry: -0.2 },
];

const GLASSY = { glass: "glass", ribbed: "ice", ice: "ice" };
const isGlass = (k) => k in GLASSY;

function BlockBody({ style }) {
  const k = style.kind;
  const tex = surface(isGlass(k) ? GLASSY[k] : k);
  if (isGlass(k)) {
    const rough = k === "ice" ? 0.12 : 0.02;
    return (
      <meshPhysicalMaterial
        color="#ffffff"
        transmission={1}
        thickness={k === "glass" ? 1 : 1.6}
        ior={k === "ice" ? 1.31 : 1.5}
        roughness={rough}
        normalMap={k === "glass" ? null : tex.normal}
        normalScale={k === "ice" ? [0.9, 0.9] : [0.55, 0.55]}
        attenuationColor={style.tint}
        attenuationDistance={k === "glass" ? 1.1 : 0.9}
        clearcoat={1}
        clearcoatRoughness={0.04}
        clearcoatNormalMap={k === "ice" ? tex.normal : null}
        envMapIntensity={1.7}
        specularIntensity={1}
      />
    );
  }
  return (
    <meshPhysicalMaterial
      map={tex.map}
      normalMap={tex.normal}
      normalScale={k === "facets" ? [1, 1] : [0.9, 0.9]}
      roughness={tex.rough}
      clearcoat={k === "brick" ? 0.7 : 0}
      clearcoatRoughness={0.25}
      sheen={k === "crumpled" || k === "paper" ? 0.3 : 0}
      sheenColor="#ffffff"
      envMapIntensity={k === "brick" || k === "facets" ? 1 : 0.6}
    />
  );
}

// A canvas texture that redraws once web fonts arrive.
function useCanvasTexture(w, h, draw, repeat) {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat, repeat);
    }
    return t;
  }, [w, h, repeat]);
  useEffect(() => {
    const run = () => {
      const c = tex.image;
      const ctx = c.getContext("2d");
      ctx.clearRect(0, 0, c.width, c.height);
      draw(ctx, c.width, c.height);
      tex.needsUpdate = true;
    };
    run();
    if (document.fonts?.ready) document.fonts.ready.then(run).catch(() => {});
  }, [tex, draw]);
  return tex;
}

function BlockMesh({ index, name, style, setRef }) {
  const glass = isGlass(style.kind);
  // on glass in the dark the page shows through, so the ink turns pale
  const theme = useTheme();
  const ink = glass && theme === "dark" ? "#f2f4f7" : "#16171a";
  // printed straight onto the surface, like ink on paper
  const drawTop = useMemo(
    () => (ctx, w, h) => {
      ctx.fillStyle = ink;
      ctx.textBaseline = "top";
      ctx.font = "500 30px " + FONT;
      ctx.globalAlpha = 0.62;
      ctx.textAlign = "left";
      ctx.fillText(String(index + 1).padStart(2, "0"), 38, 36);
      ctx.textAlign = "right";
      ctx.fillText(style.lang, w - 38, 36);
      ctx.globalAlpha = 0.92;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      let size = 104;
      const set = () => (ctx.font = "600 " + size + "px " + SANS);
      set();
      if ("letterSpacing" in ctx) ctx.letterSpacing = "-3px";
      const maxW = w - 90;
      const tw = ctx.measureText(name).width;
      if (tw > maxW) {
        size = Math.floor(size * (maxW / tw));
        set();
      }
      ctx.fillText(name, w / 2, h / 2 + 8);
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      ctx.globalAlpha = 0.5;
      ctx.fillRect(38, h - 46, 46, 3);
    },
    [index, name, style, ink],
  );
  const drawFront = useMemo(
    () => (ctx, w, h) => {
      ctx.fillStyle = ink;
      ctx.globalAlpha = 0.8;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.font = "500 44px " + FONT;
      if ("letterSpacing" in ctx) ctx.letterSpacing = "4px";
      ctx.fillText(name, 42, h - 70);
    },
    [name, ink],
  );
  const top = useCanvasTexture(512, 512, drawTop);
  const front = useCanvasTexture(512, 512, drawFront);

  return (
    <group ref={setRef}>
      <RoundedBox args={[1, 1, 1]} radius={style.kind === "glass" ? 0.22 : glass ? 0.07 : 0.06} smoothness={6} castShadow receiveShadow={!glass}>
        <BlockBody style={style} />
        {glass && style.kind !== "glass" && <Edges threshold={20} color="#9fb2c8" lineWidth={1} />}
      </RoundedBox>
      <mesh position={[0, 0.5025, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
        <planeGeometry args={[0.86, 0.86]} />
        <meshBasicMaterial map={top} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, 0.5025]} renderOrder={10}>
        <planeGeometry args={[0.86, 0.86]} />
        <meshBasicMaterial map={front} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

// The floor is clear: it only catches shadows, with a huge tilted word lying on it
// like the poster this page borrows from. The page behind shows through.
function Floor({ x, z, dark }) {
  const draw = useMemo(
    () => (ctx, w, h) => {
      ctx.fillStyle = dark ? "#e9e8e3" : "#101113";
      ctx.globalAlpha = dark ? 0.88 : 1;
      ctx.font = "400 900px Anton, Impact, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("SHIP", w / 2, h / 2 + 40);
    },
    [dark],
  );
  const tex = useCanvasTexture(2048, 1024, draw);
  return (
    <group>
      <mesh position={[x, 0.004, z + 2.6]} rotation={[-Math.PI / 2, 0, 0.3]}>
        <planeGeometry args={[8.4, 4.2]} />
        <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.012, -6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[80, 90]} />
        <shadowMaterial transparent opacity={dark ? 0.5 : 0.26} depthWrite={false} />
      </mesh>
    </group>
  );
}

// The dashed outline where the project is built, in a sapphire-to-rose line.
function Plate({ x, z, dark }) {
  const draw = useMemo(
    () => (ctx, w, h) => {
      const ink = dark ? "#e9e9e6" : "#111214";
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      ctx.setLineDash([24, 16]);
      ctx.beginPath();
      ctx.roundRect(46, 40, w - 92, h - 130, 34);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = ink;
      ctx.font = "500 34px " + FONT;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("PROJECT", w / 2, h - 52);
    },
    [dark],
  );
  const tex = useCanvasTexture(1024, 512, draw);
  return (
    <group position={[x, 0, z + 0.25]}>
      <RoundedBox args={[4.9, 0.14, 2.45]} radius={0.05} smoothness={4} position={[0, -0.05, 0]} receiveShadow castShadow>
        <meshPhysicalMaterial color={dark ? "#1b1c20" : "#fbfbf9"} roughness={0.3} clearcoat={0.6} clearcoatRoughness={0.2} />
      </RoundedBox>
      <mesh position={[0, 0.026, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.9, 2.45]} />
        <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------- the hand

const SKIN = "#dda68a";
const NAIL = "#ecc4b8"; // almond, a sheer nude pink
const TIP = "#fbf8f3"; // with a thin french tip

function useSkinBump() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, 256, 256);
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 7000; i++) {
      const v = 118 + r() * 30;
      ctx.fillStyle = "rgb(" + v + "," + v + "," + v + ")";
      ctx.fillRect(r() * 256, r() * 256, 1.4, 1.4);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 4);
    return t;
  }, []);
}

// soft, warm skin: a little sheen where light grazes it, no shine
function Skin({ bump }) {
  return (
    <meshPhysicalMaterial
      color={SKIN}
      roughness={0.52}
      bumpMap={bump}
      bumpScale={0.6}
      sheen={0.6}
      sheenColor="#f7c3a8"
      sheenRoughness={0.5}
      clearcoat={0.08}
      clearcoatRoughness={0.6}
    />
  );
}

const Gold = () => <meshPhysicalMaterial color="#e6b867" metalness={1} roughness={0.2} envMapIntensity={1.6} />;
const Pearl = () => (
  <meshPhysicalMaterial color="#fbf5ec" roughness={0.22} clearcoat={1} clearcoatRoughness={0.1} sheen={1} sheenColor="#fff3e6" iridescence={0.5} iridescenceIOR={1.4} />
);

function Seg({ len, r, bump, nail }) {
  return (
    <group>
      <mesh castShadow position={[0, 0, -len / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <capsuleGeometry args={[r, Math.max(0.01, len - 2 * r), 8, 18]} />
        <Skin bump={bump} />
      </mesh>
      {nail && (
        <group position={[0, r * 0.74, 0]}>
          {/* a long almond nail that runs past the fingertip */}
          <mesh position={[0, 0, -len * 0.74]} scale={[r * 0.74, r * 0.2, len * 0.42]}>
            <sphereGeometry args={[1, 20, 14]} />
            <meshPhysicalMaterial color={NAIL} roughness={0.14} clearcoat={1} clearcoatRoughness={0.04} />
          </mesh>
          <mesh position={[0, r * 0.02, -len * 1.04]} scale={[r * 0.5, r * 0.19, len * 0.15]}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshPhysicalMaterial color={TIP} roughness={0.14} clearcoat={1} clearcoatRoughness={0.04} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function Finger({ x, z = -0.5, lens, r, yaw = 0, joints, id, bump, ring }) {
  joints[id] = joints[id] || {};
  const j = joints[id];
  const [l1, l2, l3] = lens;
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      <mesh castShadow>
        <sphereGeometry args={[r * 1.04, 16, 12]} />
        <Skin bump={bump} />
      </mesh>
      <group ref={(el) => (j.a = el)}>
        <Seg len={l1} r={r} bump={bump} />
        {ring && (
          <mesh position={[0, 0, -l1 * 0.62]}>
            <torusGeometry args={[r * 1.04, 0.014, 10, 32]} />
            <Gold />
          </mesh>
        )}
        <group position={[0, 0, -l1]} ref={(el) => (j.b = el)}>
          <mesh castShadow>
            <sphereGeometry args={[r * 0.96, 14, 10]} />
            <Skin bump={bump} />
          </mesh>
          <Seg len={l2} r={r * 0.92} bump={bump} nail={!l3} />
          {l3 ? (
            <group position={[0, 0, -l2]} ref={(el) => (j.c = el)}>
              <mesh castShadow>
                <sphereGeometry args={[r * 0.88, 14, 10]} />
                <Skin bump={bump} />
              </mesh>
              <Seg len={l3} r={r * 0.84} bump={bump} nail />
            </group>
          ) : null}
        </group>
      </group>
    </group>
  );
}

// long, slim fingers
const FINGERS = [
  { x: -0.355, lens: [0.46, 0.31, 0.27], r: 0.079, w: 0.95 },
  { x: -0.118, lens: [0.51, 0.34, 0.29], r: 0.084, w: 1 },
  { x: 0.118, lens: [0.48, 0.32, 0.28], r: 0.081, w: 1, ring: true },
  { x: 0.355, lens: [0.38, 0.26, 0.23], r: 0.069, w: 0.9 },
];

// A fine gold chain with little pearl flowers on it.
function FlowerChain({ R, z }) {
  const flowers = 7;
  return (
    <group position={[0, 0, z]}>
      <mesh>
        <torusGeometry args={[R, 0.011, 8, 96]} />
        <Gold />
      </mesh>
      <mesh rotation={[0, 0, 0.2]} position={[0, 0, 0.016]}>
        <torusGeometry args={[R, 0.007, 6, 96]} />
        <Gold />
      </mesh>
      {Array.from({ length: flowers }, (_, i) => {
        const a = (i / flowers) * Math.PI * 2 + 0.4;
        return (
          <group key={i} position={[Math.cos(a) * (R + 0.012), Math.sin(a) * (R + 0.012), 0]} rotation={[0, 0, a]}>
            {Array.from({ length: 5 }, (_, k) => {
              const b = (k / 5) * Math.PI * 2;
              return (
                <mesh key={k} position={[0, Math.cos(b) * 0.028, Math.sin(b) * 0.028]} scale={[0.6, 1, 1]}>
                  <sphereGeometry args={[0.02, 12, 10]} />
                  <Pearl />
                </mesh>
              );
            })}
            <mesh position={[0.008, 0, 0]}>
              <sphereGeometry args={[0.013, 10, 8]} />
              <Gold />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// A strand of small beads with one emerald set in gold.
function BeadStrand({ R, z }) {
  const n = 34;
  return (
    <group position={[0, 0, z]}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + 1.2;
        const gem = i === 0;
        return (
          <group key={i} position={[Math.cos(a) * R, Math.sin(a) * R, 0]} rotation={[0, 0, a]}>
            {gem ? (
              <>
                <mesh scale={[0.6, 1, 1]}>
                  <torusGeometry args={[0.034, 0.008, 8, 24]} />
                  <Gold />
                </mesh>
                <mesh position={[0.012, 0, 0]} scale={[0.55, 1, 1.25]}>
                  <octahedronGeometry args={[0.034, 1]} />
                  <meshPhysicalMaterial color="#0f8a54" roughness={0.04} metalness={0} clearcoat={1} transmission={0.55} thickness={0.08} ior={1.57} attenuationColor="#06512f" attenuationDistance={0.06} />
                </mesh>
              </>
            ) : (
              <mesh>
                <sphereGeometry args={[i % 3 === 0 ? 0.019 : 0.016, 12, 10]} />
                {i % 3 === 0 ? <Gold /> : <Pearl />}
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

function Hand({ stateRef }) {
  const root = useRef();
  const joints = useMemo(() => ({}), []);
  const bump = useSkinBump();

  useFrame(({ clock }) => {
    const s = stateRef.current;
    if (!s || !root.current) return;
    const t = clock.elapsedTime;
    const idle = Math.sin(t * 1.3) * 0.04 * (1 - Math.min(1, s.p / 0.05));
    root.current.position.set(s.hand.x, s.hand.y + idle, s.hand.z);
    const wiggle = (1 - Math.min(1, s.p / 0.05)) * 0.05;
    FINGERS.forEach((f, i) => {
      const j = joints["f" + i];
      if (!j || !j.a) return;
      // a relaxed, slightly staggered pose: the little finger always curls a bit more
      const c = Math.min(1, s.hand.curl * f.w + Math.sin(t * 2 + i) * wiggle);
      j.a.rotation.x = -(0.08 + i * 0.03 + c * 1.42);
      j.b.rotation.x = -(0.14 + c * 0.42);
      j.c.rotation.x = -(0.06 + c * 0.3);
    });
    const th = joints.thumb;
    if (th && th.a) {
      const c = Math.min(1, s.hand.curl);
      th.a.rotation.x = -(0.08 + c * 1.1);
      th.b.rotation.x = -(0.12 + c * 0.45);
      th.c.rotation.x = -(0.06 + c * 0.3);
    }
  });

  return (
    <group ref={root} rotation={[0, Math.PI - 0.55, 0]}>
      {/* palm and back of the hand, slimmer than before */}
      <RoundedBox args={[1, 0.23, 1.08]} radius={0.105} smoothness={6} castShadow>
        <Skin bump={bump} />
      </RoundedBox>
      <mesh castShadow position={[0.36, -0.02, -0.08]} scale={[0.32, 0.15, 0.42]}>
        <sphereGeometry args={[1, 24, 18]} />
        <Skin bump={bump} />
      </mesh>
      {FINGERS.map((f) => (
        <mesh key={f.x} castShadow position={[f.x, 0.085, -0.48]} scale={[f.r * 1.05, f.r * 0.7, f.r * 1.05]}>
          <sphereGeometry args={[1, 14, 10]} />
          <Skin bump={bump} />
        </mesh>
      ))}
      {FINGERS.map((f, i) => (
        <Finger key={i} id={"f" + i} x={f.x} lens={f.lens} r={f.r} ring={f.ring} joints={joints} bump={bump} />
      ))}
      <Finger id="thumb" x={0.56} z={-0.1} yaw={-0.36} lens={[0.33, 0.29, 0.25]} r={0.098} joints={joints} bump={bump} />
      {/* wrist, two bracelets, a crisp white cuff and the sleeve */}
      <group position={[0, 0.02, 0.56]} rotation={[-0.5, 0, 0]}>
        <mesh castShadow position={[0, 0, 0.42]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.3, 0.27, 0.84, 36]} />
          <Skin bump={bump} />
        </mesh>
        <FlowerChain R={0.292} z={0.22} />
        <BeadStrand R={0.3} z={0.36} />
        <mesh castShadow position={[0, 0, 0.82]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.43, 0.43, 0.3, 48]} />
          <meshPhysicalMaterial color="#f7f4ee" roughness={0.82} sheen={0.6} sheenColor="#ffffff" />
        </mesh>
        <mesh position={[0.3, 0.3, 0.82]}>
          <sphereGeometry args={[0.032, 14, 10]} />
          <Pearl />
        </mesh>
        <mesh castShadow position={[0, 0, 5.1]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.52, 0.78, 8.2, 48]} />
          <meshPhysicalMaterial color="#efebe3" roughness={0.86} sheen={0.8} sheenColor="#ffffff" sheenRoughness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

function Scene({ progress, hoverRef }) {
  const { size, camera } = useThree();
  const dark = useTheme() === "dark";
  const aspect = size.width / size.height;
  const layout = useMemo(() => layoutFor(aspect), [aspect]);
  const timeline = useMemo(() => makeTimeline(layout), [layout]);
  const blockRefs = useRef([]);
  const handState = useRef({ p: 0, hand: { x: 0, y: 5, z: 0, curl: 0 } });
  const lifts = useRef([0, 0, 0, 0, 0]);
  const smoothP = useRef(0);
  const mouse = useRef({ x: 0, y: 0, sx: 0, sy: 0 });

  // a slight parallax: the camera leans toward the pointer
  useEffect(() => {
    const move = (e) => {
      mouse.current.x = e.clientX / window.innerWidth - 0.5;
      mouse.current.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);

  useEffect(() => {
    camera.position.set(0, 8.4, 9.8);
    camera.zoom = layout.zoom;
    camera.lookAt(0, 0, layout.lookZ);
    // slide the whole table toward the lower right so the left stays free for the headline
    camera.setViewOffset(size.width, size.height, -size.width * layout.shiftX, -size.height * layout.shiftY, size.width, size.height);
    camera.updateProjectionMatrix();
  }, [camera, layout, size.width, size.height]);

  useFrame((_, delta) => {
    const m = mouse.current;
    m.sx += (m.x - m.sx) * (1 - Math.exp(-delta * 3));
    m.sy += (m.y - m.sy) * (1 - Math.exp(-delta * 3));
    camera.position.x = m.sx * 1.1;
    camera.position.y = 8.4 - m.sy * 0.7;
    camera.lookAt(0, 0, layout.lookZ);
    const target = progress.current;
    smoothP.current += (target - smoothP.current) * (1 - Math.exp(-delta * 7));
    const p = smoothP.current;
    handState.current.p = p;
    handState.current.hand = timeline.hand(p);
    const bs = timeline.blocks(p);
    const now = performance.now();
    bs.forEach((b, i) => {
      const g = blockRefs.current[i];
      if (!g) return;
      const hovering = hoverRef.current === i && !b.held;
      lifts.current[i] += ((hovering ? 0.26 : 0) - lifts.current[i]) * (1 - Math.exp(-delta * 10));
      const bob = b.held ? 0 : Math.sin(now / 900 + i * 1.7) * 0.012;
      g.position.set(b.x, b.y + lifts.current[i] + bob, b.z);
      g.rotation.y = hovering ? Math.sin(now / 600) * 0.07 : 0;
    });
  });

  return (
    <>
      <Floor x={layout.project.x + 0.3} z={layout.project.z} dark={dark} />
      <Plate x={layout.project.x} z={layout.project.z} dark={dark} />
      {BLOCK_NAMES.map((name, i) => (
        <BlockMesh key={name} index={i} name={name} style={BLOCKS[i]} setRef={(el) => (blockRefs.current[i] = el)} />
      ))}
      {SPARE.map((s, i) => (
        <group key={s.name} position={[layout.home.x + s.dx, 0.5, layout.home.z + s.dz]} rotation={[0, s.ry, 0]}>
          <BlockMesh index={5 + i} name={s.name} style={s} />
        </group>
      ))}
      <Hand stateRef={handState} />
    </>
  );
}

export default function HeroScene({ progress, hoverRef, active = true }) {
  return (
    <Canvas
      className="hero-canvas"
      shadows="soft"
      dpr={[1, 1.75]}
      frameloop={active ? "always" : "never"}
      camera={{ fov: 34, position: [0, 8.4, 9.8], near: 0.5, far: 60 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
    >
      <hemisphereLight args={["#ffffff", "#c9ced4", 0.5]} />
      <directionalLight
        position={[-6, 10, 7]}
        intensity={3.1}
        color="#ffffff"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0004}
        shadow-radius={8}
      />
      <Suspense fallback={null}>
        <Environment resolution={512}>
          <Lightformer form="rect" intensity={0.6} position={[0, 12, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[40, 40, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={0.45} position={[0, 4, 14]} scale={[40, 14, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={0.4} position={[0, 4, -14]} scale={[40, 14, 1]} color="#eef2ff" />
          <Lightformer form="rect" intensity={0.5} position={[-14, 4, 0]} rotation={[0, Math.PI / 2, 0]} scale={[30, 14, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={0.5} position={[14, 4, 0]} rotation={[0, -Math.PI / 2, 0]} scale={[30, 14, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={0.5} position={[0, -6, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[40, 40, 1]} color="#d6dbe4" />
          <Lightformer form="rect" intensity={6} position={[-5, 7, 4]} scale={[10, 1.6, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={5} position={[7, 4, 5]} scale={[1.2, 8, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={3} position={[-7, 3, 5]} scale={[1, 7, 1]} color="#ffffff" />
        </Environment>
        <Scene progress={progress} hoverRef={hoverRef} />
      </Suspense>
    </Canvas>
  );
}
