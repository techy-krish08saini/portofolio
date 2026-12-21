import { createBlackHole } from "./blackhole.js?v=12";
import { launch, COLLAPSE } from "./launch.js?v=12";

const S = window.SITE;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FINE = matchMedia("(pointer: fine)").matches;
const SMALL = matchMedia("(max-width: 760px)").matches;
const WIDE = matchMedia("(min-width: 901px)").matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - t, 3);
/** Text from content.js goes into HTML: always escaped, links only from an allow-list of schemes. */
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const safeUrl = (u) => (/^(https:|mailto:|\/(?!\/))/i.test(String(u || "").trim()) ? String(u).trim() : "");
const ext = (u) => (u && !u.startsWith("mailto") && !u.startsWith("/") ? ' target="_blank" rel="noopener noreferrer"' : "");

/* ======================= content ======================= */
const toast = (m) => { const t = $("#toast"); t.textContent = m; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 2800); };
const dlg = $("#dlg");
const show = (html) => { $("#dc").innerHTML = html; dlg.showModal(); };
$("#x").onclick = () => dlg.close();
dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };

$$("[data-img]").forEach((b) => {
  const src = safeUrl(S.IMG[b.dataset.img]);
  b.querySelector("img").src = src;
  b.dataset.cursor = "View";
  b.onclick = () => show(`<img src="${esc(src)}" alt="${esc(b.dataset.cap)}"><p class="cap">${esc(b.dataset.cap)}</p>`);
});
$$(".pn").forEach((b) => {
  b.dataset.cursor = "Open";
  b.onclick = () => { const d = S.DEEP[b.dataset.k]; show(`<h3>${esc(d[0])}</h3><p>${esc(d[1])}</p>`); };
});

/* learning: one card per area, a small dial for how much is filled in */
$("#lrn").innerHTML = Object.entries(S.SKILLS).map(([k, v], i) =>
  `<article class="sk fx"><svg class="sk-m" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19"/><circle class="v" cx="22" cy="22" r="19" pathLength="1" data-v="${Math.min(v.length, 4) / 4}"/></svg>
  <span class="sk-n">${String(i + 1).padStart(2, "0")}</span><h3>${esc(k)}</h3>
  <div class="tags">${v.map((x) => `<b>${esc(x)}</b>`).join("")}<b class="add">+ more soon</b></div></article>`).join("");

/* projects: a stack of cards */
$("#stack").innerHTML = S.PROJECTS.map((p, i) => {
  const gh = safeUrl(p.github), demo = safeUrl(p.demo), img = safeUrl(p.image);
  const live = /live/i.test(p.status || "");
  return `<article class="pj"><div class="viz">${img ? `<img src="${esc(img)}" alt="${esc(p.title)} screenshot" loading="lazy">` : "project visual"}</div>
  <div class="pj-b"><p class="pj-i">Project ${String(i + 1).padStart(2, "0")}</p><span class="st${live ? " live" : ""}">${esc(p.status)}</span><h3>${esc(p.title)}</h3><p>${esc(p.desc)}</p>
  <div class="tags">${(p.tech || []).map((x) => `<b>${esc(x)}</b>`).join("")}</div>
  <div class="links">${demo ? `<a href="${esc(demo)}"${ext(demo)}>Live demo ↗</a>` : ""}${gh ? `<a href="${esc(gh)}"${ext(gh)}>GitHub ↗</a>` : ""}</div></div></article>`;
}).join("") + `<article class="pj soon"><div class="pj-b"><span class="st">Coming soon</span><h3>More experiments, projects, and ideas coming soon.</h3><p>Everything I build will land here, one honest project at a time.</p></div></article>`;

