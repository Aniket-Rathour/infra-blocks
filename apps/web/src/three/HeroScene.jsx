import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, MeshTransmissionMaterial } from "@react-three/drei";
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { simplex3 } from "../lib/noise.js";

const PAPER = "#f3f3f0";
const WORD = "BLOCKS";

// The huge word, drawn to a texture so it lives inside the scene. The glass
// crystal sits in front of it and bends it, exactly like looking through ice.
function Word({ pointer }) {
  const { viewport, camera } = useThree();
  const meshRef = useRef();
  const z = -1.6;

  const { texture, canvas } = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 2400;
    c.height = 760;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return { texture: t, canvas: c };
  }, []);

  useEffect(() => {
    let alive = true;
    const draw = () => {
      if (!alive) return;
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#1c1c1f";
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "center";
      let size = 600;
      ctx.font = `400 ${size}px Michroma, "Arial Black", sans-serif`;
      const w = ctx.measureText(WORD).width;
      size = Math.floor(size * Math.min(1, (canvas.width * 0.96) / w));
      ctx.font = `400 ${size}px Michroma, "Arial Black", sans-serif`;
      ctx.fillText(WORD, canvas.width / 2, canvas.height * 0.78);
      texture.needsUpdate = true;
    };
    draw();
    if (document.fonts && document.fonts.load) {
      document.fonts.load("400 200px Michroma").then(draw).catch(() => {});
      document.fonts.ready.then(draw).catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [canvas, texture]);

  const vp = viewport.getCurrentViewport(camera, [0, 0, z]);
  const width = vp.width * 0.9;
  const height = width * (canvas.height / canvas.width);

  useFrame(() => {
    if (!meshRef.current) return;
    meshRef.current.position.x = THREE.MathUtils.lerp(meshRef.current.position.x, -pointer.current.nx * 0.18, 0.05);
  });

  return (
    <mesh ref={meshRef} position={[0, vp.height * 0.07, z]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} transparent toneMapped={false} />
    </mesh>
  );
}

// An ice-like blob whose surface keeps flowing. Displacement runs on the CPU so
// the transmission material gets proper smooth normals every frame.
function Crystal({ pointer, onMorph }) {
  const groupRef = useRef();
  const geoRef = useRef();
  const base = useRef(null);

  const geometry = useMemo(() => {
    let g = new THREE.IcosahedronGeometry(1, 34);
    g.deleteAttribute("normal");
    g.deleteAttribute("uv");
    g = mergeVertices(g, 1e-4);
    base.current = Float32Array.from(g.attributes.position.array);
    return g;
  }, []);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const pos = geometry.attributes.position;
    const a = pos.array;
    const b = base.current;
    for (let i = 0; i < a.length; i += 3) {
      const x = b[i];
      const y = b[i + 1];
      const z = b[i + 2];
      const n1 = simplex3(x * 1.25 + t * 0.2, y * 1.25 - t * 0.14, z * 1.25 + t * 0.1);
      const n2 = simplex3(x * 2.6 - t * 0.27, y * 2.6 + t * 0.2, z * 2.6 + 7.3);
      const n3 = simplex3(x * 5.4 + t * 0.35, y * 5.4 - t * 0.3, z * 5.4 + 13.1);
      const ridge = 1 - Math.abs(simplex3(x * 1.9 - t * 0.18, y * 1.9 + 3.1, z * 1.9 + t * 0.15));
      const d = 0.2 * n1 + 0.1 * n2 + 0.04 * n3 + 0.1 * ridge * ridge;
      const r = 1 + d;
      a[i] = x * r;
      a[i + 1] = y * r * 1.06;
      a[i + 2] = z * r;
    }
    pos.needsUpdate = true;
    geometry.computeVertexNormals();

    const g = groupRef.current;
    if (g) {
      const tx = pointer.current.ny * 0.35;
      const ty = pointer.current.nx * 0.6 + t * 0.12;
      g.rotation.x += (tx - g.rotation.x) * Math.min(1, delta * 2.2);
      g.rotation.y += (ty - g.rotation.y) * Math.min(1, delta * 2.2);
      g.position.y = 0.04 + Math.sin(t * 0.7) * 0.05;
    }
    if (onMorph) onMorph(t);
  });

  return (
    <group ref={groupRef}>
      <mesh geometry={geometry} ref={geoRef}>
        <MeshTransmissionMaterial
          backside
          backsideThickness={0.8}
          samples={6}
          resolution={640}
          transmission={1}
          thickness={1.25}
          roughness={0.035}
          chromaticAberration={0.55}
          anisotropicBlur={0.22}
          distortion={0.6}
          distortionScale={0.75}
          temporalDistortion={0.14}
          ior={1.38}
          color="#ffffff"
          attenuationColor="#eef3ff"
          attenuationDistance={5}
          envMapIntensity={1.5}
        />
      </mesh>
    </group>
  );
}

