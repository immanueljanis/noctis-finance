import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export type Anchor = "hud" | "crown" | "kyc" | "proof" | "gas" | "nullifier";
export type ScreenPoint = { x: number; y: number; front: boolean };

export interface NightScene {
  /** Moves the camera along the fly-in path (vp 0..1), animates the props and renders one frame. */
  update(vp: number, sx: number, sy: number, t: number): void;
  /** Screen position (CSS px) of a named point in the world, for DOM labels that sit on the scene. */
  project(anchor: Anchor): ScreenPoint;
  /** Screen y just above the monolith's beacon from the opening camera; the hero headline rests on it. */
  heroLineY(): number;
  resize(): void;
  dispose(): void;
}

const LUME = new THREE.Color("#e9f27c");
const CRESCENT = "M20 9.2A7.5 7.5 0 1 0 20 22.8A9 9 0 0 1 20 9.2Z";
const MONOLITH = new THREE.Vector3(0.7, 0, -1.4);

const CAMERA_PATH = [
  [0, 2.8, 17],
  [0.8, 7.2, 9.5],
  [0.6, 4.4, 6.6],
  [0.0, 2.2, 5.4],
  [-0.6, 1.35, 4.6],
];
const TARGET_PATH = [
  [0, 0.6, 0],
  [0, -0.6, -1],
  [0.3, 0.4, -2],
  [0.4, 0.9, -1.8],
  [0.45, 1.0, -2.2],
];

/** Seeded PRNG (mulberry32) so the island has the same shape on every load. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cheap layered sine noise; a pure function of position, so duplicated vertices move together. */
function bumps(x: number, y: number, z: number, s: number) {
  return (
    Math.sin(x * 2.3 + s) * Math.sin(y * 3.1 + s * 1.7) * Math.sin(z * 2.7 + s * 0.6) * 0.6 +
    Math.sin(x * 6.1 + s * 2.1) * Math.sin(z * 5.3 + s) * 0.25 +
    Math.sin(y * 8.7 + x * 4.1 + s * 0.3) * 0.15
  );
}

/**
 * A floating rock: an icosphere with a flattened top plateau and a tapered, rugged underside.
 * Vertex colours shade the plateau slate-blue and darken the underside with depth.
 */