/* Line drawings for the "Beyond" tiles, in the same hand as the interest panels */
const ART = {
  Travelling: `<svg viewBox="0 0 200 140"><path class="a" d="M24 112 C 70 20, 130 20, 176 70" stroke-dasharray="3 6"/><circle cx="24" cy="112" r="4"/><circle cx="176" cy="62" r="7"/><path d="M176 69v14"/><path d="M150 34l14-6-4 14-4-4z" class="a"/></svg>`,
  Trekking: `<svg viewBox="0 0 200 140"><path d="M10 128L70 46l26 34 30-50 64 98z"/><path d="M58 62l12-16 12 16M114 50l12-20 12 20" stroke-opacity=".5"/><path class="a" d="M40 128l18-14 14 6 16-20 14 4 12-24 8 4" stroke-dasharray="2 5"/><path class="a" d="M126 30V12l12 5-12 5"/></svg>`,
  Football: `<svg viewBox="0 0 200 140"><circle cx="128" cy="70" r="40"/><path d="M128 52l17 12-6 20h-22l-6-20zM128 52V30M145 64l20-7M139 84l12 18M117 84l-12 18M111 64l-20-7"/><path class="a" d="M14 120 C 40 120, 60 104, 82 90" stroke-dasharray="3 6"/></svg>`,
  Badminton: `<svg viewBox="0 0 120 140"><path d="M40 20l40 0-8 62H48z"/><path d="M50 20l4 62M60 20v62M70 20l-4 62M44 48h32" stroke-opacity=".55"/><path class="a" d="M48 82h24v12a12 12 0 0 1-24 0z"/></svg>`,
  Swimming: `<svg viewBox="0 0 200 140"><path d="M10 70q22-16 45 0t45 0 45 0 45 0"/><path d="M10 96q22-16 45 0t45 0 45 0 45 0" stroke-opacity=".6"/><path d="M10 122q22-16 45 0t45 0 45 0 45 0" stroke-opacity=".35"/><circle class="a" cx="120" cy="40" r="9"/><path class="a" d="M70 52c16-8 30-10 42-6"/></svg>`,
  Photography: `<svg viewBox="0 0 200 140"><circle cx="100" cy="70" r="50"/><path d="M100 20l24 44M150 70l-50 6M128 112L100 70M72 112l28-42M50 70l52-6M76 26l26 44" stroke-opacity=".6"/><circle class="a" cx="100" cy="70" r="14"/></svg>`,
  Movies: `<svg viewBox="0 0 200 140"><rect x="20" y="36" width="160" height="68" rx="3"/><path d="M20 50h160M20 90h160" stroke-opacity=".6"/><path d="M34 40v6M54 40v6M74 40v6M94 40v6M114 40v6M134 40v6M154 40v6M34 94v6M54 94v6M74 94v6M94 94v6M114 94v6M134 94v6M154 94v6" class="a"/><path class="a" d="M92 60l18 10-18 10z"/></svg>`,
};
$("#gal").innerHTML = S.GALLERY.map((g) => {
  const img = safeUrl(g[2]);
  const art = img ? "" : (ART[g[0]] || "").replace("<svg ", '<svg class="draw" aria-hidden="true" ');
  return `<figure class="g">${img ? `<img src="${esc(img)}" alt="${esc(g[0])}" loading="lazy">` : art}<div><h3>${esc(g[0])}</h3><p>${esc(g[1])}</p></div></figure>`;
}).join("");
const mqRun = S.GALLERY.map((g) => `<span>${esc(g[0])}</span>`).join("");
$("#mq").innerHTML = mqRun + mqRun;

const links = Object.entries(S.LINKS).map(([k, v]) => {
  const u = safeUrl(v);
  return `<a href="${esc(u || "#contact")}" data-k="${esc(k)}"${ext(u)}>${esc(k)} <span aria-hidden="true">↗</span></a>`;
}).join("");
$("#soc").innerHTML = links;
$("#menuSoc").innerHTML = links;
$$("[data-k]").forEach((a) => a.tagName === "A" && (a.onclick = (e) => { if (!safeUrl(S.LINKS[a.dataset.k])) { e.preventDefault(); toast(`${a.dataset.k} link not added yet`); } }));

/* 100 teams, 8th place lit */
$("#dots").innerHTML = Array.from({ length: 100 }, (_, i) => `<i${i === 7 ? ' class="me-slot"' : ""}></i>`).join("");

/* chapter HUD */
const sections = $$("main section[id]");
$("#hudDots").innerHTML = sections.map((s, i) => `<li data-i="${i}">${String(i).padStart(2, "0")}<i></i></li>`).join("");

/* Headings: words rise from behind a mask; the hero name goes letter by letter */
$$(".split").forEach((h) => {
  const words = h.textContent.trim().split(/\s+/);
  h.setAttribute("aria-label", words.join(" "));
  h.innerHTML = words.map((w) => `<span class="w" aria-hidden="true"><i>${esc(w)}</i></span>`).join(" ");
});
$$(".chars").forEach((h) => {
  const words = h.textContent.trim().split(/\s+/);
  h.setAttribute("aria-label", words.join(" "));
  h.innerHTML = words.map((w) => `<span class="w" aria-hidden="true">${[...w].map((c) => `<span class="c">${esc(c)}</span>`).join("")}</span>`).join(" ");
});
const wordsOf = (el, cls) => { el.innerHTML = el.textContent.trim().split(/\s+/).map((w) => `<span class="${cls}">${esc(w)}</span>`).join(" "); };
wordsOf($("#quote p"), "q");
$$(".reveal").forEach((p) => wordsOf(p, "rw"));

