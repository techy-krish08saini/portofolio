/*
 * The ship that flies in at the end of the countdown and dives into the point where the
 * black hole ignites. Built from code: a white wedge hull with a black nose and skirt, a red
 * cockpit, twin red intakes and delta wings. Forward is -Z, up is +Y.
 */
import {
  Scene, PerspectiveCamera, Group, Mesh, LineSegments, BufferGeometry, Float32BufferAttribute, EdgesGeometry,
  BoxGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Shape, MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial,
  HemisphereLight, DirectionalLight, PointLight, AdditiveBlending, DoubleSide, CatmullRomCurve3, Vector3, Matrix4, MathUtils,
  CubeTextureLoader, PMREMGenerator, SRGBColorSpace,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/** The hull modelled and textured in Blender (src/blender/build_ship.py). Until it arrives, the ship built below in code is flown. */
const MODEL = "/assets/models/ship.gltf?v=2";
/** A Blender-rendered night sky: what the ship's metal reflects. */
const SKY = ["px", "nx", "py", "ny", "pz", "nz"].map((f) => `/assets/img/sky/${f}.jpg?v=1`);

const paint = (color, roughness = 0.5, metalness = 0.05) => new MeshStandardMaterial({ color, roughness, metalness, flatShading: true, side: DoubleSide });
const M = {
  white: paint("#F1EFE9"), shade: paint("#D3D3D1"), black: paint("#15171C", 0.6), red: paint("#D3201B", 0.4),
  grey: paint("#71777F", 0.5, 0.3), glass: paint("#0B1220", 0.12, 0.6),
};
const seam = new LineBasicMaterial({ color: "#5B606A", transparent: true, opacity: 0.45 });

const geom = (pos) => { const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; };
const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/* Hull stations, nose to tail: z, half-width at the base, at the shoulder, at the top, then their heights */
const HULL = [
  [-2.45, 0.24, 0.2, 0.12, -0.1, 0.02, 0.09],
  [-1.6, 0.4, 0.35, 0.2, -0.13, 0.1, 0.24],
  [-0.75, 0.57, 0.5, 0.27, -0.16, 0.17, 0.42],
  [0.2, 0.76, 0.66, 0.3, -0.18, 0.2, 0.5],
  [1.55, 0.8, 0.7, 0.26, -0.16, 0.2, 0.42],
];
/** Hull outline at z, pushed out by `off`: left base, shoulder, top, then the right side back down */
function outline(z, off = 0) {
  let i = 0;
  while (i < HULL.length - 2 && z > HULL[i + 1][0]) i++;
  const s = mix(HULL[i], HULL[i + 1], MathUtils.clamp((z - HULL[i][0]) / (HULL[i + 1][0] - HULL[i][0]), 0, 1));
  const [, b, m, t, yb, ym, yt] = s;
  return [[-b - off, yb, z], [-m - off, ym + off * 0.6, z], [-t - off * 0.4, yt + off, z], [t + off * 0.4, yt + off, z], [m + off, ym + off * 0.6, z], [b + off, yb, z]];
}
/** A panel lying on one hull face (0 left side … 2 top … 4 right side), u across it and z along it */
function panel(face, u0, u1, z0, z1, off, mat) {
  const pos = [], cuts = [z0, ...HULL.map((h) => h[0]).filter((z) => z > z0 && z < z1), z1];
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = outline(cuts[i], off), b = outline(cuts[i + 1], off);
    pos.push(...quad(mix(a[face], a[face + 1], u0), mix(a[face], a[face + 1], u1), mix(b[face], b[face + 1], u1), mix(b[face], b[face + 1], u0)));
  }
  return new Mesh(geom(pos), mat);
}
/** A solid through a list of equal-length outlines, closed at both ends */
function loft(rings, mat) {
  const pos = [], n = rings[0].length;
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n; pos.push(...quad(rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j])); }
  for (const r of [rings[0], rings.at(-1)]) for (let j = 1; j < n - 1; j++) pos.push(...r[0], ...r[j], ...r[j + 1]);
  return new Mesh(geom(pos), mat);
}
const box = (w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) => { const m = new Mesh(new BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };

function plume(len, r, rgb, peak) {
  const g = new ConeGeometry(r, len, 20, 10, true);
  g.rotateX(Math.PI / 2); g.translate(0, 0, len / 2);
  const p = g.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) c.push(...rgb, peak * Math.pow(Math.max(0, 1 - p.getZ(i) / len), 1.6));
  g.setAttribute("color", new Float32BufferAttribute(c, 4));
  return new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
}

