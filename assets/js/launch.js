/*
 * The opening countdown: T-100 to zero.
 * It ticks slowly for the first 5 seconds, then speeds up all the way to lift-off.
 * Every sound is made live with Web Audio, so there are no audio files to load.
 *
 * Browsers keep a page silent until the visitor interacts with it, so when sound is
 * blocked the clock holds at T-100 until they press the button.
 */
import { startMusic } from "./music.js?v=9";
export const SLOW = 5;        // seconds of slow ticking
const SLOW_STEP = 0.5;        // seconds per number while slow
const FAST = 3.4;             // seconds from there to zero
export const TOTAL = SLOW + FAST;
const SLOW_COUNT = SLOW / SLOW_STEP;
/** Seconds the numbers take to fall into the point where the black hole ignites */
export const COLLAPSE = 0.55;

/** The number on the clock, t seconds in. */
export function countAt(t) {
  if (t <= 0) return 100;
  if (t < SLOW) return 100 - Math.floor(t / SLOW_STEP);
  if (t >= TOTAL) return 0;
  const u = t - SLOW, left = 100 - SLOW_COUNT, steady = u / SLOW_STEP;
  return Math.max(0, Math.ceil(left - steady - (left - FAST / SLOW_STEP) * Math.pow(u / FAST, 2.4)));
}

function createSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ac = new AC();
  const out = ac.createGain();
  const limit = ac.createDynamicsCompressor();
  out.gain.value = 0.7;
  out.connect(limit).connect(ac.destination);

  const noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  let rumble = null, lastTick = 0;
  const env = (peak, at, len, attack) => {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    g.connect(out);
    return g;
  };
  const tone = (type, from, to, peak, len, wait = 0, attack = 0.004) => {
    const at = ac.currentTime + wait, o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + len);
    o.connect(env(peak, at, len, attack));
    o.start(at); o.stop(at + len + 0.05);
  };
  const hiss = (type, from, to, peak, len, wait = 0, attack = 0.004) => {
    const at = ac.currentTime + wait, s = ac.createBufferSource(), f = ac.createBiquadFilter();
    s.buffer = noise; s.loop = true;
    f.type = type;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + len);
    s.connect(f).connect(env(peak, at, len, attack));
    s.start(at); s.stop(at + len + 0.05);
  };

  /** The ship going past: a jet roar that swells, drops in pitch as it passes, and moves left to right */
  const flyby = (len) => {
    const t = ac.currentTime, near = t + len * 0.45, g = ac.createGain(), f = ac.createBiquadFilter();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.75, near);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    f.type = "lowpass"; f.Q.value = 1.5;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(2600, near);
    f.frequency.exponentialRampToValueAtTime(220, t + len);
    const n = ac.createBufferSource(); n.buffer = noise; n.loop = true; n.connect(f);
    for (const [hz, vol] of [[74, 0.3], [111, 0.16]]) {
      const o = ac.createOscillator(), v = ac.createGain();
      o.type = "sawtooth"; v.gain.value = vol;
      o.frequency.setValueAtTime(hz * 1.35, t);
      o.frequency.setValueAtTime(hz * 1.35, near - 0.15);
      o.frequency.exponentialRampToValueAtTime(hz * 0.7, near + 0.35);
      o.connect(v).connect(f); o.start(t); o.stop(t + len);
    }
    n.start(t); n.stop(t + len);
    f.connect(g);
    if (ac.createStereoPanner) {
      const pan = ac.createStereoPanner();
      pan.pan.setValueAtTime(-0.9, t);
      pan.pan.linearRampToValueAtTime(0.5, near + 0.3);
      pan.pan.linearRampToValueAtTime(0, t + len);
      g.connect(pan).connect(out);
    } else g.connect(out);
  };

  return {
    /** True once the browser lets the page make sound */
    async unlock(wait) {
      await Promise.race([ac.resume().catch(() => {}), new Promise((r) => setTimeout(r, wait))]);
      return ac.state === "running";
    },
    /** Engines: a low rumble that builds with the countdown */
    engines() {
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noise; s.loop = true;
      f.type = "lowpass"; f.frequency.value = 70;
      g.gain.value = 0.0001;
      s.connect(f).connect(g).connect(out);
      s.start();
      rumble = { s, f, g };
    },
    /** p: 0 while slow, rising to 1 at zero */
    tick(p) {
      const at = ac.currentTime;
      if (at - lastTick < 0.045) return;
      lastTick = at;
      if (p === 0) { tone("sine", 880, 860, 0.35, 0.14); hiss("highpass", 5000, 4000, 0.08, 0.03); }
      else tone("triangle", 620 + p * 1100, 600 + p * 1000, 0.2 + p * 0.08, 0.05);
    },
    build(p) {
      if (!rumble) return;
      rumble.g.gain.setTargetAtTime(0.12 + p * 0.7, ac.currentTime, 0.12);
      rumble.f.frequency.setTargetAtTime(70 + p * 420, ac.currentTime, 0.12);
    },
    /** Everything is pulled in, the hole ignites, then a deep hum settles as the disk forms */
    birth(at) {
      const pull = at - COLLAPSE;
      if (pull > 0.5) flyby(at);
      hiss("bandpass", 260, 5200, 0.45, COLLAPSE + 0.03, pull, COLLAPSE - 0.02);
      tone("sine", 70, 520, 0.28, COLLAPSE + 0.03, pull, COLLAPSE - 0.02);
      tone("sine", 120, 24, 0.95, 3.4, at);
      hiss("lowpass", 3200, 60, 0.8, 3.2, at);
      hiss("bandpass", 900, 180, 0.22, 2.4, at + 0.05, 0.3);
      for (const [f, v] of [[55, 0.3], [82.5, 0.16], [110.6, 0.1], [164, 0.05]]) tone("sine", f, f * 0.98, v, 4.8, at + 0.2, 1.3);
      this.fade(pull > 0.5 ? 0.45 : 0.12);
    },
    fade(time) {
      if (!rumble) return;
      rumble.g.gain.setTargetAtTime(0.0001, ac.currentTime, time);
      rumble.s.stop(ac.currentTime + time * 6);
      rumble = null;
    },
    mute(on) { out.gain.setTargetAtTime(on ? 0 : 0.7, ac.currentTime, 0.03); },
    close(after) { setTimeout(() => ac.close().catch(() => {}), after); },
  };
}