/* Gurugram time, everywhere it's shown */
const clockFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
const tick = () => { const t = clockFmt.format(new Date()); $$("[data-clock]").forEach((c) => (c.textContent = t)); };
tick(); setInterval(tick, 15000);

/* ======================= menu ======================= */
const nav = $("#nav"), mb = $("#mb"), menu = $("#menu");
let lenis = null;
const setMenu = (open) => {
  root.classList.toggle("menu-open", open);
  mb.setAttribute("aria-expanded", open);
  menu.setAttribute("aria-hidden", !open);
  $(".mb-l", mb).textContent = open ? "Close" : "Menu";
  $$("a", menu).forEach((a) => (a.tabIndex = open ? 0 : -1));
  if (open) { lenis?.stop(); $("a", menu).focus({ preventScroll: true }); } else lenis?.start();
};
setMenu(false);
mb.onclick = () => setMenu(!root.classList.contains("menu-open"));
addEventListener("keydown", (e) => { if (e.key === "Escape" && root.classList.contains("menu-open")) { setMenu(false); mb.focus(); } });
$$("#menu ol a").forEach((a, i) => (a.style.transitionDelay = `${0.08 + i * 0.035}s`));

/* section tint behind the page */
const ti = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) $("#glow").style.setProperty("--tint", e.target.dataset.tint); }), { rootMargin: "-45% 0px -45% 0px" });
sections.forEach((s) => ti.observe(s));

/* ======================= 2D star field ======================= */
let scrollY_ = 0, calm = false;
{
  const cv = $("#sky"), g = cv.getContext("2d");
  let W, H, D, stars = [];
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const size = () => {
    D = Math.min(devicePixelRatio || 1, 2);
    W = cv.width = innerWidth * D; H = cv.height = innerHeight * D;
    stars = Array.from({ length: Math.round((innerWidth * innerHeight) / 6500) }, () => ({ x: rnd() * W, y: rnd() * H, r: (rnd() * 1.1 + 0.3) * D, z: rnd() * 0.8 + 0.2, p: rnd() * 6 }));
  };
  const draw = (t) => {
    if (calm) { requestAnimationFrame(draw); return; }
    g.clearRect(0, 0, W, H);
    for (const s of stars) {
      const yy = (((s.y - scrollY_ * s.z * 0.3 * D) % H) + H) % H;
      g.globalAlpha = RM ? 0.6 : 0.3 + 0.45 * Math.abs(Math.sin((t / 1800) * s.z + s.p));
      g.fillStyle = s.z > 0.86 ? "#D6A96B" : "#EAE8E2";
      g.beginPath(); g.arc(s.x, yy, s.r, 0, 6.3); g.fill();
    }
    if (!RM && !document.hidden) requestAnimationFrame(draw);
  };
  size(); addEventListener("resize", size); requestAnimationFrame(draw);
  document.addEventListener("visibilitychange", () => !document.hidden && !RM && requestAnimationFrame(draw));
}

/* ======================= cursor ======================= */
if (FINE && !RM) {
  const c = $("#cur"), label = c.firstElementChild;
  let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y;
  document.body.classList.add("cc");
  addEventListener("mousemove", (e) => { x = e.clientX; y = e.clientY; c.style.opacity = 1; });
  document.addEventListener("mouseleave", () => (c.style.opacity = 0));
  (function loop() { cx += (x - cx) * 0.22; cy += (y - cy) * 0.22; c.style.transform = `translate(${cx}px,${cy}px)`; requestAnimationFrame(loop); })();
  document.addEventListener("mouseover", (e) => {
    const t = e.target.closest("[data-cursor]");
    c.classList.toggle("lbl", !!t);
    label.textContent = t ? t.dataset.cursor : "";
    c.classList.toggle("big", !t && !!e.target.closest("a,button,summary"));
  });
}

/* ======================= black hole + floating objects ======================= */
const canvas = $("#bh");
const bh = canvas.getContext ? createBlackHole(canvas, { quality: SMALL ? 0.75 : 1 }) : null;
if (!bh) root.classList.add("no-gl");

