/*
 * The floating 3D layer: a handful of objects that drift beside the sections they belong to.
 * Each object is anchored to a section's position in the document; as the page scrolls the
 * object rises with it (at its own depth, so near objects move faster), turns slowly, and
 * leans towards the pointer. One draw call per object, a single shared light rig.
 *
 * Built into assets/js/scene.js by `npm run build` (esbuild, three is tree-shaken).
 */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, LineSegments, Points,
  TorusGeometry, BoxGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry,
  SphereGeometry, RingGeometry, EdgesGeometry, BufferGeometry, Float32BufferAttribute,
  MeshStandardMaterial, LineBasicMaterial, PointsMaterial, MeshBasicMaterial,
  AmbientLight, DirectionalLight, PointLight, Color, DoubleSide, AdditiveBlending, MathUtils, SRGBColorSpace,
} from "three";
import { createFlight } from "./ship.js";

const AMBER = new Color("#D6A96B"), STEEL = new Color("#829DBD"), INK = new Color("#EAE8E2"), NAVY = new Color("#101827");

const metal = (c, rough = 0.38, metalness = 0.85) => new MeshStandardMaterial({ color: c, roughness: rough, metalness, flatShading: true });
const lines = (c, opacity = 0.8) => new LineBasicMaterial({ color: c, transparent: true, opacity });
const edges = (geo, c, o) => new LineSegments(new EdgesGeometry(geo, 1), lines(c, o));

/** The ring station from the film: a torus of modules around a hub, held by spokes */
function station() {
  const g = new Group();
  const R = 1.25, n = 12;
  g.add(new Mesh(new TorusGeometry(R, 0.035, 8, 96), metal(INK, 0.5, 0.6)));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const m = new Mesh(new BoxGeometry(0.3, 0.2, 0.2), metal(i % 3 ? INK : AMBER, 0.42, 0.7));
    m.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
    m.rotation.z = a;
    g.add(m);
    if (i % 3 === 0) {
      const s = new Mesh(new CylinderGeometry(0.012, 0.012, R, 6), metal(STEEL, 0.5, 0.5));
      s.position.set(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5, 0);
      s.rotation.z = a + Math.PI / 2;
      g.add(s);
    }
  }
  const hub = new Mesh(new CylinderGeometry(0.16, 0.16, 0.34, 16), metal(AMBER, 0.3, 0.9));
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  g.rotation.set(1.05, 0.2, 0);
  return { obj: g, spin: (o, t, v) => { o.rotation.z = t * 0.12 + v; } };
}

/** A tesseract: a cube inside a cube, corners joined */
function tesseract() {
  const g = new Group();
  const outer = new BoxGeometry(1.5, 1.5, 1.5), inner = new BoxGeometry(0.7, 0.7, 0.7);
  g.add(edges(outer, AMBER, 0.9), edges(inner, STEEL, 0.9));
  const pos = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) pos.push(x * 0.75, y * 0.75, z * 0.75, x * 0.35, y * 0.35, z * 0.35);
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.add(new LineSegments(geo, lines(INK, 0.35)));
  const core = new Mesh(new BoxGeometry(0.7, 0.7, 0.7), new MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.05, blending: AdditiveBlending, depthWrite: false }));
  g.add(core);
  return { obj: g, spin: (o, t, v) => { o.rotation.x = t * 0.18 + v * 0.6; o.rotation.y = t * 0.24 + v; const s = 1 + Math.sin(t * 0.9) * 0.06; o.children[1].scale.setScalar(s); o.children[3].scale.setScalar(s); } };
}

/** A football: a faceted sphere with its seams picked out */
function football() {
  const geo = new IcosahedronGeometry(0.85, 1);
  const g = new Group();
  g.add(new Mesh(geo, metal(NAVY.clone().lerp(INK, 0.15), 0.55, 0.4)));
  g.add(edges(geo, INK, 0.55));
  const dots = new Points(new IcosahedronGeometry(0.86, 0), new PointsMaterial({ color: AMBER, size: 0.09, sizeAttenuation: true }));
  g.add(dots);
  return { obj: g, spin: (o, t, v) => { o.rotation.y = t * 0.35 + v * 1.4; o.rotation.x = 0.4 + Math.sin(t * 0.4) * 0.2; } };
}

