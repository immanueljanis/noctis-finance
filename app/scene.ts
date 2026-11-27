import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export type Anchor = "hud" | "kyc" | "proof" | "gas" | "nullifier";
export type ScreenPoint = { x: number; y: number };

export interface IslandScene {
  /** Moves the camera along the fly-in path (vp 0..1), animates the props and renders one frame. */
  update(vp: number, sx: number, sy: number, t: number): void;
  /** Screen position (CSS px) of a named point in the world, for DOM labels that sit on the scene. */
  project(anchor: Anchor): ScreenPoint;
  resize(): void;
  dispose(): void;
}

const GOLD = new THREE.Color("#d9a940");
const INLAY = new THREE.Color("#a87a26");
const CRESCENT = "M20 9.2A7.5 7.5 0 1 0 20 22.8A9 9 0 0 1 20 9.2Z";
const OBELISK = new THREE.Vector3(0.7, 0, -1.4);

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
 * A floating rock: an icosphere with a flattened travertine plateau and a tapered, rugged underside.
 * Each face gets one colour (the geometry is non-indexed, three vertices per face), so the plateau rim stays a crisp edge
 * instead of a blended band; the underside reads as ochre and umber strata, darker with depth.
 */
function rockGeometry(seed: number, detail: number) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(p.count * 3);
  const onTop = new Uint8Array(p.count);
  const top = new THREE.Color("#ddd2bb");
  const side = new THREE.Color("#c99a62");
  const deep = new THREE.Color("#7a5238");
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
    onTop[i] = plateau ? 1 : 0;
  }
  for (let f = 0; f < p.count; f += 3) {
    const x = (p.getX(f) + p.getX(f + 1) + p.getX(f + 2)) / 3;
    const y = (p.getY(f) + p.getY(f + 1) + p.getY(f + 2)) / 3;
    const z = (p.getZ(f) + p.getZ(f + 1) + p.getZ(f + 2)) / 3;
    if (onTop[f] & onTop[f + 1] & onTop[f + 2]) c.copy(top);
    else c.copy(side).lerp(deep, Math.min(1, Math.max(0, -y / 2.4))).multiplyScalar(0.9 + 0.12 * Math.sin(y * 13 + seed));
    const j = 0.93 + ((Math.sin(x * 91.7 + z * 47.3 + seed) + 1) / 2) * 0.14;
    for (let k = 0; k < 3; k++) colors.set([c.r * j, c.g * j, c.b * j], (f + k) * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/** A struck coin face: metal gradient, two rims and the Noctis crescent, so gold reads as a florin. */
function coinTexture(light: string, dark: string) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const g = cv.getContext("2d")!;
  const grd = g.createRadialGradient(96, 88, 8, 128, 128, 150);
  grd.addColorStop(0, light);
  grd.addColorStop(1, dark);
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "rgba(70,46,12,.35)";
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
  g.fillStyle = "rgba(70,46,12,.45)";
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

/** A fresco cumulus: soft white puffs over a cooler shadow layer offset downward, which gives the cloud a lit top and a shaded belly. */
function cloudTexture(seed: number) {
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 256;
  const g = cv.getContext("2d")!;
  const r = rng(seed);
  const puffs = Array.from({ length: 16 }, () => {
    const x = 100 + r() * 312;
    const y = 160 - Math.sin(((x - 100) / 312) * Math.PI) * (20 + r() * 36);
    return [x, y, 34 + r() * 40] as const;
  });
  const puff = (x: number, y: number, rad: number, rgb: string, a: number) => {
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, `rgba(${rgb},${a})`);
    grd.addColorStop(0.55, `rgba(${rgb},${a * 0.7})`);
    grd.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grd;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  };
  for (const [x, y, rad] of puffs) puff(x, y + 16, rad * 1.05, "188,198,218", 0.5);
  for (const [x, y, rad] of puffs) puff(x, y, rad, "255,252,244", 0.8);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

type Floater = { obj: THREE.Object3D; base: THREE.Vector3; ph: number; amp: number; spin: number; tilt: number };

export function createIslandScene(canvas: HTMLCanvasElement): IslandScene {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog("#bccfe4", 20, 72);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  scene.add(new THREE.HemisphereLight("#d4e3f6", "#a5795a", 1.9));
  const sun = new THREE.DirectionalLight("#fff0d4", 3);
  sun.position.set(-7, 11, 6);
  scene.add(sun);
  const fill = new THREE.DirectionalLight("#b4c9ec", 0.8);
  fill.position.set(6, -3, 10);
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

  const marble = new THREE.MeshStandardMaterial({ color: "#f2ede4", roughness: 0.4, metalness: 0, flatShading: true, envMap: env, envMapIntensity: 0.45 });
  const goldMetal = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.27, envMap: env, envMapIntensity: 1.25 });

  const obelisk = new THREE.Group();
  const oBase = groundY(OBELISK.x, OBELISK.z);
  obelisk.position.set(OBELISK.x, oBase, OBELISK.z);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.14, 0.64), marble);
  plinth.position.y = 0.07;
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.035, 0.4), goldMetal);
  band.position.y = 0.16;
  const shaftGeo = new THREE.CylinderGeometry(0.17, 0.26, 1.72, 4, 1);
  shaftGeo.rotateY(Math.PI / 4);
  const shaft = new THREE.Mesh(shaftGeo, marble);
  shaft.position.y = 1.0;
  const capGeo = new THREE.ConeGeometry(0.17, 0.2, 4);
  capGeo.rotateY(Math.PI / 4);
  const cap = new THREE.Mesh(capGeo, goldMetal);
  cap.position.y = 1.96;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 24, 16), goldMetal);
  orb.position.y = 2.12;
  obelisk.add(plinth, band, shaft, cap, orb);
  const glowTex = glowTexture();
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color: "#ffd889", blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.75 }),
  );
  glow.position.y = 2.12;
  glow.scale.setScalar(0.9);
  obelisk.add(glow);
  const halo1 = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.013, 10, 160), goldMetal);
  halo1.position.y = 1.25;
  const halo2 = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.009, 10, 160), goldMetal);
  halo2.position.y = 1.15;
  obelisk.add(halo1, halo2);
  const lamp = new THREE.PointLight("#ffd27a", 2.4, 6, 2);
  lamp.position.y = 2.15;
  obelisk.add(lamp);
  scene.add(obelisk);

  const rings: THREE.Mesh[] = [];
  for (const [r, o] of [
    [1.6, 0.75],
    [2.4, 0.5],
    [3.3, 0.32],
  ] as const) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.014, r + 0.014, 180),
      new THREE.MeshBasicMaterial({ color: INLAY, transparent: true, opacity: o, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(OBELISK.x, oBase + 0.14, OBELISK.z);
    ring.userData.o = o;
    scene.add(ring);
    rings.push(ring);
  }

  const florin = coinTexture("#fff3c8", "#c48f2c");
  const grosso = coinTexture("#ffffff", "#b3b8c0");
  const goldEdge = new THREE.MeshStandardMaterial({ color: "#d6a443", metalness: 0.9, roughness: 0.3, envMap: env });
  const silverEdge = new THREE.MeshStandardMaterial({ color: "#d3d7de", metalness: 0.9, roughness: 0.3, envMap: env });
  const faceMat = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, metalness: 0.6, roughness: 0.34, envMap: env, envMapIntensity: 1 });
  const goldFace = faceMat(florin);
  const silverFace = faceMat(grosso);
  const coinGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.07, 64);
  coinGeo.rotateX(Math.PI / 2);
  const flatCoinGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.05, 40);
  const coin = (g: boolean) => new THREE.Mesh(coinGeo, g ? [goldEdge, goldFace, goldFace] : [silverEdge, silverFace, silverFace]);

  const floaters: Floater[] = [];
  const float = (obj: THREE.Object3D, base: THREE.Vector3, amp: number, spin: number, tilt: number, ph: number) => {
    obj.position.copy(base);
    scene.add(obj);
    floaters.push({ obj, base, ph, amp, spin, tilt });
    return obj;
  };

  const rand = rng(42);
  const coinSpots: [number, number, number, number, boolean][] = [
    [-6.8, 2.6, -2, 0.95, true],
    [7.0, 1.0, -1, 1.1, true],
    [-6.4, 0.0, 2.5, 0.6, false],
    [5.6, 4.3, -4, 0.6, true],
    [-10.5, 1.2, -9, 0.8, true],
    [10.5, -1.5, -8, 0.9, false],
    [2.8, 6.0, -11, 0.55, true],
    [-3.6, 2.6, 9.5, 0.42, true],
    [3.4, 2.2, 10.5, 0.4, false],
  ];
  for (const [x, y, z, s, g] of coinSpots) {
    const m = coin(g);
    m.scale.setScalar(s);
    float(m, new THREE.Vector3(x, y, z), 0.18, 0.25 + rand() * 0.3, (rand() - 0.5) * 0.9, rand() * 6.28);
  }
  const gasCoin = coin(true);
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
      const c = new THREE.Mesh(flatCoinGeo, [goldEdge, goldFace, goldFace]);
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

  const cloudTex = [cloudTexture(3), cloudTexture(11), cloudTexture(29)];
  const cloudSpots: [number, number, number, number][] = [
    [-7.5, -3.0, 3.5, 9],
    [7.0, -3.6, 2.5, 10],
    [0.5, -7.6, 5, 13],
    [-11, -1.6, -8, 9],
    [12, -2.0, -11, 10],
    [-3, -7, -12, 14],
    [-21, -4, -30, 18],
    [23, -5, -34, 19],
    [3, -10, -24, 22],
  ];
  cloudSpots.forEach(([x, y, z, s], i) => {
    const cloud = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex[i % 3], transparent: true, depthWrite: false, opacity: 0.96 }));
    cloud.scale.set(s, s * 0.5, 1);
    float(cloud, new THREE.Vector3(x, y, z), 0.01 * s, 0, 0, rand() * 6.28);
  });

  const moteCount = 220;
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
    new THREE.PointsMaterial({ size: 0.06, map: glowTex, color: GOLD, transparent: true, opacity: 0.85, depthWrite: false }),
  );
  scene.add(moteField);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 220);
  const posCurve = new THREE.CatmullRomCurve3(CAMERA_PATH.map((v) => new THREE.Vector3(...v)), false, "centripetal");
  const tgtCurve = new THREE.CatmullRomCurve3(TARGET_PATH.map((v) => new THREE.Vector3(...v)), false, "centripetal");

  scene.updateMatrixWorld();
  const anchors: Record<Anchor, THREE.Object3D | THREE.Vector3> = {
    hud: new THREE.Vector3(1.6, -1.6, 3.6),
    kyc: new THREE.Vector3(2.1, groundY(2.1, -0.6) + 0.34, -0.6),
    proof: orb,
    gas: gasCoin,
    nullifier: new THREE.Vector3(OBELISK.x - 1.1, oBase + 0.14, OBELISK.z + 1.15),
  };

  const tmp = new THREE.Vector3();
  const tgt = new THREE.Vector3();
  let W = 1;
  let H = 1;

  const resize = () => {
    W = canvas.clientWidth || innerWidth;
    H = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(W, H, false);
    const aspect = W / H;
    camera.aspect = aspect;
    camera.fov = aspect >= 1.25 ? 35 : Math.min(64, (35 * 1.25) / aspect);
    camera.updateProjectionMatrix();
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
      glow.scale.setScalar(0.9 + Math.sin(t * 2.2) * 0.1);
      for (const [i, r] of rings.entries()) {
        (r.material as THREE.MeshBasicMaterial).opacity = r.userData.o * (0.8 + 0.2 * Math.sin(t * 1.4 - i));
      }
      moteField.rotation.y = t * 0.02;

      renderer.render(scene, camera);
    },
    project(a) {
      const at = anchors[a];
      if (at instanceof THREE.Object3D) at.getWorldPosition(tmp);
      else tmp.copy(at);
      tmp.project(camera);
      return { x: ((tmp.x + 1) / 2) * W, y: ((1 - tmp.y) / 2) * H };
    },
    resize,
    dispose() {
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Sprite) {
          o.geometry.dispose();
          for (const m of [o.material].flat()) m.dispose();
        }
      });
      for (const tex of [florin, grosso, glowTex, env, ...cloudTex]) tex.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
