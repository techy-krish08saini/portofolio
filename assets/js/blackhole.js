/*
 * A black hole drawn by tracing light backwards from the camera, in plain WebGL.
 *
 * Units: the event horizon has radius 1. Each pixel's ray is stepped through
 * space and bent towards the hole by d²r/dλ² = −(3/2) h² r̂ / r⁴ (h = |r × v|),
 * the light path around a non-rotating mass. Rays that fall in are black;
 * rays that escape show the stars they finally point at, bent and doubled
 * around the hole. Crossing the plane y = 0 between r = 2.6 and 12 picks up
 * the accretion disk: whiter inside, amber further out, brighter on the side
 * turning towards the camera.
 *
 * Usage:  const bh = createBlackHole(canvas); bh.view.dist = 20; bh.start();
 */

const VERT = `
attribute vec2 p;
varying vec2 vUv;
void main() { vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform float uTime, uDiskTime, uAspect, uTanFov, uMass, uDisk, uStars, uSteps;
uniform vec3 uCamPos;
uniform mat3 uCamRot;
uniform vec2 uShift;
// Formation: horizon radius, disk size, disk winding, core flash, shock wave (0..1, 1 = gone)
uniform float uHorizon, uReach, uTwist, uFlash, uWave;
varying vec2 vUv;

const vec3 DEEP  = vec3(0.031, 0.039, 0.071);  // #080A12
const vec3 NAVY  = vec3(0.063, 0.094, 0.153);  // #101827
const vec3 STEEL = vec3(0.510, 0.616, 0.741);  // #829DBD
const vec3 AMBER = vec3(0.839, 0.663, 0.420);  // #D6A96B
const vec3 INK   = vec3(0.918, 0.910, 0.886);  // #EAE8E2

float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }

vec3 stars(vec3 d) {
  vec3 col = vec3(0.0);
  for (int l = 0; l < 3; l++) {
    float fl = float(l), sc = 90.0 + fl * 110.0;
    vec3 p = d * sc, id = floor(p);
    float h = hash(id + fl * 13.17);
    if (h > 0.958) {
      vec3 off = vec3(hash(id + 1.7), hash(id + 3.1), hash(id + 5.3)) - 0.5;
      float dd = length(fract(p) - 0.5 - off * 0.5);
      float b = (h - 0.958) / 0.042;
      float tw = 0.75 + 0.25 * sin(uTime * (1.0 + 4.0 * hash(id + 7.0)) + h * 40.0);
      vec3 tint = mix(INK, mix(AMBER, STEEL, hash(id + 9.0)), 0.5 * hash(id + 4.0));
      col += tint * smoothstep(0.16 - 0.05 * fl, 0.0, dd) * b * b * tw * (1.5 - 0.4 * fl);
    }
  }
  return col;
}

vec3 background(vec3 d) {
  float band = exp(-pow(d.y * 2.4 + 0.35 * sin(d.x * 1.7 + d.z), 2.0));
  float n = fbm(d * 2.1 + vec3(0.0, 0.0, uTime * 0.004));
  vec3 col = DEEP + NAVY * 0.5 * band + STEEL * 0.06 * smoothstep(0.52, 0.95, n) * band;
  return col + stars(d) * (0.45 + 0.55 * band) * 1.2 * uStars;
}

vec4 disk(vec3 p, vec3 dir) {
  float r = length(p.xz);
  if (r < 2.6 || r > 12.0) return vec4(0.0);
  float phi = atan(p.z, p.x);
  float a = phi - uDiskTime * 2.4 / pow(r, 1.5) - uTwist / r;          // inner rings turn faster
  vec3 q = vec3(cos(a) * r, sin(a) * r, r * 0.35);
  float bands = fbm(q * 0.9) * 0.65 + fbm(vec3(r * 3.1, a * 0.6, 1.3)) * 0.35;
  float t = (r - 2.6) / 9.4, temp = pow(1.0 - t, 1.7);
  vec3 c = mix(AMBER * vec3(0.5, 0.3, 0.17), AMBER, smoothstep(0.0, 0.45, temp));
  c = mix(c, INK, smoothstep(0.55, 1.0, temp));
  vec3 v = vec3(-sin(phi), 0.0, cos(phi));
  float dop = 1.0 / (1.0 - 0.55 / sqrt(r) * dot(v, -normalize(dir)));
  float beam = pow(clamp(dop, 0.35, 2.2), 3.0);
  c = mix(c, c * vec3(0.88, 0.96, 1.12), smoothstep(1.0, 1.6, dop));
  float dens = smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.35, t) * (0.35 + 1.1 * bands);
  return vec4(c * (0.7 + 3.0 * temp) * beam * dens * 0.62, clamp(dens * 0.95, 0.0, 1.0));
}

void main() {
  vec2 uv = vUv * 2.0 - 1.0;
  uv.x *= uAspect;
  uv -= uShift;
  // The shock wave: a ring of bent space racing outwards, dragging the stars with it
  float rad = length(uv), ringR = uWave * 2.9, live = (1.0 - uWave) * step(0.0001, uWave);
  float off = (rad - ringR) / (0.05 + 0.16 * uWave), ring = exp(-off * off) * live;
  float edge = (rad - ringR) / (0.008 + 0.012 * uWave);
  float crest = live * (exp(-edge * edge) + 0.28 * exp(min(edge, 0.0) * 0.11) * step(edge, 0.0));  // bright rim, soft wake
  uv *= 1.0 - ring * 0.22 * sign(off);
  vec3 dir = normalize(uCamRot * vec3(uv * uTanFov, -1.0));
  vec3 pos = uCamPos;
  vec3 hv = cross(pos, dir);
  float h2 = dot(hv, hv);
  vec3 col = vec3(0.0);
  float alpha = 0.0, glow = 0.0;
  bool captured = false;
  for (int i = 0; i < 200; i++) {
    if (float(i) >= uSteps) break;
    float r = max(length(pos), 0.05);
    float dt = clamp(0.06 * r, 0.02, 3.0);
    vec3 prev = pos;
    dir += -1.5 * h2 * pos / pow(r, 5.0) * uMass * uHorizon * dt;   // not renormalised: the equation needs it
    pos += dir * dt;
    if (uDisk > 0.0 && prev.y * pos.y < 0.0) {
      vec4 dk = disk(mix(prev, pos, prev.y / (prev.y - pos.y)) / uReach, dir);
      dk.a *= uDisk;
      col += (1.0 - alpha) * dk.rgb * dk.a;
      alpha += (1.0 - alpha) * dk.a;
    }
    glow += exp(-pow((r / max(uHorizon, 0.02) - 1.5) * 3.0, 2.0)) * dt * 0.05 * uMass;
    if (r < uHorizon) { captured = true; break; }
    if (alpha > 0.985) break;
    if (r > 80.0 && dot(pos, dir) > 0.0) break;
  }
  if (!captured) {
    col += (1.0 - alpha) * background(normalize(dir));
    col += glow * mix(AMBER, INK, 0.5) * 1.1;
  }
  // Light of the collapse: a hard core, a soft bloom and a thin streak along the disk
  float core = 0.012 / (rad * rad + 0.004) + 0.5 * exp(-rad * 2.6) + 0.5 * exp(-abs(uv.y) * 38.0 - abs(uv.x) * 1.5);
  col += mix(AMBER, INK, clamp(uFlash * 0.7 - rad * 1.4, 0.0, 1.0)) * core * uFlash * uFlash;
  col += mix(INK, AMBER, smoothstep(0.0, 0.35, uWave)) * crest * live * 0.8;
  col = vec3(1.0) - exp(-col * 1.25);
  float vig = smoothstep(1.7, 0.35, length(vUv * 2.0 - 1.0));
  col *= 0.55 + 0.45 * vig;
  gl_FragColor = vec4(max(col, DEEP), 1.0);
}
`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
  return s;
}