/** A neural lattice: points on a sphere, near ones joined */
function lattice() {
  const g = new Group();
  const N = 46, pts = [], R = 1.05;
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = i * 2.39996;
    pts.push([Math.cos(th) * r * R, y * R, Math.sin(th) * r * R]);
  }
  const seg = [];
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]);
    if (d < 0.52) seg.push(...pts[i], ...pts[j]);
  }
  const lg = new BufferGeometry(); lg.setAttribute("position", new Float32BufferAttribute(seg, 3));
  const pg = new BufferGeometry(); pg.setAttribute("position", new Float32BufferAttribute(pts.flat(), 3));
  g.add(new LineSegments(lg, lines(STEEL, 0.55)));
  g.add(new Points(pg, new PointsMaterial({ color: INK, size: 0.06 })));
  const core = new Mesh(new IcosahedronGeometry(0.28, 0), metal(AMBER, 0.25, 0.9));
  g.add(core);
  return { obj: g, spin: (o, t, v) => { o.rotation.y = t * 0.2 + v; o.rotation.z = Math.sin(t * 0.3) * 0.2; o.children[2].rotation.x = t * 0.8; } };
}

/** A faceted crystal: something being built */
function crystal() {
  const geo = new OctahedronGeometry(0.75, 0);
  geo.scale(0.8, 1.35, 0.8);
  const g = new Group();
  g.add(new Mesh(geo, metal(AMBER, 0.22, 0.95)));
  g.add(edges(geo, INK, 0.5));
  const ring = new Mesh(new TorusGeometry(1.05, 0.006, 4, 90), new MeshBasicMaterial({ color: STEEL, transparent: true, opacity: 0.7 }));
  ring.rotation.x = Math.PI / 2.2;
  g.add(ring);
  return { obj: g, spin: (o, t, v) => { o.children[0].rotation.y = o.children[1].rotation.y = t * 0.4 + v; o.children[2].rotation.z = -t * 0.3; o.position.y += Math.sin(t * 0.9) * 0.0015; } };
}

/** A small ringed world */
function planet() {
  const g = new Group();
  g.add(new Mesh(new SphereGeometry(0.62, 32, 24), new MeshStandardMaterial({ color: STEEL.clone().lerp(NAVY, 0.35), roughness: 0.85, metalness: 0.1 })));
  const ring = new Mesh(new RingGeometry(0.85, 1.35, 96, 1), new MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.32, side: DoubleSide, depthWrite: false }));
  ring.rotation.x = Math.PI / 2.4;
  g.add(ring);
  const moon = new Mesh(new SphereGeometry(0.08, 12, 10), metal(INK, 0.6, 0.2));
  g.add(moon);
  g.rotation.z = 0.35;
  return { obj: g, spin: (o, t) => { o.children[0].rotation.y = t * 0.15; o.children[2].position.set(Math.cos(t * 0.5) * 1.7, Math.sin(t * 0.5) * 0.3, Math.sin(t * 0.5) * 1.7); } };
}

/** Slow debris, everywhere */
function dust(count) {
  const p = [];
  for (let i = 0; i < count; i++) p.push(MathUtils.randFloatSpread(22), MathUtils.randFloatSpread(14), MathUtils.randFloat(-8, 2));
  const geo = new BufferGeometry(); geo.setAttribute("position", new Float32BufferAttribute(p, 3));
  return new Points(geo, new PointsMaterial({ color: INK, size: 0.025, transparent: true, opacity: 0.55, depthWrite: false }));
}

const MAKERS = { station, tesseract, football, lattice, crystal, planet };

/**
 * @param canvas  fixed full-screen canvas
 * @param anchors [{ el, kind, x, y, z, s }]: x in [-1,1] of the view width, y in px below the element's top (or a fraction of its height if <= 1)
 */