function rockGeometry(seed: number, detail: number) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(p.count * 3);
  const top = new THREE.Color("#33406a");
  const side = new THREE.Color("#2a2f4c");
  const deep = new THREE.Color("#14172a");
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    let z = p.getZ(i);
    const n = bumps(x, y, z, seed);
    const plateau = y > 0.3;
    if (plateau) {
      y = 0.3 + (y - 0.3) * 0.05 + n * 0.01;
    } else {
      const lobes = Math.sin(Math.atan2(z, x) * 3 + seed) * 0.1 + Math.sin(Math.atan2(z, x) * 5 + seed * 2) * 0.06;
      if (y < 0) {
        const d = -y;
        y = -d * 2.1 - d * d * 0.8;
        const s = Math.max(0.1, 1 - d * d * 0.85 - d * 0.18);
        x *= s;
        z *= s;
      }
      const r = 1 + n * 0.26 + lobes * Math.min(1, (0.3 - y) * 2);
      x *= r;
      z *= r;
      y += n * 0.12;
    }
    p.setXYZ(i, x, y, z);
    if (plateau) c.copy(top);
    else c.copy(side).lerp(deep, Math.min(1, Math.max(0, -y / 2.6)));
    const j = 0.92 + ((Math.sin(x * 91.7 + z * 47.3 + seed) + 1) / 2) * 0.16;
    colors.set([c.r * j, c.g * j, c.b * j], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

function coinTexture(tint: string) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const g = cv.getContext("2d")!;
  const grd = g.createRadialGradient(96, 88, 8, 128, 128, 150);
  grd.addColorStop(0, "#ffffff");
  grd.addColorStop(1, tint);
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "rgba(12,16,34,.32)";
  g.lineWidth = 7;
  g.beginPath();
  g.arc(128, 128, 112, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 2;
  g.beginPath();
  g.arc(128, 128, 94, 0, Math.PI * 2);
  g.stroke();
  g.save();
  g.translate(128, 128);
  g.scale(5, 5);
  g.translate(-14.5, -16);
  g.fillStyle = "rgba(12,16,34,.5)";
  g.fill(new Path2D(CRESCENT));
  g.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function glowTexture() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d")!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.25, "rgba(255,255,255,.45)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}

type Floater = { obj: THREE.Object3D; base: THREE.Vector3; ph: number; amp: number; spin: number; tilt: number };

export function createNightScene(canvas: HTMLCanvasElement): NightScene {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog("#1c2250", 18, 58);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  scene.add(new THREE.HemisphereLight("#5a67c0", "#1a1d3c", 1.5));
  const moon = new THREE.DirectionalLight("#e4eaff", 3);
  moon.position.set(9, 10, -5);
  scene.add(moon);
  const fill = new THREE.DirectionalLight("#7f8be6", 1.1);
  fill.position.set(-5, -2, 12);
  scene.add(fill);

  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 });
  const island = new THREE.Mesh(rockGeometry(1.3, 7), rockMat);
  island.scale.set(4.6, 3.2, 4.6);
  island.position.y = -1;
  scene.add(island);
  island.updateMatrixWorld();

  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const groundY = (x: number, z: number) => {
    ray.set(new THREE.Vector3(x, 10, z), down);
    return ray.intersectObject(island)[0]?.point.y ?? 0;
  };

  const lume = (opacity = 1) =>
    new THREE.MeshBasicMaterial({ color: LUME, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

  const mono = new THREE.Group();
  const mBase = groundY(MONOLITH.x, MONOLITH.z);
  mono.position.set(MONOLITH.x, mBase, MONOLITH.z);
  const obsidian = new THREE.MeshStandardMaterial({ color: "#0b0d1a", metalness: 0.75, roughness: 0.2, envMap: env, envMapIntensity: 0.9 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.9, 0.36), obsidian);
  slab.position.y = 0.95;
  mono.add(slab);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.55, 0.01), lume(0.95));
  strip.position.set(0, 0.95, 0.186);
  mono.add(strip);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), lume());
  beacon.position.y = 2.08;
  mono.add(beacon);
  const glowTex = glowTexture();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: LUME, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.position.y = 2.08;
  glow.scale.setScalar(1.1);
  mono.add(glow);
  const halo1 = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.011, 8, 160), lume(0.85));
  halo1.position.y = 1.25;
  const halo2 = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.007, 8, 160), lume(0.4));
  halo2.position.y = 1.15;
  mono.add(halo1, halo2);
  const lamp = new THREE.PointLight(LUME, 7, 7, 2);
  lamp.position.y = 2.1;
  mono.add(lamp);
  scene.add(mono);

  const rings: THREE.Mesh[] = [];
  for (const [r, o] of [
    [1.6, 0.5],
    [2.4, 0.3],
    [3.3, 0.18],
  ] as const) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.012, r + 0.012, 180), lume(o));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(MONOLITH.x, mBase + 0.14, MONOLITH.z);
    ring.userData.o = o;
    scene.add(ring);
    rings.push(ring);
  }

  const silver = coinTexture("#9ea4bf");
  const gold = coinTexture("#c9cf6a");
  const edgeMat = new THREE.MeshStandardMaterial({ color: "#c7cbe0", metalness: 0.9, roughness: 0.3, envMap: env });
  const faceMat = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, metalness: 0.85, roughness: 0.32, envMap: env, envMapIntensity: 1.1 });
  const silverFace = faceMat(silver);
  const goldFace = faceMat(gold);
  const coinGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.07, 64);
  coinGeo.rotateX(Math.PI / 2);
  const flatCoinGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.05, 40);
  const coin = (face: THREE.Material) => new THREE.Mesh(coinGeo, [edgeMat, face, face]);

  const floaters: Floater[] = [];
  const float = (obj: THREE.Object3D, base: THREE.Vector3, amp: number, spin: number, tilt: number, ph: number) => {
    obj.position.copy(base);
    scene.add(obj);
    floaters.push({ obj, base, ph, amp, spin, tilt });
    return obj;
  };

  const rand = rng(42);
  const coinSpots: [number, number, number, number, boolean][] = [
    [-6.8, 2.6, -2, 0.95, false],
    [7.0, 1.0, -1, 1.1, true],
    [-6.4, 0.0, 2.5, 0.6, false],
    [5.6, 4.3, -4, 0.6, false],
    [-10.5, 1.2, -9, 0.8, true],
    [10.5, -1.5, -8, 0.9, false],
    [2.8, 6.0, -11, 0.55, false],
    [-3.6, 2.6, 9.5, 0.42, false],
    [3.4, 2.2, 10.5, 0.4, true],
  ];
  for (const [x, y, z, s, g] of coinSpots) {
    const m = coin(g ? goldFace : silverFace);
    m.scale.setScalar(s);
    float(m, new THREE.Vector3(x, y, z), 0.18, 0.25 + rand() * 0.3, (rand() - 0.5) * 0.9, rand() * 6.28);
  }
  const gasCoin = coin(goldFace);
  gasCoin.scale.setScalar(0.32);
  float(gasCoin, new THREE.Vector3(2.3, 1.7, -2.6), 0.08, 0.5, 0.2, 1.2);

  for (const [x, z, h] of [
    [-1.3, -0.3, 4],
    [2.1, -0.6, 6],
    [-0.5, -2.9, 3],
    [2.7, -2.6, 5],
    [-2.4, -1.8, 2],
  ]) {
    const y0 = groundY(x, z);
    for (let i = 0; i < h; i++) {
      const c = new THREE.Mesh(flatCoinGeo, [edgeMat, i === h - 1 ? goldFace : silverFace, silverFace]);
      c.position.set(x + (rand() - 0.5) * 0.04, y0 + 0.025 + i * 0.052, z + (rand() - 0.5) * 0.04);
      c.rotation.y = rand() * 6.28;
      scene.add(c);
    }
  }

  const rockSpots: [number, number, number, number][] = [
    [-8.5, 0.2, -5, 0.42],
    [8.6, -2.6, 0.5, 0.32],
    [-16, 2, -24, 1.1],
    [18, -1, -28, 1.3],
    [-24, -5, -38, 1.6],
    [10, -9, -40, 0.9],
    [-5, -12, -46, 0.8],
    [28, 3, -50, 1.7],
  ];
  rockSpots.forEach(([x, y, z, s], i) => {
    const r = new THREE.Mesh(rockGeometry(3.1 + i * 1.7, 3), rockMat);
    r.scale.set(s * 1.4, s, s * 1.4);
    float(r, new THREE.Vector3(x, y, z), 0.12 * s, 0.03, 0, rand() * 6.28);
  });

  const moteCount = 260;
  const motes = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = 2 + rand() * 9;
    motes.set([Math.cos(a) * r, -2 + rand() * 7, Math.sin(a) * r - 1], i * 3);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motes, 3));
  const moteField = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({ size: 0.07, map: glowTex, color: LUME, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  scene.add(moteField);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 220);
  const heroCam = camera.clone();
  const posCurve = new THREE.CatmullRomCurve3(CAMERA_PATH.map((v) => new THREE.Vector3(...v)), false, "centripetal");
  const tgtCurve = new THREE.CatmullRomCurve3(TARGET_PATH.map((v) => new THREE.Vector3(...v)), false, "centripetal");
  heroCam.position.copy(posCurve.getPoint(0));
  heroCam.lookAt(tgtCurve.getPoint(0));

  scene.updateMatrixWorld();
  const anchors: Record<Anchor, THREE.Object3D | THREE.Vector3> = {
    hud: new THREE.Vector3(1.6, -1.6, 3.6),
    crown: beacon.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.5, 0)),
    kyc: new THREE.Vector3(2.1, groundY(2.1, -0.6) + 0.34, -0.6),
    proof: beacon,
    gas: gasCoin,
    nullifier: new THREE.Vector3(MONOLITH.x - 1.1, mBase + 0.14, MONOLITH.z + 1.15),
  };

  const tmp = new THREE.Vector3();
  const tgt = new THREE.Vector3();
  let W = 1;
  let H = 1;

  const toScreen = (cam: THREE.Camera, a: THREE.Object3D | THREE.Vector3): ScreenPoint => {
    if (a instanceof THREE.Object3D) a.getWorldPosition(tmp);
    else tmp.copy(a);
    tmp.project(cam);
    return { x: ((tmp.x + 1) / 2) * W, y: ((1 - tmp.y) / 2) * H, front: tmp.z < 1 };
  };

  const resize = () => {
    W = canvas.clientWidth || innerWidth;
    H = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(W, H, false);
    const aspect = W / H;
    const fov = aspect >= 1.25 ? 35 : Math.min(64, (35 * 1.25) / aspect);
    for (const cam of [camera, heroCam]) {
      cam.aspect = aspect;
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    heroCam.updateMatrixWorld();
  };
  resize();

  return {
    update(vp, sx, sy, t) {
      posCurve.getPoint(vp, camera.position);
      tgtCurve.getPoint(vp, tgt);
      camera.position.x += sx * 0.6 * (1 - vp * 0.7);
      camera.position.y -= sy * 0.35 * (1 - vp * 0.7);
      camera.lookAt(tgt);

      for (const f of floaters) {
        f.obj.position.y = f.base.y + Math.sin(t * 0.8 + f.ph) * f.amp;
        f.obj.rotation.y = f.ph + t * f.spin;
        f.obj.rotation.x = f.tilt + Math.sin(t * 0.5 + f.ph) * 0.15;
      }
      halo1.rotation.set(Math.PI / 2 + Math.sin(t * 0.4) * 0.25, t * 0.3, 0);
      halo2.rotation.set(Math.PI / 2 + Math.cos(t * 0.3) * 0.35, -t * 0.22, 0.3);
      glow.scale.setScalar(1 + Math.sin(t * 2.2) * 0.12);
      for (const [i, r] of rings.entries()) {
        (r.material as THREE.MeshBasicMaterial).opacity = r.userData.o * (0.75 + 0.25 * Math.sin(t * 1.4 - i));
      }
      moteField.rotation.y = t * 0.02;

      renderer.render(scene, camera);
    },
    project: (a) => toScreen(camera, anchors[a]),
    heroLineY: () => toScreen(heroCam, anchors.crown).y,
    resize,
    dispose() {
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Sprite) {
          o.geometry.dispose();
          for (const m of [o.material].flat()) m.dispose();
        }
      });
      for (const tex of [silver, gold, glowTex, env]) tex.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