function buildShip() {
  const ship = new Group(), body = new Group(), plumes = [];
  ship.add(body);
  const add = (...m) => body.add(...m);

  // hull, with a black skirt running round its lower edge
  add(loft(HULL.map((h) => outline(h[0])), M.white));
  add(loft(HULL.map((h) => { const [a, , , , , f] = outline(h[0], 0.035); return [[a[0], a[1] + 0.07, a[2]], [f[0], f[1] + 0.07, f[2]], [f[0] * 0.92, f[1] - 0.09, f[2]], [a[0] * 0.92, a[1] - 0.09, a[2]]]; }), M.black));
  // nose: a black cap split into three blunt blocks
  add(loft([-2.78, -2.62, -2.4].map((z, i) => { const s = [0.62, 0.95, 1.1][i]; return outline(-2.45).map(([x, y]) => [x * s, y * s, z]); }), M.black));
  for (const x of [-0.13, 0, 0.13]) add(box(0.1, 0.13, 0.2, x, -0.02, -2.84, M.black));

  // cockpit: red across the top and both slopes, dark glass set into it
  for (const f of [1, 2, 3]) add(panel(f, 0, 1, -1.72, -0.86, 0.012, M.red));
  for (const f of [0, 4]) add(panel(f, f ? 0 : 0.45, f ? 0.55 : 1, -1.5, -0.86, 0.012, M.red));
  add(panel(2, 0.16, 0.84, -1.5, -1.2, 0.022, M.glass), panel(2, 0.2, 0.8, -1.1, -0.95, 0.022, M.glass));
  add(panel(1, 0.22, 0.82, -1.38, -1.02, 0.022, M.glass), panel(3, 0.18, 0.78, -1.38, -1.02, 0.022, M.glass));
  for (const s of [-1, 1]) add(box(0.035, 0.035, 0.86, s * 0.225, 0.365, -1.29, M.red, -0.208, s * 0.08));

  // plating, vents and hatches
  for (const f of [1, 3]) { add(panel(f, 0.12, 0.88, -0.72, -0.28, 0.01, M.shade)); for (let i = 0; i < 6; i++) add(panel(f, 0.3, 0.62, -0.62 + i * 0.055, -0.6 + i * 0.055, 0.018, M.black)); }
  add(panel(2, 0.1, 0.9, -2.2, -1.85, 0.008, M.shade));

  // dorsal ridge with a red seam down each side, meeting at the tail
  const ridge = (z, w, y0, y1) => [[-w, y0, z], [-w * 0.35, y1, z], [w * 0.35, y1, z], [w, y0, z]];
  add(loft([ridge(-0.72, 0.05, 0.4, 0.43), ridge(0.3, 0.26, 0.48, 0.64), ridge(1.6, 0.13, 0.4, 0.6)], M.white));

  for (const s of [-1, 1]) {
    add(loft([[0.07, 0.44, -0.74], [0.29, 0.5, 0.3], [0.16, 0.425, 1.62]].map(([x, y, z]) =>
      [[-0.028, -0.04], [-0.028, 0.03], [0.028, 0.03], [0.028, -0.04]].map(([a, b]) => [s * x + a, y + b, z])), M.red));
    // engine pod: red-framed intake, long white body, grey exhaust
    const ring = (z, w, h, x, y) => [[-w, -h], [-w, h * 0.55], [-w * 0.55, h], [w * 0.55, h], [w, h * 0.55], [w, -h]].map(([a, b]) => [s * x + a, y + b, z]);
    add(loft([ring(-0.22, 0.2, 0.2, 0.66, 0.36), ring(0.5, 0.23, 0.23, 0.62, 0.42), ring(1.75, 0.2, 0.2, 0.52, 0.44)], M.white));
    add(loft([ring(-0.42, 0.235, 0.225, 0.68, 0.35), ring(-0.18, 0.225, 0.225, 0.665, 0.36)], M.red));
    add(box(0.35, 0.31, 0.03, s * 0.68, 0.33, -0.425, M.black));
    for (let i = 0; i < 5; i++) add(box(0.018, 0.3, 0.03, s * 0.68 - 0.13 + i * 0.065, 0.33, -0.445, M.grey));
    add(loft([ring(1.72, 0.17, 0.17, 0.52, 0.44), ring(2.02, 0.21, 0.2, 0.52, 0.46)], M.grey));
    add(box(0.05, 0.34, 0.5, s * 0.72, 0.62, 1.7, M.grey, -0.25, 0, -s * 0.5));
    add(box(0.012, 0.012, 1.1, s * 0.83, 0.5, 0.75, M.black, 0, -s * 0.1));

    // delta wing: white plate on a wider black one, with the dark gap beside the pod
    const plate = (pts, depth, mat, y) => {
      const sh = new Shape(); pts.forEach(([x, z], i) => (i ? sh.lineTo(s * x, z) : sh.moveTo(s * x, z)));
      const m = new Mesh(new ExtrudeGeometry(sh, { depth, bevelEnabled: false }), mat);
      m.rotation.x = Math.PI / 2; m.position.y = y; return m;
    };
    const wing = new Group();
    wing.add(plate([[0, -0.35], [1.42, 0.72], [1.58, 1.72], [1.32, 1.95], [0, 1.5]], 0.1, M.black, 0));
    wing.add(plate([[0.05, -0.18], [1.32, 0.79], [1.45, 1.66], [1.24, 1.83], [0.05, 1.4]], 0.05, M.white, 0.05));
    wing.add(plate([[0.08, 0.28], [0.42, 0.48], [0.5, 1.22], [0.08, 1.3]], 0.02, M.black, 0.062));
    wing.add(plate([[0.7, 0.62], [1.18, 0.98], [1.26, 1.5], [0.76, 1.32]], 0.02, M.shade, 0.064));
    wing.position.set(s * 0.72, -0.02, 0.05); wing.rotation.z = -s * 0.13;
    add(wing);

    const nozzle = new Mesh(new CylinderGeometry(0.13, 0.13, 0.02, 20), new MeshBasicMaterial({ color: "#FFF3DC" }));
    nozzle.rotation.x = Math.PI / 2; nozzle.position.set(s * 0.52, 0.45, 2.03); ship.add(nozzle);
    for (const p of [plume(3.4, 0.19, [0.84, 0.6, 0.34], 0.55), plume(1.7, 0.12, [1, 0.94, 0.82], 0.95)]) { p.position.set(s * 0.52, 0.45, 2.03); ship.add(p); plumes.push(p); }
  }

  // thin panel lines on every painted part
  const parts = [];
  body.traverse((o) => { if (o.isMesh && (o.material === M.white || o.material === M.shade)) parts.push(o); });
  parts.forEach((o) => o.add(new LineSegments(new EdgesGeometry(o.geometry, 12), seam)));
  return { ship, body, plumes };
}