/**
 * Runs the countdown. onTune(true/false) brackets the slow part, while the black hole warms up unseen;
 * onBirth(skipped) fires on zero, with no gap, and returns the seconds until the hole ignites; target() is where the numbers fall to.
 */
export async function launch({ gsap, boot, target, onTune, onBirth }) {
  const q = (s) => boot.querySelector(s);
  const num = q("#bootN"), status = q("#bootS"), go = q("#bootGo"), quiet = q("#bootQuiet"), snd = q("#bootSnd"), skip = q("#bootSkip");
  const behind = [...document.querySelectorAll("main, .nav, .foot, .skip")];
  behind.forEach((el) => (el.inert = true));

  let sound = null, muted = false, shown = 100, ended = false, clock = null;
  try { sound = createSound(); } catch { /* no audio on this device: the countdown still runs */ }

  const finish = (skipped) => {
    if (ended) return;
    ended = true;
    clock?.kill();
    removeEventListener("keydown", onKey);
    const mid = q(".boot-mid"), big = q(".boot-n");
    gsap.killTweensOf(num);
    mid.style.transform = "";
    num.style.opacity = 1;
    onTune(false);
    const at = onBirth(skipped);
    if (!skipped) sound?.birth(at);
    const gone = () => { boot.remove(); behind.forEach((el) => (el.inert = false)); };
    const rest = [q(".boot-top"), q(".boot-l"), q(".boot-bar"), q(".boot-bot")];
    boot.style.pointerEvents = "none";
    if (skipped) { gsap.to(boot, { opacity: 0, duration: 0.35, ease: "power1.out", onComplete: gone }); return; }

    // each character falls into the same point, turning as it goes
    num.innerHTML = [...num.textContent].map((c) => `<i>${c}</i>`).join("");
    const to = target(), parts = [...num.children, big.querySelector("small")];
    const spots = parts.map((el) => { const r = el.getBoundingClientRect(); return [to.x - (r.left + r.width / 2), to.y - (r.top + r.height / 2)]; });
    const tl = gsap.timeline({ onComplete: gone }), wait = at - COLLAPSE;
    tl.to(rest, { opacity: 0, duration: 0.25, ease: "power1.out" }, 0)
      .to(boot, { backgroundColor: "rgba(8,10,18,0)", duration: 0.44, ease: "none" }, 0);
    parts.forEach((el, i) => {
      const len = COLLAPSE - 0.12 + i * 0.04;
      tl.to(el, { x: spots[i][0], duration: len, ease: "power2.in" }, wait)
        .to(el, { y: spots[i][1], scale: 0.01, rotate: 140, duration: len, ease: "power3.in" }, wait);
    });
    // the pass shakes the clock on its way by
    if (wait > 0.5) tl.to(mid, { keyframes: { x: [0, 5, -6, 5, -4, 2, 0], y: [0, -4, 4, -3, 2, -1, 0] }, duration: 0.6, ease: "none" }, wait * 0.42);
  };
  const leave = () => { sound?.fade(0.1); sound?.close(900); finish(true); };
  const onKey = (e) => { if (e.key === "Escape") leave(); };
  addEventListener("keydown", onKey);
  skip.onclick = leave;
  snd.onclick = () => {
    muted = !muted;
    sound?.mute(muted);
    snd.textContent = muted ? "Sound off" : "Sound on";
    snd.setAttribute("aria-pressed", String(!muted));
  };

  const start = (withSound) => {
    if (clock || ended) return;
    boot.classList.add("running");
    if (!withSound) { sound?.close(0); sound = null; snd.hidden = true; }
    sound?.engines();
    if (withSound) startMusic();
    onTune(true);
    let tuning = true;
    const t = { v: 0 }, mid = q(".boot-mid");
    status.textContent = "Calibrating gravity";
    clock = gsap.to(t, {
      v: TOTAL, duration: TOTAL, ease: "none",
      onUpdate: () => {
        const n = countAt(t.v), p = Math.min(1, Math.max(0, (t.v - SLOW) / FAST));
        sound?.build(p);
        if (tuning && p > 0) { tuning = false; onTune(false); }
        if (n !== shown) {
          shown = n;
          num.textContent = String(n).padStart(3, "0");
          q("#bootBar").style.transform = `scaleX(${(100 - n) / 100})`;
          const s = n > 95 ? "Calibrating gravity" : n > 90 ? "Plotting the route" : n > 45 ? "Warming the engines" : "Opening the wormhole";
          if (status.textContent !== s) status.textContent = s;
          if (n > 0) sound?.tick(p);
          if (p === 0) gsap.fromTo(num, { opacity: 0.45 }, { opacity: 1, duration: 0.4, ease: "power2.out" });
        }
        if (p > 0.35) { const a = (p - 0.35) * 7; mid.style.transform = `translate(${(Math.random() - 0.5) * a}px,${(Math.random() - 0.5) * a}px)`; }
      },
      onComplete: () => {
        clock = null;
        sound?.close(9000);
        finish(false);
      },
    });
  };

  // Sound already allowed: go straight away. Otherwise hold at T-100 for one press.
  if (!sound) return start(false);
  if (await sound.unlock(300)) return start(true);
  if (ended) return;
  boot.classList.add("hold");
  status.textContent = "Ready for launch";
  go.onclick = async () => { const ok = await sound.unlock(600); boot.classList.remove("hold"); start(ok); };
  quiet.onclick = () => { boot.classList.remove("hold"); start(false); };
  go.focus({ preventScroll: true });
}
