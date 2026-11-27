"use client";

import { useEffect } from "react";
import type { Anchor, NightScene } from "./scene";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const HOTSPOT_ANCHORS: Anchor[] = ["kyc", "proof", "gas", "nullifier"];

/** Mounts the scroll story: loads the 3D scene lazily so the copy paints first, and tears it all down on unmount. */
export default function Story() {
  useEffect(() => {
    let stop = () => {};
    let cancelled = false;
    import("./scene").then(({ createNightScene }) => {
      if (!cancelled) stop = start(createNightScene);
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, []);
  return null;
}

/**
 * One rAF loop drives every beat from a smoothed scroll progress `sp` (0..1 over #story):
 * hero 0-0.1, camera fly-in 0.05-0.7, vision 0.16-0.42, accounting 0.45-0.68, station 0.72-0.92.
 */
function start(create: (c: HTMLCanvasElement) => NightScene) {
  const q = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T;
  const qa = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));

  const story = q("#story");
  const canvas = q<HTMLCanvasElement>("#cv");
  let scene: NightScene | null = null;
  try {
    scene = create(canvas);
  } catch {
    canvas.style.display = "none";
  }

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nav = q("#nav");
  const sky = q(".sky");
  const L = [0, 1, 2, 3, 4].map((i) => q(`.L${i}`));
  const heroCopy = q(".hero-copy");
  const h1 = q(".hero-copy h1");
  const line = q(".hero-copy .line > span");
  const hud = q(".hud");
  const caption = q(".caption");
  const hint = q(".hint");
  const vision = q(".vision");
  const visionWords = qa(".vision .w");
  const visionFade = qa(".vision .vfade");
  const fog = q(".fog");
  const acctWords = qa(".acct .w");
  const hotspots = qa(".hs");
  const cred = q(".cred");
  const card = q(".card");
  const limit = q("#limit");
  const spark = q<SVGPolylineElement>("#spark");
  const sparkLen = spark.getTotalLength();
  spark.style.strokeDasharray = String(sparkLen);
  const rows = qa(".feats li");
  const prog = q(".prog i");
  const sol = q("#sol");
  const stats = qa(".stats b");

  const layoutHero = () => {
    h1.style.fontSize = "";
    heroCopy.style.top = "";
    if (!scene || innerWidth < 821) return;
    const W = innerWidth;
    let fs = Math.min(96, W * 0.068);
    h1.style.fontSize = `${fs}px`;
    const lineW = line.offsetWidth;
    if (lineW > W * 0.86) {
      fs *= (W * 0.86) / lineW;
      h1.style.fontSize = `${fs}px`;
    }
    const top = scene.heroLineY() - heroCopy.offsetHeight;
    heroCopy.style.top = `${Math.max(84, top)}px`;
  };

  const onResize = () => {
    scene?.resize();
    layoutHero();
  };
  onResize();
  document.fonts?.ready.then(layoutHero);

  let mx = 0;
  let my = 0;
  const onPointer = (e: PointerEvent) => {
    mx = e.clientX / innerWidth - 0.5;
    my = e.clientY / innerHeight - 0.5;
  };

  const pick = (list: HTMLElement[], el: HTMLElement) => {
    const on = !el.classList.contains("on");
    for (const x of list) x.classList.remove("on");
    el.classList.toggle("on", on);
  };
  const clickers = [...hotspots, ...rows].map((el) => {
    const list = hotspots.includes(el) ? hotspots : rows;
    const fn = () => pick(list, el);
    el.addEventListener("click", fn);
    return () => el.removeEventListener("click", fn);
  });

  const tilters = qa(".sc").map((el) => {
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = `perspective(1000px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg)`;
    };
    const leave = () => {
      el.style.transform = "";
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  });

  let counted = false;
  const fmt = (v: number, dec: number) => v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  if (sol.getBoundingClientRect().top > innerHeight * 0.6) for (const b of stats) b.textContent = fmt(0, Number(b.dataset.dec));
  else counted = true;
  const countUp = (now: number) => {
    const t0 = now;
    const tick = (n: number) => {
      const k = ease(clamp((n - t0) / 1600));
      for (const b of stats) b.textContent = fmt(Number(b.dataset.to) * k, Number(b.dataset.dec));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  const show = (el: HTMLElement, on: boolean) => {
    el.style.visibility = on ? "visible" : "hidden";
  };

  let sp = 0;
  let sx = 0;
  let sy = 0;
  let last = performance.now();
  let raf = 0;

  const frame = (now: number) => {
    const dt = Math.min(64, now - last);
    last = now;
    const W = innerWidth;
    const H = innerHeight;
    const r = story.getBoundingClientRect();
    const p = clamp(-r.top / (story.offsetHeight - H));
    if (reduce) sp = p;
    else {
      sp += (p - sp) * (1 - Math.pow(0.86, dt / 16.7));
      if (Math.abs(p - sp) < 0.0002) sp = p;
    }
    if (!reduce) {
      sx += (mx - sx) * 0.06;
      sy += (my - sy) * 0.06;
    }

    const fly = seg(sp, 0.03, 0.68);
    const vp = fly * fly * (3 - 2 * fly);
    if (scene && r.bottom > 0) scene.update(vp, sx, sy, reduce ? 0 : now / 1000);
    sky.style.transform = `translate3d(${-sx * 10}px, ${-sy * 8 - vp * H * 0.05}px, 0)`;

    const h = seg(sp, 0.02, 0.1);
    heroCopy.style.transform = `translate3d(${-sx * 10}px, ${-h * 80 - sy * 6}px, 0) scale(${1 + h * 0.12})`;
    heroCopy.style.filter = h ? `blur(${h * 14}px)` : "";
    heroCopy.style.opacity = String(1 - h);
    show(L[0], h < 1);
    const hp = scene ? scene.project("hud") : { x: W * 0.535, y: H * 0.62 };
    const hx = clamp(hp.x, 60, W - hud.offsetWidth - 24);
    hud.style.transform = `translate3d(${hx + sx * 26}px, ${hp.y + sy * 18 - h * 40}px, 0)`;
    hud.style.opacity = String(1 - seg(sp, 0.02, 0.08));
    const ch = String(1 - seg(sp, 0.01, 0.05));
    caption.style.opacity = ch;
    hint.style.opacity = ch;
    show(L[1], h < 1);

    const vIn = seg(sp, 0.16, 0.27);
    const vOut = seg(sp, 0.34, 0.42);
    show(L[2], vIn > 0 && vOut < 1);
    visionWords.forEach((w, i) => {
      const k = clamp(vIn * 1.6 - i * 0.08);
      w.style.transform = `translate3d(0, ${(1 - k) * 30 - vOut * 60}px, 0)`;
      w.style.filter = `blur(${(1 - k) * 12 + vOut * 14}px)`;
      w.style.opacity = String(k * (1 - vOut));
    });
    const vo = clamp(vIn * 2 - 0.6) * (1 - vOut);
    vision.style.setProperty("--veil", String(clamp(vIn * 1.5) * (1 - vOut)));
    for (const el of visionFade) {
      el.style.opacity = String(vo);
      el.style.transform = `translateY(${-vOut * 50}px)`;
    }

    const fg = ease(seg(sp, 0.38, 0.47));
    show(fog, fg > 0);
    fog.style.opacity = String(fg);
    fog.style.transform = `translate3d(${(((fg - 1) * 18) / 100) * W - sx * 10}px, ${-sy * 6}px, 0)`;

    const aIn = seg(sp, 0.45, 0.55);
    const aOut = seg(sp, 0.63, 0.68);
    show(L[3], aIn > 0 && aOut < 1);
    const n = acctWords.length;
    acctWords.forEach((w, i) => {
      const k = clamp(aIn * 2.2 - (i / n) * 1.2);
      w.style.opacity = String((0.15 + 0.85 * k) * (1 - aOut));
      w.style.filter = `blur(${(1 - k) * 6 + aOut * 10}px)`;
    });
    hotspots.forEach((el, i) => {
      const k = seg(sp, 0.49 + i * 0.02, 0.53 + i * 0.02) * (1 - aOut);
      const pt = scene ? scene.project(HOTSPOT_ANCHORS[i]) : { x: W * (0.15 + i * 0.22), y: H * 0.6 };
      const x = clamp(pt.x - 11, 8, W - el.offsetWidth - 8);
      el.style.transform = `translate3d(${x - sx * 30}px, ${pt.y - 11 - sy * 20}px, 0) scale(${k})`;
    });

    const sIn = seg(sp, 0.72, 0.82);
    show(L[4], sIn > 0);
    cred.style.opacity = String(sIn);
    cred.style.transform = `translateY(${(1 - sIn) * 30}px)`;
    cred.style.filter = `blur(${(1 - sIn) * 8}px)`;
    const cIn = ease(seg(sp, 0.74, 0.86));
    card.style.opacity = String(cIn);
    card.style.transform = `translate3d(${-sx * 14}px, ${(1 - cIn) * 60 - sy * 10}px, 0) rotateY(${sx * 8}deg) rotateX(${-sy * 8}deg)`;
    limit.textContent = String(Math.round(240 * seg(sp, 0.76, 0.9)));
    spark.style.strokeDashoffset = String(sparkLen * (1 - seg(sp, 0.77, 0.92)));
    rows.forEach((el, i) => {
      const k = ease(seg(sp, 0.76 + i * 0.025, 0.82 + i * 0.025));
      el.style.opacity = String(k);
      el.style.transform = `translateX(${(1 - k) * 40}px)`;
    });

    prog.style.transform = `scaleX(${sp})`;

    const solTop = sol.getBoundingClientRect().top;
    nav.classList.toggle("on-day", solTop < 64);
    if (!counted && solTop < H * 0.6) {
      counted = true;
      countUp(now);
    }

    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  addEventListener("resize", onResize);
  addEventListener("pointermove", onPointer, { passive: true });

  return () => {
    cancelAnimationFrame(raf);
    removeEventListener("resize", onResize);
    removeEventListener("pointermove", onPointer);
    for (const off of [...clickers, ...tilters]) off();
    scene?.dispose();
  };
}