/** Camera basis looking from `pos` at the origin, tilted down by `tilt` radians (column-major mat3). */
function lookAt(pos, tilt) {
  const len = Math.hypot(pos[0], pos[1], pos[2]);
  const f = [-pos[0] / len, -pos[1] / len, -pos[2] / len];
  // right = forward × worldUp, up = right × forward
  let r = [-f[2], 0, f[0]];
  const rl = Math.hypot(r[0], r[2]) || 1;
  r = [r[0] / rl, 0, r[2] / rl];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  // tilt: look slightly below the hole (rotate about the right axis) so it sits higher on screen
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const f2 = [f[0] * c - u[0] * s, f[1] * c - u[1] * s, f[2] * c - u[2] * s];
  const u2 = [u[0] * c + f[0] * s, u[1] * c + f[1] * s, u[2] * c + f[2] * s];
  // columns: right, up, back (= −forward)
  return new Float32Array([r[0], r[1], r[2], u2[0], u2[1], u2[2], -f2[0], -f2[1], -f2[2]]);
}

export function createBlackHole(canvas, { quality = 1 } = {}) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
  if (!gl) return null;
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "link");
  } catch (e) {
    console.warn("[black hole] falling back:", e);
    return null;
  }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  for (const n of ["uTime", "uDiskTime", "uAspect", "uTanFov", "uMass", "uDisk", "uStars", "uSteps", "uCamPos", "uCamRot", "uShift", "uHorizon", "uReach", "uTwist", "uFlash", "uWave"]) U[n] = gl.getUniformLocation(prog, n);

  /** What the scroll timeline animates. Distances in horizon radii, angles in radians. */
  const view = { dist: 30, elev: 0.14, azim: 0.6, tilt: 0.0, fov: 40, mass: 1, disk: 1, stars: 1, spin: 1, shiftX: 0, shiftY: 0, horizon: 1, reach: 1, twist: 0, flash: 0, wave: 0, tuning: false, steady: false };

  // Resolution: the ray tracer is expensive, so render below screen resolution and adapt to the frame rate
  let scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.62 * quality;
  let steps = quality < 1 ? 110 : 150;
  const resize = () => {
    const w = Math.max(2, Math.round(canvas.clientWidth * scale));
    const h = Math.max(2, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  };

  let raf = 0, running = false, t0 = performance.now(), last = t0, diskT = 0, slow = 0, fast = 0;
  const frame = (now) => {
    raf = running ? requestAnimationFrame(frame) : 0;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    // Adapt: drop resolution if frames are slow, raise it again when there is room
    if (dt > 0.026) slow++; else if (dt < 0.015) fast++;
    if (slow > (view.tuning ? 6 : 20)) { scale = Math.max(0.32, scale * 0.85); steps = Math.max(90, steps - 15); slow = fast = 0; }
    if (fast > 240 && !view.steady) { scale = Math.min(Math.min(window.devicePixelRatio || 1, 1.5) * 0.75, scale * 1.08); fast = slow = 0; }
    diskT += dt * view.spin;
    draw((now - t0) / 1000);
  };

  function draw(time) {
    resize();
    const { dist, elev, azim } = view;
    const pos = [dist * Math.cos(elev) * Math.sin(azim), dist * Math.sin(elev), dist * Math.cos(elev) * Math.cos(azim)];
    gl.uniform1f(U.uTime, time);
    gl.uniform1f(U.uDiskTime, diskT);
    gl.uniform1f(U.uAspect, canvas.width / canvas.height);
    gl.uniform1f(U.uTanFov, Math.tan((view.fov * Math.PI) / 360));
    gl.uniform1f(U.uMass, view.mass);
    gl.uniform1f(U.uDisk, view.disk);
    gl.uniform1f(U.uStars, view.stars);
    gl.uniform1f(U.uSteps, steps);
    gl.uniform1f(U.uHorizon, Math.max(0, view.horizon));
    gl.uniform1f(U.uReach, Math.max(0.02, view.reach));
    gl.uniform1f(U.uTwist, view.twist);
    gl.uniform1f(U.uFlash, view.flash);
    gl.uniform1f(U.uWave, view.wave);
    gl.uniform2f(U.uShift, view.shiftX, view.shiftY);
    gl.uniform3f(U.uCamPos, pos[0], pos[1], pos[2]);
    gl.uniformMatrix3fv(U.uCamRot, false, lookAt(pos, view.tilt));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return {
    view,
    start() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } },
    stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
    /** One still frame (reduced motion) */
    still() { draw(4.2); },
    get running() { return running; },
  };
}
