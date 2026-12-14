import { createBlackHole } from "./blackhole.js";

const S = window.SITE;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FINE = matchMedia("(pointer: fine)").matches;
const SMALL = matchMedia("(max-width: 760px)").matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - t, 3);
/** Text from the EDIT ME block goes into HTML: escape it. */
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const safeUrl = (u) => (/^(https?:|mailto:|\/)/i.test(u || "") ? u : "");

/* ======================= content from the EDIT ME block ======================= */
const toast = (m) => { const t = $("#toast"); t.textContent = m; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 2800); };
const dlg = $("#dlg");
const show = (html) => { $("#dc").innerHTML = html; dlg.showModal(); };
$("#x").onclick = () => dlg.close();
dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };

$$("[data-img]").forEach((b) => {
  const src = S.IMG[b.dataset.img];
  b.querySelector("img").src = src;
  b.dataset.cursor = "View";
  b.onclick = () => show(`<img src="${esc(src)}" alt="${esc(b.dataset.cap)}"><p style="margin:1rem auto 0;text-align:center">${esc(b.dataset.cap)}</p>`);
});
$$(".pn").forEach((b) => {
  b.dataset.cursor = "Open";
  b.onclick = () => { const d = S.DEEP[b.dataset.k]; show(`<h3>${esc(d[0])}</h3><p>${esc(d[1])}</p>`); };
  b.addEventListener("pointermove", (e) => {
    const r = b.getBoundingClientRect();
    b.style.setProperty("--mx", `${e.clientX - r.left}px`);
    b.style.setProperty("--my", `${e.clientY - r.top}px`);
  });
});

$("#lrn").innerHTML = Object.entries(S.SKILLS).map(([k, v]) =>
  `<details class="fx"><summary>${esc(k)}</summary><div class="tags">${v.map((x) => `<b>${esc(x)}</b>`).join("")}<b class="add">+ add yours</b></div></details>`).join("");

$("#rail").innerHTML = S.PROJECTS.map((p) => {
  const gh = safeUrl(p.github), demo = safeUrl(p.demo), img = safeUrl(p.image);
  const live = /live/i.test(p.status || "");
  return `<article class="pj"><div class="viz">${img ? `<img src="${esc(img)}" alt="${esc(p.title)} screenshot" loading="lazy">` : "project visual"}</div>
  <span class="st${live ? " live" : ""}">${esc(p.status)}</span><h3>${esc(p.title)}</h3><p>${esc(p.desc)}</p>
  <div class="tags">${(p.tech || []).map((x) => `<b>${esc(x)}</b>`).join("")}</div>
  <div class="links">${gh ? `<a href="${esc(gh)}" target="_blank" rel="noopener">GitHub ↗</a>` : ""}${demo ? `<a href="${esc(demo)}" target="_blank" rel="noopener">Live demo ↗</a>` : ""}</div></article>`;
}).join("") + `<article class="pj soon"><span class="st">Coming soon</span><h3>More experiments, projects, and ideas coming soon.</h3><p>Everything I build will land here, one honest project at a time.</p></article>`;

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

$("#soc").innerHTML = Object.entries(S.LINKS).map(([k, v]) => {
  const u = safeUrl(v);
  return `<a href="${esc(u || "#contact")}" data-k="${esc(k)}" ${u && !u.startsWith("mailto") ? 'target="_blank" rel="noopener"' : ""}>${esc(k)}</a>`;
}).join("");
$$("#soc a").forEach((a) => (a.onclick = (e) => { if (!safeUrl(S.LINKS[a.dataset.k])) { e.preventDefault(); toast(`${a.dataset.k} link not added yet`); } }));

/* 100 teams, 8th place lit */
$("#dots").innerHTML = Array.from({ length: 100 }, (_, i) => `<i${i === 7 ? ' class="me-slot"' : ""}></i>`).join("");

/* Headings: wrap each word so it can rise from behind a mask */
$$(".split").forEach((h) => {
  const words = h.textContent.trim().split(/\s+/);
  h.setAttribute("aria-label", words.join(" "));
  h.innerHTML = words.map((w) => `<span class="w" aria-hidden="true"><i>${esc(w)}</i></span>`).join(" ");
});
const quote = $("#quote p");
quote.innerHTML = quote.textContent.trim().split(/\s+/).map((w) => `<span class="q">${esc(w)}</span>`).join(" ");

/* ======================= nav ======================= */
const nav = $("#nav"), mb = $("#mb");
mb.onclick = () => { const o = nav.classList.toggle("open"); mb.setAttribute("aria-expanded", o); mb.textContent = o ? "Close" : "Menu"; };
$$("#menu a").forEach((a) => a.addEventListener("click", () => { nav.classList.remove("open"); mb.textContent = "Menu"; mb.setAttribute("aria-expanded", false); }));