const N = 44; // points in each light trail
function trail() {
  const g = new BufferGeometry(), idx = [];
  g.setAttribute("position", new Float32BufferAttribute(new Float32Array(N * 6), 3));
  g.setAttribute("color", new Float32BufferAttribute(new Float32Array(N * 8), 4));
  for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  g.setIndex(idx);
  const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
  m.frustumCulled = false;
  return m;
}

/** The whole flight. draw(p) renders progress p (0..1); aim is the screen point it dives into (-1..1, y up). */
export function createFlight(renderer, { aimY = 0.4 } = {}) {
  const scene = new Scene(), cam = new PerspectiveCamera(40, 1, 0.1, 200);
  const { ship, body, plumes } = buildShip();
  const trails = [trail(), trail()];
  scene.add(ship, ...trails);
  scene.add(new HemisphereLight("#C9D8EC", "#2A2430", 1.5));
  const key = new DirectionalLight("#FFF1DC", 3); key.position.set(-3, 7, 6); scene.add(key);
  const rim = new DirectionalLight("#829DBD", 2); rim.position.set(6, 1, -6); scene.add(rim);
  const heart = new PointLight("#D6A96B", 0, 0, 1.2); scene.add(heart);

  // swap in the Blender hull once it has loaded; on any failure the code-built one stays
  new GLTFLoader().loadAsync(MODEL)
    .then((gltf) => { ship.remove(body); ship.add(gltf.scene); renderer.compile(scene, cam); }).catch(() => {});
  new CubeTextureLoader().loadAsync(SKY).then((cube) => {
    cube.colorSpace = SRGBColorSpace;
    const pm = new PMREMGenerator(renderer);
    scene.environment = pm.fromCubemap(cube).texture;
    scene.environmentIntensity = 2.2;
    pm.dispose(); cube.dispose();
  }).catch(() => {});

  let curve;
  const measure = () => {
    cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
    const tan = Math.tan(MathUtils.degToRad(cam.fov / 2)), tall = cam.aspect < 0.8;
    // x and y as fractions of the view at depth d: a close pass, then away into the point.
    // Wide screens: in from the left, across the view. Phones: up from the lower left, along the long side.
    const at = (x, y, d) => new Vector3(x * tan * cam.aspect * d, y * tan * d, -d);
    curve = new CatmullRomCurve3(tall
      ? [at(-1.75, -1.25, 13.5), at(-0.8, -0.7, 11.5), at(-0.02, -0.12, 12), at(0.5, 0.2, 16), at(0.42, 0.42, 30), at(0, aimY, 85)]
      : [at(-1.14, 0.4, 17), at(-0.85, 0.24, 9), at(0.02, -0.1, 5.8), at(0.52, -0.14, 7.6), at(0.44, 0.14, 17), at(0, aimY, 85)], false, "centripetal");
    heart.position.copy(at(0, aimY, 60));
  };

  const along = (p) => MathUtils.clamp(p + 0.07 * Math.sin(p * Math.PI * 2), 0, 1);   // eases through the close pass
  const m4 = new Matrix4(), up = new Vector3(), right = new Vector3(), v = new Vector3(), side = new Vector3();
  const pose = (u, pos, fwd) => { curve.getPoint(u, pos); curve.getTangent(Math.min(u, 0.999), fwd); };
  const pos = new Vector3(), fwd = new Vector3(), tp = new Vector3(), tf = new Vector3();

  function draw(p) {
    const u = along(p), t = performance.now() / 1000;
    pose(u, pos, fwd);
    // roll so the top of the ship faces us through the pass, then spin as it is pulled in
    const pull = MathUtils.smoothstep(p, 0.72, 1);
    up.set(0, 1, 0).lerp(v.copy(pos).negate().normalize(), 0.62 - 0.2 * pull).normalize();
    right.crossVectors(fwd, up).normalize(); up.crossVectors(right, fwd).normalize();
    m4.makeBasis(right, up, v.copy(fwd).negate());
    ship.quaternion.setFromRotationMatrix(m4);
    ship.rotateZ(Math.sin(p * 7) * 0.16 + pull * pull * 2.6);
    ship.position.copy(pos);
    const thin = 1 - Math.pow(pull, 4) * 0.92;
    ship.scale.set(thin, thin, 1 + pull * pull * 2.4);                                   // stretched by the pull
    plumes.forEach((f, i) => f.scale.set(1, 1, (0.75 + 0.9 * p) * (0.92 + 0.08 * Math.sin(t * 60 + i * 2))));
    heart.intensity = 60 * pull;

    trails.forEach((tr, s) => {
      const P = tr.geometry.attributes.position, C = tr.geometry.attributes.color;
      for (let i = 0; i < N; i++) {
        const uu = Math.max(0, along(Math.max(0, p - i * 0.0062)));
        pose(uu, tp, tf);
        side.set(0, 1, 0).lerp(v.copy(tp).negate().normalize(), 0.62).normalize(); side.crossVectors(tf, side).normalize();
        tp.addScaledVector(side, (s ? 1 : -1) * 0.52 * thin).addScaledVector(tf, -2);
        const w = 0.07 * (1 - i / N) * thin;
        P.setXYZ(i * 2, tp.x + side.x * w, tp.y + side.y * w, tp.z + side.z * w);
        P.setXYZ(i * 2 + 1, tp.x - side.x * w, tp.y - side.y * w, tp.z - side.z * w);
        const a = 0.5 * Math.pow(1 - i / N, 2) * Math.min(1, p * 8);
        C.setXYZW(i * 2, 0.84, 0.66, 0.42, a); C.setXYZW(i * 2 + 1, 0.84, 0.66, 0.42, a);
      }
      P.needsUpdate = C.needsUpdate = true;
    });
    renderer.render(scene, cam);
  }

  measure();
  renderer.compile(scene, cam);
  draw(0.4);            // upload everything now, while it is hidden behind the countdown
  renderer.clear();
  return { time: 4.2, measure, draw, clear: () => renderer.clear() };
}