export function createScene(canvas, anchors, { small = false, still = false, aimY = 0.4 } = {}) {
  let renderer;
  try { renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" }); }
  catch { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  const cam = new PerspectiveCamera(35, 1, 0.1, 100);
  cam.position.z = 10;
  scene.add(new AmbientLight(STEEL, 0.55));
  const key = new DirectionalLight(AMBER, 2.4); key.position.set(4, 5, 6); scene.add(key);
  const rim = new DirectionalLight(STEEL, 1.6); rim.position.set(-6, -2, -4); scene.add(rim);
  const glow = new PointLight(AMBER, 6, 12); glow.position.set(0, 0, 3); scene.add(glow);
  const motes = dust(small ? 160 : 320); scene.add(motes);

  const items = anchors.map((a) => {
    const m = MAKERS[a.kind]();
    m.obj.scale.setScalar(a.s * (small ? 0.72 : 1));
    scene.add(m.obj);
    return { ...a, ...m, top: 0, h: 0, sway: Math.random() * 6 };
  });

  let W = 1, H = 1, viewH = 1, viewW = 1;
  const measure = () => {
    W = innerWidth; H = innerHeight;
    renderer.setSize(W, H, false);
    cam.aspect = W / H; cam.updateProjectionMatrix();
    viewH = 2 * Math.tan(MathUtils.degToRad(cam.fov / 2)) * cam.position.z;
    viewW = viewH * cam.aspect;
    for (const it of items) { const r = it.el.getBoundingClientRect(); it.top = r.top + scrollY; it.h = r.height; }
  };

  const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener("pointermove", (e) => { ptr.x = e.clientX / innerWidth - 0.5; ptr.y = e.clientY / innerHeight - 0.5; }, { passive: true });

  let raf = 0, running = false, t0 = performance.now(), spinV = 0;
  const state = { scroll: scrollY, vel: 0 };

  const frame = (now) => {
    const t = (now - t0) / 1000;
    ptr.sx += (ptr.x - ptr.sx) * 0.05; ptr.sy += (ptr.y - ptr.sy) * 0.05;
    spinV += (state.vel * 0.002 - spinV) * 0.08;
    const unit = viewH / H; // world units per CSS pixel at z = 0
    for (const it of items) {
      const depth = cam.position.z / (cam.position.z - it.z);   // parallax: nearer objects travel further
      const screenY = it.top + (it.y > 1 ? it.y : it.h * it.y) - state.scroll; // anchor: px below the section top, or a fraction of its height
      const yWorld = -(screenY - H / 2) * unit * depth;
      it.obj.position.set(it.x * viewW * 0.5 + ptr.sx * 0.6 * depth, yWorld - ptr.sy * 0.4 * depth + Math.sin(t * 0.6 + it.sway) * 0.08, it.z);
      const vis = Math.abs(screenY - H / 2) < H * 1.4;
      it.obj.visible = vis;
      if (vis) { it.spin(it.obj, t + it.sway, (it.acc = (it.acc || 0) + spinV)); }
    }
    motes.position.y = (state.scroll * unit * 0.15) % 14;
    motes.rotation.y = t * 0.01 + ptr.sx * 0.1;
    cam.rotation.x = -ptr.sy * 0.04; cam.rotation.y = -ptr.sx * 0.05;
    renderer.render(scene, cam);
    if (running) raf = requestAnimationFrame(frame);
  };

  measure();
  renderer.compile(scene, cam);
  addEventListener("resize", measure);
  document.addEventListener("visibilitychange", () => (document.hidden ? api.stop() : !still && !api.resting && api.start()));

  const api = {
    flight: null,
    resting: false,
    measure,
    update(scroll, vel) { state.scroll = scroll; state.vel = vel; if (still) frame(performance.now()); },
    start() { if (!running) { running = true; raf = requestAnimationFrame(frame); } },
    stop() { running = false; cancelAnimationFrame(raf); },
    still() { frame(t0 + 4000); },
  };
  if (!still) { try { api.flight = createFlight(renderer, { aimY }); } catch { /* the hole still forms without the ship */ } }
  return api;
}