/* Section tint behind the page */
const ti = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) $("#glow").style.setProperty("--tint", e.target.dataset.tint); }), { rootMargin: "-45% 0px -45% 0px" });
$$("section[data-tint]").forEach((s) => ti.observe(s));

/* ======================= 2D star field (everywhere outside the black hole) ======================= */
let scrollY_ = 0;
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
    g.clearRect(0, 0, W, H);
    for (const s of stars) {
      const yy = (((s.y - scrollY_ * s.z * 0.3 * D) % H) + H) % H;
      g.globalAlpha = RM ? 0.6 : 0.3 + 0.45 * Math.abs(Math.sin((t / 1800) * s.z + s.p));
      g.fillStyle = s.z > 0.86 ? "#D6A96B" : "#EAE8E2";
      g.beginPath(); g.arc(s.x, yy, s.r, 0, 6.3); g.fill();
    }
    if (!RM) requestAnimationFrame(draw);
  };
  size(); addEventListener("resize", size); requestAnimationFrame(draw);
}

/* ======================= cursor ======================= */
if (FINE && !RM) {
  const c = $("#cur"), label = c.firstElementChild;
  let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y;
  document.body.classList.add("cc");
  addEventListener("mousemove", (e) => { x = e.clientX; y = e.clientY; c.style.opacity = 1; });
  document.addEventListener("mouseleave", () => (c.style.opacity = 0));
  (function loop() { cx += (x - cx) * 0.2; cy += (y - cy) * 0.2; c.style.transform = `translate(${cx}px,${cy}px)`; requestAnimationFrame(loop); })();
  document.addEventListener("mouseover", (e) => {
    const t = e.target.closest("[data-cursor]");
    c.classList.toggle("lbl", !!t);
    label.textContent = t ? t.dataset.cursor : "";
    c.classList.toggle("big", !t && !!e.target.closest("a,button,summary"));
  });
}

/* ======================= black hole ======================= */
const canvas = $("#bh");
const bh = canvas.getContext ? createBlackHole(canvas, { quality: SMALL ? 0.75 : 1 }) : null;
if (!bh) root.classList.add("no-gl");

/* ======================= motion ======================= */
const gsap = window.gsap, ST = window.ScrollTrigger;
if (!gsap || !ST) {
  // Libraries failed to load: show everything as a plain page
  root.classList.remove("js");
  if (bh) { canvas.style.opacity = 1; bh.still(); }
} else if (RM) {
  root.classList.remove("js");
  if (bh) { canvas.style.opacity = 1; bh.view.dist = 26; bh.still(); }
  $$(".dots i")[7].classList.add("me");
  $("#cnt").textContent = "08 / 100";
} else {
  run();
}