// Loose ice fragments circling the main form.
function Shards() {
  const refs = useRef([]);
  const shards = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => ({
        r: 1.55 + (i % 3) * 0.42,
        speed: 0.12 + (i % 4) * 0.045,
        phase: (i / 7) * Math.PI * 2,
        tilt: (i % 2 ? 1 : -1) * (0.25 + i * 0.07),
        size: 0.07 + ((i * 37) % 11) * 0.011,
        spin: 0.3 + (i % 5) * 0.2,
      })),
    [],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    shards.forEach((s, i) => {
      const m = refs.current[i];
      if (!m) return;
      const a = s.phase + t * s.speed;
      m.position.set(Math.cos(a) * s.r, Math.sin(a * 1.3 + s.phase) * 0.55 * s.tilt, Math.sin(a) * s.r * 0.5);
      m.rotation.x = t * s.spin;
      m.rotation.y = t * s.spin * 0.7;
    });
  });
  return (
    <group>
      {shards.map((s, i) => (
        <mesh key={i} ref={(el) => (refs.current[i] = el)} scale={s.size / 0.1}>
          <icosahedronGeometry args={[0.1, 0]} />
          <meshPhysicalMaterial
            transmission={1}
            thickness={0.6}
            roughness={0.03}
            ior={1.35}
            color="#ffffff"
            envMapIntensity={1.6}
            clearcoat={1}
          />
        </mesh>
      ))}
    </group>
  );
}

// A brushed metal pedestal with copper bands, and black cables rising into the crystal.
function Pedestal() {
  const cables = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      const startR = 0.34 + (i % 3) * 0.06;
      const start = new THREE.Vector3(Math.cos(a) * startR, -1.62, Math.sin(a) * startR);
      const mid1 = new THREE.Vector3(Math.cos(a + 0.35) * 0.62, -1.3, Math.sin(a + 0.35) * 0.62);
      const mid2 = new THREE.Vector3(Math.cos(a + 0.2) * 0.46, -1.02, Math.sin(a + 0.2) * 0.46);
      const end = new THREE.Vector3(Math.cos(a + 0.1) * 0.3, -0.76, Math.sin(a + 0.1) * 0.3);
      return new THREE.CatmullRomCurve3([start, mid1, mid2, end]);
    });
  }, []);
  const ref = useRef();
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.y = Math.sin(clock.elapsedTime * 0.35) * 0.12;
  });
  return (
    <group position={[0, -0.05, 0]}>
      <mesh position={[0, -2.55, 0]}>
        <cylinderGeometry args={[0.9, 1.02, 1.9, 96, 1]} />
        <meshStandardMaterial color="#c7cacf" metalness={1} roughness={0.2} envMapIntensity={1.4} />
      </mesh>
      <mesh position={[0, -1.6, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.84, 0.07, 24, 96]} />
        <meshStandardMaterial color="#d9a36a" metalness={1} roughness={0.28} envMapIntensity={1.6} />
      </mesh>
      <mesh position={[0, -1.601, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.78, 64]} />
        <meshStandardMaterial color="#17171a" metalness={0.4} roughness={0.55} />
      </mesh>
      <mesh position={[0, -2.15, 0]}>
        <cylinderGeometry args={[0.93, 0.93, 0.07, 96]} />
        <meshStandardMaterial color="#d9a36a" metalness={1} roughness={0.3} envMapIntensity={1.5} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.88, -2.58, 0.18]} rotation={[0, 0, 0]}>
          <boxGeometry args={[0.06, 0.8, 0.16]} />
          <meshStandardMaterial color="#d9a36a" metalness={1} roughness={0.3} envMapIntensity={1.4} />
        </mesh>
      ))}
      <group ref={ref}>
        {cables.map((c, i) => (
          <mesh key={i}>
            <tubeGeometry args={[c, 64, 0.03, 10, false]} />
            <meshPhysicalMaterial color="#0f0f12" roughness={0.18} metalness={0.2} clearcoat={1} clearcoatRoughness={0.1} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Rig({ pointer, onMorph }) {
  const { viewport, camera, size } = useThree();
  const vp = viewport.getCurrentViewport(camera, [0, 0, 0]);
  // On a wide screen the crystal is about a quarter of the height; on a phone
  // it is limited by the width.
  const narrow = size.width < 700;
  const s = narrow ? Math.min(vp.height * 0.14, vp.width * 0.17) : Math.min(vp.height * 0.172, vp.width * 0.24);
  return (
    <group position={[0, narrow ? vp.height * 0.035 : -vp.height * 0.02, 0]} scale={s}>
      <Crystal pointer={pointer} onMorph={onMorph} />
      <Shards />
      <Pedestal />
    </group>
  );
}

export default function HeroScene({ pointer, onMorph, active = true }) {
  return (
    <Canvas
      className="hero-canvas"
      dpr={[1, 1.75]}
      frameloop={active ? "always" : "never"}
      camera={{ position: [0, 0, 8], fov: 32 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      flat
    >
      <color attach="background" args={[PAPER]} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 4]} intensity={1.3} />
      <Suspense fallback={null}>
        <Environment resolution={256}>
          <Lightformer form="rect" intensity={4.2} position={[0, 5, 2]} scale={[12, 3, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={2.4} position={[-6, 1, 2]} scale={[2.5, 8, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={2.4} position={[6, 0, 3]} scale={[2.5, 8, 1]} color="#f4f8ff" />
          <Lightformer form="ring" intensity={1.6} position={[0, 0, -6]} scale={9} color="#ffffff" />
          <Lightformer form="rect" intensity={1.2} position={[0, -5, 3]} scale={[10, 2, 1]} color="#fff4e6" />
        </Environment>
        <Word pointer={pointer} />
        <Rig pointer={pointer} onMorph={onMorph} />
      </Suspense>
    </Canvas>
  );
}