let scene = null;
const ANCHORS = [
  { sel: "#about", kind: "station", x: 0.72, y: 420, z: -1.5, s: 1.05 },
  { sel: "#interests", kind: "football", x: 0.74, y: 300, z: 0.5, s: 0.8 },
  { sel: "#achievements", kind: "crystal", x: 0.78, y: 300, z: 0, s: 0.9 },
  { sel: "#learning", kind: "lattice", x: 0.76, y: 300, z: -0.5, s: 1 },
  { sel: "#projects", kind: "tesseract", x: 0.76, y: 300, z: 0, s: 0.9 },
  { sel: "#beyond", kind: "planet", x: 0.74, y: 260, z: -1, s: 1 },
];
const loadScene = async (still) => {
  try {
    const { createScene } = await import("./scene.js?v=12");
    const cv = $("#objs");
    scene = createScene(cv, ANCHORS.map((a) => ({ ...a, x: SMALL ? Math.sign(a.x) * 0.55 : a.x, el: $(a.sel) })), { small: SMALL, still, aimY: SMALL ? 0.42 : 0.4 });
    if (!scene) return;
    cv.classList.add("on");
    if (still) scene.still(); else if (!calm) scene.start(); else scene.resting = true;
    window.ScrollTrigger?.addEventListener("refresh", () => scene.measure());
  } catch { /* WebGL or module load failed: the page is complete without it */ }
};

/* ======================= motion ======================= */
const gsap = window.gsap, ST = window.ScrollTrigger;
if (!gsap || !ST) {
  root.classList.remove("js");
  if (bh) { canvas.style.opacity = 1; bh.still(); }
  $("#boot")?.remove();
} else if (RM) {
  root.classList.remove("js");
  if (bh) { canvas.style.opacity = 1; bh.view.dist = 26; bh.still(); }
  $$(".dots i")[7].classList.add("me");
  $$(".sk-m .v").forEach((v) => (v.style.strokeDashoffset = 1 - v.dataset.v));
  loadScene(true);
  sections.forEach((sec, i) => new IntersectionObserver(([e]) => e.isIntersecting && setChapter(i), { rootMargin: "-50% 0px -50% 0px" }).observe(sec));
} else {
  run();
}

function setChapter(i, scramble) {
  const name = sections[i].dataset.ch;
  $("#navN").textContent = String(i).padStart(2, "0");
  if (scramble && window.ScrambleTextPlugin) gsap.to("#navT", { duration: 0.8, scrambleText: { text: name, chars: "upperCase", speed: 0.6 } });
  else $("#navT").textContent = name;
  $$("#hudDots li").forEach((li, j) => li.classList.toggle("on", j === i));
  $$("#menu ol a").forEach((a) => a.classList.toggle("on", a.getAttribute("href") === `#${sections[i].id}`));
}

