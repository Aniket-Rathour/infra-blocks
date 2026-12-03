import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Edges, Environment, Lightformer, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { BLOCK_NAMES, layoutFor, makeTimeline } from "./timeline.js";
import { surface } from "./textures.js";
import { useTheme } from "../lib/theme.js";
import Hand from "./Hand.jsx";

const FONT = '"JetBrains Mono", ui-monospace, monospace';
const SANS = '"Inter Tight", system-ui, sans-serif';

// Every block is a different material, like a wall of black-and-white
// posters: stone, newsprint, an ink chart, paper, chalk, dither, and glass.
// Surfaces come from three/textures.js.
const BLOCKS = [
  { lang: "go", kind: "stone" }, // AUTH       flagstone
  { lang: "go", kind: "ribbed", tint: "#c4d6e8" }, // SECURITY   cast glass brick
  { lang: "ts", kind: "news" }, // RATE LIMIT an old broadsheet (the one that moves)
  { lang: "go", kind: "chart" }, // LOGS       an ink star chart on cold-press paper
  { lang: "ts", kind: "crumpled" }, // RETRY      crumpled paper
];

// Loose blocks that wait on the table beside the one that gets picked up.
const SPARE = [
  { name: "CACHE", kind: "chalk", lang: "ts", dx: -1.7, dz: 0.1, ry: 0.18 },
  { name: "QUEUE", kind: "glass", tint: "#b9d0ea", lang: "go", dx: -0.6, dz: 1.5, ry: -0.12 },
  { name: "CORS", kind: "ice", tint: "#a9cfe6", lang: "go", dx: 1.0, dz: 1.15, ry: 0.1 },
  { name: "JWT", kind: "dither", lang: "ts", dx: -1.45, dz: -1.35, ry: -0.2 },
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
      normalScale={[0.9, 0.9]}
      roughness={tex.rough}
      sheen={tex.dark ? 0.25 : 0.3}
      sheenColor={tex.dark ? "#9a9a9a" : "#ffffff"}
      envMapIntensity={tex.dark ? 0.8 : 0.55}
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
  const darkFace = !glass && surface(style.kind)?.dark;
  const ink = darkFace || (glass && theme === "dark") ? "#efece6" : "#16171a";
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
        <meshStandardMaterial map={top} transparent depthWrite={false} roughness={0.85} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      <mesh position={[0, 0, 0.5025]} renderOrder={10}>
        <planeGeometry args={[0.86, 0.86]} />
        <meshStandardMaterial map={front} transparent depthWrite={false} roughness={0.85} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  );
}

// The floor is clear: it only catches shadows, with a huge tilted word lying on it
// like the poster this page borrows from. The page behind shows through.
function Floor({ x, z, dark }) {
  const draw = useMemo(
    () => (ctx, w, h) => {
      // tinted, not black: colours come from the hero's theme variables
      const css = getComputedStyle(document.documentElement);
      const g = ctx.createLinearGradient(w * 0.15, 0, w * 0.85, h);
      g.addColorStop(0, css.getPropertyValue("--ship-a").trim() || "#aebff2");
      g.addColorStop(1, css.getPropertyValue("--ship-b").trim() || "#efc6d2");
      ctx.fillStyle = g;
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

function Scene({ progress, hoverRef }) {
  const { size, camera } = useThree();
  const dark = useTheme() === "dark";
  const aspect = size.width / size.height;
  const layout = useMemo(() => layoutFor(aspect), [aspect]);
  const timeline = useMemo(() => makeTimeline(layout), [layout]);
  const blockRefs = useRef([]);
  // every block on the table, so the fingers can rest on them rather than pass through
  const boxes = useMemo(
    () => [
      ...BLOCK_NAMES.map(() => ({ x: 0, y: -9, z: 0, ry: 0, h: 0.5 })),
      ...SPARE.map((s) => ({ x: layout.home.x + s.dx, y: 0.5, z: layout.home.z + s.dz, ry: s.ry, h: 0.5 })),
    ],
    [layout],
  );
  const handState = useRef({ p: 0, hand: { x: 0, y: 5, z: 0, curl: 0 }, boxes });
  handState.current.boxes = boxes;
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
      g.rotation.y = b.ry + (hovering ? Math.sin(now / 600) * 0.07 : 0);
      boxes[i].x = b.x;
      boxes[i].y = b.y + lifts.current[i] + bob;
      boxes[i].z = b.z;
      boxes[i].ry = b.ry;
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
      {/* soft contact shadow where things touch the table, so nothing floats */}
      <ContactShadows position={[0, 0.006, 0.4]} scale={[22, 14]} resolution={1024} blur={2.2} far={1.6} opacity={dark ? 0.7 : 0.55} color="#0b0b0c" frames={Infinity} />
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