function run() {
  gsap.registerPlugin(ST);
  gsap.defaults({ ease: "expo.out", duration: 1.2 });

  /* smooth scrolling, driven by GSAP's clock so ScrollTrigger stays in step */
  const lenis = window.Lenis ? new window.Lenis({ lerp: 0.09, smoothWheel: true }) : null;
  if (lenis) {
    lenis.on("scroll", ST.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    $$('a[href^="#"]').forEach((a) => a.addEventListener("click", (e) => {
      const id = a.getAttribute("href");
      if (id.length < 2 || !$(id)) return;
      e.preventDefault();
      lenis.scrollTo(id, { offset: id === "#home" ? 0 : -10, duration: 1.6 });
    }));
  } else root.classList.add("no-smooth");

  /* progress bar, nav shading, hide on the way down */
  gsap.to("#prog", { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 0.3 } });
  let lastY = 0;
  ST.create({
    start: 0, end: "max",
    onUpdate: (s) => {
      const y = s.scroll();
      scrollY_ = y;
      nav.classList.toggle("sc", y > 40);
      nav.classList.toggle("hide", y > innerHeight * 1.2 && y > lastY + 2 && !nav.classList.contains("open"));
      if (y < lastY - 2) nav.classList.remove("hide");
      lastY = y;
    },
  });

  /* ---------- hero: the camera falls towards the hole as you scroll ---------- */
  const heroWords = $$("#home h1 .w > i");
  const intro = gsap.timeline({ delay: 0.15 });
  const k = { intro: bh ? 0 : 1, hero: 0, leave: 0, contact: 0 };
  if (bh) intro.to(k, { intro: 1, duration: 2.6, ease: "power2.inOut" }, 0);
  intro
    .to(heroWords, { y: 0, stagger: 0.09, duration: 1.6 }, bh ? 0.7 : 0.1)
    .to("#home .fx", { opacity: 1, y: 0, stagger: 0.12, duration: 1.4 }, bh ? 1.25 : 0.5)
    .from(".coord", { opacity: 0, letterSpacing: "0.6em", duration: 1.8 }, bh ? 1.0 : 0.3)
    .from(".scrollhint", { opacity: 0, y: 12, duration: 1 }, bh ? 1.8 : 0.8)
    .from("#nav", { y: -30, opacity: 0, duration: 1.2 }, bh ? 1.4 : 0.4);

  // One pinned timeline: the hero holds still while the camera falls in and the words lift away
  gsap.timeline({ scrollTrigger: { trigger: "#home", start: "top top", end: "+=110%", pin: true, scrub: 0.6, onUpdate: (s) => (k.hero = s.progress) } })
    .to("#heroIn", { yPercent: -30, scale: 0.9, opacity: 0, ease: "power2.in", duration: 0.75 }, 0)
    .fromTo(".scrollhint", { opacity: 1 }, { opacity: 0, duration: 0.15, ease: "none", immediateRender: false }, 0)
    .to({}, { duration: 0.25 });
  ST.create({ trigger: "#about", start: "top 95%", end: "top 50%", scrub: true, onUpdate: (s) => (k.leave = s.progress) });
  ST.create({ trigger: "#contact", start: "top 95%", end: "center 60%", scrub: true, onUpdate: (s) => (k.contact = s.progress) });

  if (bh) {
    const v = bh.view, sm = { hero: 0, contact: 0 };
    gsap.ticker.add(() => {
      sm.hero = lerp(sm.hero, k.hero, 0.12);
      sm.contact = lerp(sm.contact, k.contact, 0.12);
      const heroVis = k.intro * (1 - k.leave);
      const vis = Math.max(heroVis, sm.contact);
      if (sm.contact > 0.001 && heroVis < 0.01) {
        // The closing scene: the hole rises from below the words, seen almost edge-on
        const c = ease(sm.contact);
        v.dist = lerp(46, SMALL ? 30 : 24, c); v.elev = lerp(0.12, 0.05, c); v.azim = lerp(1.9, 2.35, c);
        v.tilt = 0; v.shiftX = 0; v.shiftY = lerp(-1.25, SMALL ? -0.62 : -0.55, c);
        v.stars = 1; v.disk = 1; v.spin = 0.8;
      } else {
        const h = ease(sm.hero);
        // Poster framing at rest (the hole above the name), diving into the centre as you scroll
        v.dist = lerp(SMALL ? 40 : 30, SMALL ? 13 : 11, h) + (1 - k.intro) * 16;
        v.elev = lerp(0.1, 0.46, h); v.azim = lerp(0.55, 1.35, h); v.tilt = 0;
        v.shiftX = 0; v.shiftY = lerp(SMALL ? 0.42 : 0.4, 0, ease(clamp(h * 1.3)));
        v.stars = clamp(k.intro * 1.6); v.disk = clamp(k.intro * 1.3 - 0.2); v.spin = 1 + h * 1.6;
      }
      canvas.style.opacity = vis.toFixed(3);
      if (vis > 0.004) bh.start(); else bh.stop();
    });
  }

  /* nav: highlight the section in view (created after the hero pin so positions include it) */
  $$("main section[id]").forEach((sec) => {
    const link = $(`#menu a[href="#${sec.id}"]`);
    if (link) ST.create({ trigger: sec, start: "top 50%", end: "bottom 50%", onToggle: (s) => link.classList.toggle("on", s.isActive) });
  });

  /* ---------- headings and text ---------- */
  $$(".split").forEach((h) => {
    if (h.closest("#home")) return;
    gsap.to($$(".w > i", h), { y: 0, stagger: 0.07, duration: 1.3, scrollTrigger: { trigger: h, start: "top 86%" } });
  });
  ST.batch($$(".fx").filter((e) => !e.closest("#home")), {
    start: "top 90%",
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, stagger: 0.09, duration: 1.2, overwrite: true }),
  });

  /* facts: each rule draws across, then its row settles in */
  const rows = $$("#facts div");
  gsap.set(rows, { "--ln": 0 });
  gsap.from($$("#facts dt, #facts dd"), { opacity: 0, x: -12, stagger: 0.05, duration: 1, scrollTrigger: { trigger: "#facts", start: "top 82%" } });
  gsap.to(rows, { "--ln": 1, stagger: 0.08, duration: 1.4, ease: "power3.inOut", scrollTrigger: { trigger: "#facts", start: "top 82%" } });

  /* the quote lights up word by word as you read down */
  gsap.to("#quote .q", { opacity: 1, stagger: 0.1, ease: "none", scrollTrigger: { trigger: "#quote", start: "top 82%", end: "bottom 48%", scrub: 0.5 } });

  /* ---------- journey: the route draws on as you scroll, milestones light up ---------- */
  gsap.to("#tlFill", { height: "100%", ease: "none", scrollTrigger: { trigger: "#tl", start: "top 62%", end: "bottom 62%", scrub: 0.4 } });
  const logYr = $("#logYr");
  $$(".ms").forEach((m) => {
    const yr = (m.querySelector(".yr").textContent.match(/\d{4}/) || [""])[0];
    const now = /→/.test(m.querySelector(".yr").textContent);
    ST.create({
      trigger: m, start: "top 62%",
      onEnter: () => { m.classList.add("on"); logYr.textContent = now ? "Now" : yr; },
      onLeaveBack: () => { m.classList.remove("on"); const prev = m.previousElementSibling?.querySelector?.(".yr"); if (prev) logYr.textContent = (prev.textContent.match(/\d{4}/) || [""])[0]; },
    });
  });

  /* ---------- line art draws itself ---------- */
  const strokes = (svg) => $$("path, circle, ellipse, rect, line, polyline", svg).filter((el) => !el.hasAttribute("fill") && !el.hasAttribute("stroke-dasharray") && !el.closest(".nd"));
  const prepDraw = (svg) => { const els = strokes(svg); els.forEach((el) => { el.setAttribute("pathLength", "1"); el.style.strokeDasharray = "1"; el.style.strokeDashoffset = "1"; }); return els; };

  $$("#pns .pn").forEach((pn, i) => {
    const els = prepDraw($("svg", pn));
    const tl = gsap.timeline({ scrollTrigger: { trigger: "#pns", start: "top 78%" } });
    tl.from(pn, { opacity: 0, y: 70, duration: 1.4, delay: i * 0.12 }, 0)
      .to(els, { strokeDashoffset: 0, duration: 2.4, stagger: 0.06, ease: "power2.inOut" }, 0.25 + i * 0.12)
      .from($$("i, h3", pn), { opacity: 0, y: 20, stagger: 0.08 }, 0.6 + i * 0.12);
  });

  /* ---------- achievements: a field of 100 teams, one of them lit ---------- */
  const dots = $$("#dots i"), cnt = $("#cnt");
  const counter = { n: 0 };
  gsap.timeline({ scrollTrigger: { trigger: "#dots", start: "top 85%" } })
    .from(dots, { scale: 0, opacity: 0, duration: 0.6, ease: "back.out(2)", stagger: { each: 0.008, from: "start" } })
    .to(counter, { n: 8, duration: 1.4, ease: "power3.out", onUpdate: () => (cnt.textContent = `${String(Math.round(counter.n)).padStart(2, "0")} / 100`) }, 0.2)
    .add(() => dots[7].classList.add("me"), 0.9)
    .fromTo(dots[7], { scale: 1 }, { scale: 1.9, duration: 0.35, yoyo: true, repeat: 1, ease: "power2.out" }, 0.9);

  /* ---------- projects ---------- */
  gsap.from(".pj", { opacity: 0, x: 80, stagger: 0.12, duration: 1.4, scrollTrigger: { trigger: "#rail", start: "top 82%" } });
  $$(".pj .viz img").forEach((img) => gsap.fromTo(img, { yPercent: -6 }, { yPercent: 6, ease: "none", scrollTrigger: { trigger: img.closest(".pj"), start: "top bottom", end: "bottom top", scrub: true } }));

  /* ---------- beyond: tiles open from below, drawings draw, light parallax ---------- */
  $$(".g").forEach((g, i) => {
    const svg = $("svg", g);
    const els = svg ? prepDraw(svg) : [];
    const tl = gsap.timeline({ scrollTrigger: { trigger: g, start: "top 90%" } });
    tl.fromTo(g, { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.4, ease: "expo.inOut", delay: (i % 3) * 0.08 }, 0);
    if (els.length) tl.to(els, { strokeDashoffset: 0, duration: 1.8, stagger: 0.07, ease: "power2.inOut" }, 0.6);
    tl.from($$("h3, p", g), { opacity: 0, y: 16, stagger: 0.08 }, 0.8);
    if (!SMALL) gsap.to(g, { y: (i % 2 ? -1 : 1) * 24, ease: "none", scrollTrigger: { trigger: "#gal", start: "top bottom", end: "bottom top", scrub: true } });
  });

  /* social links lean towards the cursor */
  if (FINE) $$(".soc a, .brand").forEach((a) => {
    a.addEventListener("pointermove", (e) => {
      const r = a.getBoundingClientRect();
      gsap.to(a, { x: (e.clientX - r.left - r.width / 2) * 0.3, y: (e.clientY - r.top - r.height / 2) * 0.4, duration: 0.5, ease: "power3.out" });
    });
    a.addEventListener("pointerleave", () => gsap.to(a, { x: 0, y: 0, duration: 0.8, ease: "elastic.out(1, .4)" }));
  });

  /* Images and fonts change heights: re-measure once everything has loaded */
  addEventListener("load", () => ST.refresh());
  document.fonts?.ready.then(() => ST.refresh());
}