function run() {
  gsap.registerPlugin(ST);
  if (window.ScrambleTextPlugin) gsap.registerPlugin(window.ScrambleTextPlugin);
  gsap.defaults({ ease: "expo.out", duration: 1.2 });

  /* smooth scrolling, on GSAP's clock so ScrollTrigger stays in step */
  lenis = window.Lenis ? new window.Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.95 }) : null;
  if (lenis) {
    lenis.on("scroll", ST.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  } else root.classList.add("no-smooth");
  $$('a[href^="#"]').forEach((a) => a.addEventListener("click", (e) => {
    const id = a.getAttribute("href");
    if (id.length < 2 || !$(id)) return;
    e.preventDefault();
    const go = () => (lenis ? lenis.scrollTo(id, { offset: 0, duration: 1.8, easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) }) : $(id).scrollIntoView());
    if (root.classList.contains("menu-open")) { setMenu(false); setTimeout(go, 350); } else go();
  }));

  /* progress bar, nav shading, hide on the way down */
  gsap.to("#prog", { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 0.3 } });
  let lastY = 0;
  ST.create({
    start: 0, end: "max",
    onUpdate: (s) => {
      const y = s.scroll();
      scrollY_ = y;
      nav.classList.toggle("sc", y > 40);
      if (!root.classList.contains("menu-open")) {
        nav.classList.toggle("hide", y > innerHeight * 1.2 && y > lastY + 4);
        if (y < lastY - 4) nav.classList.remove("hide");
      }
      lastY = y;
    },
  });

  /* ---------- boot sequence, then the hero ---------- */
  const boot = $("#boot");
  const k = { intro: bh ? 0 : 1, show: bh ? 0 : 1, spin: 0, tune: false, hero: 0, leave: 0, contact: 0 };
  const heroIn = gsap.timeline({ paused: true });
  heroIn
    .to("#home h1 .c", { y: 0, rotate: 0, opacity: 1, stagger: 0.045, duration: 1.4 }, bh ? 0.6 : 0.1)
    .to("#home .fx", { opacity: 1, y: 0, stagger: 0.12, duration: 1.4 }, bh ? 1.2 : 0.5)
    .from(".coord", { opacity: 0, letterSpacing: "0.6em", duration: 1.8 }, bh ? 0.9 : 0.3)
    .from(".hero-meta p", { opacity: 0, y: 16, stagger: 0.1, duration: 1.2 }, bh ? 1.5 : 0.7)
    .from(".scrollhint", { opacity: 0, y: 12, duration: 1 }, bh ? 1.8 : 0.8)
    .from(".hud", { opacity: 0, duration: 1.2 }, bh ? 1.3 : 0.4)
    .from("#nav > *", { y: -30, opacity: 0, stagger: 0.08, duration: 1.2 }, bh ? 1.3 : 0.4);

  const heroShift = SMALL ? 0.42 : 0.4;

  /* The ship sweeps past and dives into one point. There the black hole is born: the point ignites, a shock wave bends the stars, the horizon opens
     and the gas unwinds into the disk. Other moving layers rest meanwhile, so the frames all go here. */
  function birth(skipped) {
    const flight = !skipped && bh ? scene?.flight : null;
    const at = skipped ? 0.1 : flight ? flight.time : COLLAPSE;
    const settle = () => { calm = false; root.classList.remove("birth"); if (!document.hidden) { if (scene) scene.resting = false; scene?.start(); } if (bh) bh.view.steady = false; };
    const words = () => heroIn.play();
    if (!bh) { gsap.delayedCall(skipped ? 0 : at, () => { words(); lenis?.start(); }); return at; }
    const v = bh.view;
    calm = true;
    root.classList.add("birth");
    scene?.stop();
    if (scene) scene.resting = true;
    Object.assign(v, { steady: true, horizon: 0, reach: 0.04, twist: 46, flash: 0, wave: 0 });
    Object.assign(k, { show: 1, intro: 0, spin: 7, gas: 0, sky: 0 });
    const tl = gsap.timeline({ onComplete: settle });
    tl.to(k, { sky: 1, duration: 0.9, ease: "power1.inOut" }, 0)
      .to(v, { flash: 0.3, duration: at, ease: "power3.in" }, 0)
      .to(v, { flash: 1.5, duration: 0.09, ease: "power2.out" }, at)
      .to(v, { flash: 0, duration: 2.1, ease: "power2.out" }, at + 0.09)
      .to(v, { wave: 1, duration: 2.1, ease: "power2.out" }, at)
      .to(v, { horizon: 1, duration: 2.2, ease: "power2.inOut" }, at + 0.05)
      .to(k, { gas: 1, duration: 0.9, ease: "power1.inOut" }, at + 0.1)
      .to(v, { reach: 1, duration: 2.9, ease: "power2.out" }, at + 0.1)
      .to(v, { twist: 0, duration: 3.6, ease: "power2.out" }, at + 0.1)
      .to(k, { spin: 0, duration: 3.6, ease: "power2.out" }, at + 0.1)
      .to(k, { intro: 1, duration: 3.4, ease: "power2.out" }, at)
      .add(words, at + 0.9)
      .add(() => lenis?.start(), at + 1.9);
    if (flight) {
      const f = { p: 0 };
      root.classList.add("flight");
      flight.measure();
      tl.to(f, { p: 1, duration: at, ease: "none", onUpdate: () => flight.draw(f.p), onComplete: () => { flight.clear(); root.classList.remove("flight"); } }, 0);
    }
    if (skipped) tl.timeScale(1.7);
    return at;
  }

  if (boot && getComputedStyle(boot).display !== "none") {
    if (!location.hash) { history.scrollRestoration = "manual"; scrollTo(0, 0); }
    lenis?.stop();
    launch({
      gsap, boot,
      target: () => ({ x: innerWidth / 2, y: innerHeight * (0.5 - heroShift / 2) }),
      onTune: (on) => { k.tune = on; if (bh) bh.view.tuning = on; },
      onBirth: birth,
    });
  } else {
    boot?.remove();
    birth(true);
  }
  loadScene(false);

  // the hero holds still while the camera falls in and the words lift away
  gsap.timeline({ scrollTrigger: { trigger: "#home", start: "top top", end: "+=110%", pin: true, scrub: 0.6, onUpdate: (s) => (k.hero = s.progress) } })
    .to("#heroIn", { yPercent: -30, scale: 0.9, opacity: 0, ease: "power2.in", duration: 0.75 }, 0)
    .to(".hero-meta, .scrollhint", { opacity: 0, duration: 0.2, ease: "none" }, 0)
    .to({}, { duration: 0.25 });
  ST.create({ trigger: "#about", start: "top 95%", end: "top 50%", scrub: true, onUpdate: (s) => (k.leave = s.progress) });
  ST.create({ trigger: "#contact", start: "top 95%", end: "center 60%", scrub: true, onUpdate: (s) => (k.contact = s.progress) });

  if (bh) {
    const v = bh.view, sm = { hero: 0, contact: 0 };
    gsap.ticker.add(() => {
      sm.hero = lerp(sm.hero, k.hero, 0.12);
      sm.contact = lerp(sm.contact, k.contact, 0.12);
      const heroVis = k.show * (1 - k.leave);
      const vis = Math.max(heroVis, sm.contact);
      if (sm.contact > 0.001 && heroVis < 0.01) {
        const c = ease(sm.contact);
        v.dist = lerp(46, SMALL ? 30 : 24, c); v.elev = lerp(0.12, 0.05, c); v.azim = lerp(1.9, 2.35, c);
        v.tilt = 0; v.shiftX = 0; v.shiftY = lerp(-1.25, SMALL ? -0.62 : -0.55, c);
        v.stars = 1; v.disk = 1; v.spin = 0.8;
      } else {
        const h = ease(sm.hero);
        v.dist = lerp(SMALL ? 40 : 30, SMALL ? 13 : 11, h) + (1 - k.intro) * 16;
        v.elev = lerp(0.1, 0.46, h); v.azim = lerp(0.55, 1.35, h); v.tilt = 0;
        v.shiftX = 0; v.shiftY = lerp(heroShift, 0, ease(clamp(h * 1.3)));
        v.stars = k.sky ?? 1; v.disk = k.gas ?? 1; v.spin = 1 + h * 1.6 + k.spin;
      }
      canvas.style.opacity = vis.toFixed(3);
      if (vis > 0.004 || k.tune) bh.start(); else bh.stop();
    });
  }
  /* the floating objects follow the smoothed scroll; scroll speed spins them */
  gsap.ticker.add(() => scene?.update(lenis ? lenis.scroll : scrollY, lenis ? lenis.velocity : 0));

  /* ---------- journey: scroll down, travel sideways ---------- */
  const track = $("#track"), logYr = $("#logYr"), ghost = $("#ghostYr");
  const msList = $$(".ms");
  const yearOf = (m) => (/→/.test(m.querySelector(".yr").textContent) ? "Now" : (m.querySelector(".yr").textContent.match(/\d{4}/) || [""])[0]);
  const setYear = (y) => { if (logYr.textContent === y) return; logYr.textContent = y; gsap.fromTo(ghost, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.9, onStart: () => (ghost.textContent = y) }); };
  if (WIDE) {
    const dist = () => track.scrollWidth - innerWidth;
    const travel = gsap.to(track, { x: () => -dist(), ease: "none", scrollTrigger: { trigger: "#journey", start: "top top", end: () => `+=${dist()}`, pin: true, scrub: 0.8, invalidateOnRefresh: true, anticipatePin: 1 } });
    gsap.to("#routeFill", { scaleX: 1, ease: "none", scrollTrigger: { trigger: "#journey", start: "top top", end: () => `+=${dist()}`, scrub: 0.8, invalidateOnRefresh: true } });
    msList.forEach((m, i) => {
      ST.create({
        trigger: m, containerAnimation: travel, start: "left 70%",
        onEnter: () => { m.classList.add("on"); setYear(yearOf(m)); },
        onLeaveBack: () => { m.classList.remove("on"); if (msList[i - 1]) setYear(yearOf(msList[i - 1])); },
      });
      gsap.from(m, { y: (i % 2 ? 1 : -1) * 40, rotate: (i % 2 ? 1 : -1) * 2, ease: "none", scrollTrigger: { trigger: m, containerAnimation: travel, start: "left right", end: "left 40%", scrub: true } });
    });
  } else {
    msList.forEach((m) => ST.create({ trigger: m, start: "top 70%", onEnter: () => { m.classList.add("on"); setYear(yearOf(m)); } }));
  }

  /* nav + HUD: the chapter in view (made after the pins, so positions include them) */
  sections.forEach((sec, i) => ST.create({ trigger: sec, start: "top 50%", end: "bottom 50%", onToggle: (s) => s.isActive && setChapter(i, true) }));
  setChapter(0);

  /* ---------- headings and text ---------- */
  $$(".split").forEach((h) => gsap.to($$(".w > i", h), { y: 0, stagger: 0.06, duration: 1.3, scrollTrigger: { trigger: h, start: "top 88%" } }));
  $$("[data-scr]").forEach((s) => {
    const txt = s.textContent;
    ST.create({ trigger: s, start: "top 90%", once: true, onEnter: () => gsap.to(s, { duration: 1.1, scrambleText: { text: txt, chars: "▪▫+-ABCDEFGHIJKLMNOPQRSTUVWXYZ", revealDelay: 0.2, speed: 0.5 } }) });
  });
  ST.batch($$(".fx").filter((e) => !e.closest("#home")), {
    start: "top 90%",
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, stagger: 0.09, duration: 1.2, overwrite: true }),
  });

  /* ---------- about ---------- */
  $$(".reveal").forEach((p) => gsap.to($$(".rw", p), { opacity: 1, stagger: 0.08, ease: "none", scrollTrigger: { trigger: p, start: "top 82%", end: "bottom 55%", scrub: 0.5 } }));
  const rows = $$("#facts div");
  gsap.set(rows, { "--ln": 0 });
  gsap.timeline({ scrollTrigger: { trigger: "#idcard", start: "top 82%" } })
    .from("#idcard", { rotateX: -24, rotateY: 18, y: 80, opacity: 0, transformPerspective: 1000, duration: 1.6 }, 0)
    .to(rows, { "--ln": 1, stagger: 0.08, duration: 1.4, ease: "power3.inOut" }, 0.3)
    .from($$("#facts dt, #facts dd"), { opacity: 0, x: -12, stagger: 0.04, duration: 1 }, 0.4);
  gsap.to("#quote .q", { opacity: 1, stagger: 0.1, ease: "none", scrollTrigger: { trigger: "#quote", start: "top 82%", end: "bottom 48%", scrub: 0.5 } });

  /* ---------- line art draws itself ---------- */
  const strokes = (svg) => $$("path, circle, ellipse, rect, line, polyline", svg).filter((el) => !el.hasAttribute("fill") && !el.hasAttribute("stroke-dasharray") && !el.closest(".nd"));
  const prepDraw = (svg) => { const els = strokes(svg); els.forEach((el) => { el.setAttribute("pathLength", "1"); el.style.strokeDasharray = "1"; el.style.strokeDashoffset = "1"; }); return els; };

  /* ---------- interests: cards deal in like a hand, then tilt under the pointer ---------- */
  const pns = $$("#pns .pn");
  pns.forEach((pn, i) => {
    const els = prepDraw($("svg", pn));
    gsap.timeline({ scrollTrigger: { trigger: "#pns", start: "top 80%" } })
      .from(pn, { opacity: 0, y: 120, rotateY: -38 + i * 6, rotateX: 14, z: -260, transformOrigin: "50% 100%", duration: 1.7, ease: "expo.out", delay: i * 0.1 }, 0)
      .to(els, { strokeDashoffset: 0, duration: 2.4, stagger: 0.06, ease: "power2.inOut" }, 0.3 + i * 0.1)
      .from($$("i, h3, .pn-n", pn), { opacity: 0, y: 20, stagger: 0.08 }, 0.6 + i * 0.1);
  });

  /* ---------- achievements: a field of 100 teams, one of them lit ---------- */
  const dots = $$("#dots i"), cnt = $("#cnt");
  const counter = { n: 0 };
  gsap.timeline({ scrollTrigger: { trigger: "#dots", start: "top 85%" } })
    .from(dots, { scale: 0, opacity: 0, duration: 0.6, ease: "back.out(2)", stagger: { each: 0.008, grid: [5, 20], from: "random" } })
    .to(counter, { n: 8, duration: 1.4, ease: "power3.out", onUpdate: () => (cnt.textContent = `${String(Math.round(counter.n)).padStart(2, "0")} / 100`) }, 0.2)
    .add(() => dots[7].classList.add("me"), 0.9)
    .fromTo(dots[7], { scale: 1 }, { scale: 1.9, duration: 0.35, yoyo: true, repeat: 1, ease: "power2.out" }, 0.9);

  /* ---------- learning: dials fill ---------- */
  $$(".sk-m .v").forEach((v) => gsap.to(v, { strokeDashoffset: 1 - v.dataset.v, duration: 1.8, ease: "power3.inOut", scrollTrigger: { trigger: v, start: "top 88%" } }));

  /* ---------- projects: each card settles back as the next slides over it ---------- */
  const cards = $$(".pj");
  if (WIDE) cards.forEach((c, i) => {
    const next = cards[i + 1];
    if (!next) return;
    gsap.to(c, { scale: 0.92, opacity: 0.35, ease: "none", scrollTrigger: { trigger: next, start: "top bottom", end: "top 12%", scrub: true } });
  });
  $$(".pj .viz img").forEach((img) => gsap.fromTo(img, { yPercent: -6 }, { yPercent: 6, ease: "none", scrollTrigger: { trigger: img.closest(".pj"), start: "top bottom", end: "bottom top", scrub: true } }));
  gsap.from(cards, { y: 100, opacity: 0, stagger: 0.15, duration: 1.4, scrollTrigger: { trigger: "#stack", start: "top 85%" } });

  /* ---------- beyond: a marquee that follows the scroll's speed and direction ---------- */
  const mq = $("#mq");
  const loop = gsap.to(mq, { xPercent: -50, ease: "none", duration: 38, repeat: -1 });
  let dir = 1;
  gsap.ticker.add(() => {
    const vel = lenis ? lenis.velocity : 0;
    if (Math.abs(vel) > 0.5) dir = Math.sign(vel);
    loop.timeScale(lerp(loop.timeScale(), dir * (1 + Math.min(Math.abs(vel) * 0.25, 6)), 0.1));
  });
  $$(".g").forEach((g, i) => {
    const svg = $("svg", g);
    const els = svg ? prepDraw(svg) : [];
    const tl = gsap.timeline({ scrollTrigger: { trigger: g, start: "top 90%" } });
    tl.fromTo(g, { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.4, ease: "expo.inOut", delay: (i % 3) * 0.08 }, 0);
    if (els.length) tl.to(els, { strokeDashoffset: 0, duration: 1.8, stagger: 0.07, ease: "power2.inOut" }, 0.6);
    tl.from($$("h3, p", g), { opacity: 0, y: 16, stagger: 0.08 }, 0.8);
    if (!SMALL) gsap.to(g, { y: (i % 2 ? -1 : 1) * 24, ease: "none", scrollTrigger: { trigger: "#gal", start: "top bottom", end: "bottom top", scrub: true } });
  });

  /* ---------- pointer: tilt and magnetism ---------- */
  if (FINE) {
    const tilt = (el, amt) => {
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
        gsap.to(el, { rotateY: px * amt, rotateX: -py * amt, transformPerspective: 900, duration: 0.6, ease: "power3.out" });
        el.style.setProperty("--mx", `${e.clientX - r.left}px`); el.style.setProperty("--my", `${e.clientY - r.top}px`);
        el.style.setProperty("--gx", `${(px + 0.5) * 100}%`); el.style.setProperty("--gy", `${(py + 0.5) * 100}%`);
      });
      el.addEventListener("pointerleave", () => gsap.to(el, { rotateY: 0, rotateX: 0, duration: 1.2, ease: "elastic.out(1, .5)" }));
    };
    pns.forEach((p) => tilt(p, 10));
    tilt($("#idcard"), 12);
    $$(".sk").forEach((s) => tilt(s, 6));
    $$(".soc a, .brand, .mb, .pj .links a, .totop").forEach((a) => {
      a.addEventListener("pointermove", (e) => {
        const r = a.getBoundingClientRect();
        gsap.to(a, { x: (e.clientX - r.left - r.width / 2) * 0.3, y: (e.clientY - r.top - r.height / 2) * 0.4, duration: 0.5, ease: "power3.out" });
      });
      a.addEventListener("pointerleave", () => gsap.to(a, { x: 0, y: 0, duration: 0.8, ease: "elastic.out(1, .4)" }));
    });
  }

  /* images and fonts change heights: re-measure once everything has loaded */
  addEventListener("load", () => ST.refresh());
  document.fonts?.ready.then(() => ST.refresh());
}
