"use client";

// "The mood": the pause between the hero and the paper box, pinned while you scroll.
//   - two diagonal caution-tape bands of slogans cross the screen
//   - the bearded bust rises, smoke curling off his joint
//   - GRATEFUL drops in behind him letter by letter, then flips to EXCITED,
//     while the handwritten line writes itself in underneath
//   - stickers slap on around him with a bounce; grab them and throw them around
//   - the ember flares, the bust glitches, and the coral halftone spreads out from the ember
//   - the whole thing dims into the deep dark the paper box story starts in
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// where the ember sits on the bust image (fractions of its width and height)
const EMBER = { x: 0.22, y: 0.619 };
const TAPE = "Stay toasted ✦ Roll slow ✦ No cap ✦ Vibe check ✦ Light it, live it ✦ ";
const STICKERS = [
  { id: "cap", kind: "round", text: "No\ncap", x: 14, y: 30, r: -14 },
  { id: "slow", kind: "pill", text: "Roll slow", x: 76, y: 24, r: 8 },
  { id: "vibes", kind: "burst", text: "100%\nvibes", x: 80, y: 60, r: 12 },
  { id: "main", kind: "ticket", text: "Main character energy", x: 9, y: 64, r: -6 },
  { id: "swear", kind: "bubble", text: "#%*@", x: 66, y: 41, r: -8 },
  { id: "adult", kind: "stamp", text: "18+ only", x: 26, y: 16, r: 10 },
];

// Smoke: soft puffs that swell, curl and fade as they rise off the ember.
function startSmoke(canvas, stage, emberEl, heat) {
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const puff = document.createElement("canvas");
  puff.width = puff.height = 128;
  const pc = puff.getContext("2d");
  const g = pc.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(240,236,250,0.55)");
  g.addColorStop(0.45, "rgba(225,220,240,0.22)");
  g.addColorStop(1, "rgba(220,215,235,0)");
  pc.fillStyle = g;
  pc.fillRect(0, 0, 128, 128);

  let W = 0;
  let H = 0;
  const size = () => {
    W = stage.clientWidth;
    H = stage.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  };
  size();
  const ro = new ResizeObserver(size);
  ro.observe(stage);

  const parts = [];
  let visible = false;
  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
  io.observe(stage);
  let raf;
  let last = performance.now();
  let acc = 0;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!visible || document.hidden) return;
    const sr = stage.getBoundingClientRect();
    const er = emberEl.getBoundingClientRect();
    const ex = er.left + er.width / 2 - sr.left;
    const ey = er.top + er.height / 2 - sr.top;
    const h = heat.current;
    acc += dt * (5 + 14 * h);
    while (acc > 1 && parts.length < 140) {
      acc -= 1;
      parts.push({ x: ex, y: ey, vx: -6 - Math.random() * 10, vy: -(26 + Math.random() * 30 + h * 30), r: 4 + Math.random() * 4, life: 0, max: 3 + Math.random() * 2.5, ph: Math.random() * 6.28, a: 0.5 + h * 0.5 });
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const t = now / 1000;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life += dt;
      if (p.life > p.max) {
        parts.splice(i, 1);
        continue;
      }
      const k = p.life / p.max;
      p.x += (p.vx + Math.sin(t * 1.3 + p.ph + p.life * 1.6) * (8 + 26 * k)) * dt;
      p.y += p.vy * dt;
      p.vy *= 0.996;
      p.r += dt * (14 + 22 * k);
      ctx.globalAlpha = p.a * Math.sin(Math.PI * Math.min(1, k * 1.15)) * 0.55;
      ctx.drawImage(puff, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
    ctx.globalAlpha = 1;
  };
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
  };
}

// Stickers you can grab and throw: they keep a little momentum and tilt as they fly.
function makeDraggable(el) {
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;
  let drag = null;
  let raf = 0;
  const apply = (tilt = 0) => {
    el.style.translate = `${x}px ${y}px`;
    el.style.rotate = `${tilt}deg`;
  };
  const glide = () => {
    vx *= 0.92;
    vy *= 0.92;
    x += vx;
    y += vy;
    apply(Math.max(-14, Math.min(14, vx * 1.2)));
    if (Math.abs(vx) + Math.abs(vy) > 0.3) raf = requestAnimationFrame(glide);
    else apply(0);
  };
  const down = (e) => {
    cancelAnimationFrame(raf);
    drag = { px: e.clientX, py: e.clientY, x, y, t: performance.now() };
    el.setPointerCapture(e.pointerId);
    el.classList.add("grab");
  };
  const move = (e) => {
    if (!drag) return;
    const nx = drag.x + e.clientX - drag.px;
    const ny = drag.y + e.clientY - drag.py;
    vx = nx - x;
    vy = ny - y;
    x = nx;
    y = ny;
    apply(Math.max(-14, Math.min(14, vx * 1.5)));
  };
  const up = () => {
    if (!drag) return;
    drag = null;
    el.classList.remove("grab");
    raf = requestAnimationFrame(glide);
  };
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  return () => {
    cancelAnimationFrame(raf);
    el.removeEventListener("pointerdown", down);
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", up);
    el.removeEventListener("pointercancel", up);
  };
}

const Word = ({ text, className }) => (
  <div className={`mood-big ${className}`} aria-hidden="true">
    {text.split("").map((ch, i) => (
      <span key={i}>{ch}</span>
    ))}
  </div>
);

export default function Mood() {
  const root = useRef(null);
  const stage = useRef(null);
  const ember = useRef(null);
  const smoke = useRef(null);
  const heat = useRef(0);

  useEffect(() => smoke.current && startSmoke(smoke.current, stage.current, ember.current, heat), []);
  useEffect(() => {
    const offs = [...root.current.querySelectorAll(".stk")].map(makeDraggable);
    return () => offs.forEach((f) => f());
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const q = gsap.utils.selector(root);
    // the coral spreads out from wherever the ember is on screen
    const aim = () => {
      const sr = stage.current.getBoundingClientRect();
      const er = ember.current.getBoundingClientRect();
      stage.current.style.setProperty("--ex", `${er.left + er.width / 2 - sr.left}px`);
      stage.current.style.setProperty("--ey", `${er.top + er.height / 2 - sr.top}px`);
    };
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: root.current, start: "top top", end: "bottom bottom", scrub: 0.6, onUpdate: aim, onRefresh: aim },
      });
      tl
        // the tapes slide across the whole way through
        .fromTo(q(".tape.a .tape-run"), { xPercent: 0 }, { xPercent: -25, duration: 1 }, 0)
        .fromTo(q(".tape.b .tape-run"), { xPercent: -25 }, { xPercent: 0, duration: 1 }, 0)
        // the bust rises
        .fromTo(q(".mood-bust"), { xPercent: -50, yPercent: -12, scale: 0.84, opacity: 0 }, { xPercent: -50, yPercent: -50, scale: 1, opacity: 1, duration: 0.2, ease: "power2.out" }, 0)
        .fromTo(q(".mood-kicker"), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.06 }, 0.04)
        // GRATEFUL drops in, letter by letter
        .fromTo(q(".mood-big.one span"), { yPercent: -130, rotate: () => gsap.utils.random(-30, 30), opacity: 0 }, { yPercent: 0, rotate: () => gsap.utils.random(-6, 6), opacity: 1, duration: 0.05, stagger: 0.012, ease: "back.out(2)" }, 0.08)
        .fromTo(q(".mood-q1"), { clipPath: "inset(-20% 100% -20% 0%)" }, { clipPath: "inset(-20% 0% -20% 0%)", duration: 0.16 }, 0.14)
        // ... and flips to EXCITED
        .to(q(".mood-big.one span"), { yPercent: 130, rotate: () => gsap.utils.random(-40, 40), opacity: 0, duration: 0.05, stagger: 0.008, ease: "power2.in" }, 0.32)
        .fromTo(q(".mood-big.two span"), { yPercent: -130, rotate: () => gsap.utils.random(-30, 30), opacity: 0 }, { yPercent: 0, rotate: () => gsap.utils.random(-6, 6), opacity: 1, duration: 0.05, stagger: 0.012, ease: "back.out(2)" }, 0.36)
        .fromTo(q(".mood-q2"), { clipPath: "inset(-20% 100% -20% 0%)" }, { clipPath: "inset(-20% 0% -20% 0%)", duration: 0.16 }, 0.36)
        // stickers slap on
        .fromTo(q(".stk i"), { scale: 2.4, opacity: 0, rotate: () => gsap.utils.random(-50, 50) }, { scale: 1, opacity: 1, rotate: 0, duration: 0.04, stagger: 0.035, ease: "back.out(3)" }, 0.22)
        // the ember flares, the bust glitches
        .to(heat, { current: 1, duration: 0.08 }, 0.54)
        .fromTo(q(".mood-ember"), { scale: 1, opacity: 0.85 }, { scale: 2.6, opacity: 1, duration: 0.08 }, 0.54)
        .fromTo(q(".mood-bust"), { "--g": 0 }, { "--g": 1, duration: 0.03, repeat: 3, yoyo: true }, 0.55)
        // the coral spreads from the ember; the tapes swap colours
        .fromTo(q(".mood-coral"), { "--r": "0%" }, { "--r": "150%", duration: 0.24, ease: "power2.in" }, 0.6)
        .to(q(".tape.b"), { backgroundColor: "#3a2f5f", color: "#f6f0dc", duration: 0.06 }, 0.7)
        .to(q(".mood-big.two"), { color: "#ffd23f", duration: 0.06 }, 0.7)
        .to(q(".mood-bust"), { scale: 1.05, duration: 0.22 }, 0.6)
        .to(q(".mood-ember"), { scale: 1.4, opacity: 0.9, duration: 0.1 }, 0.74)
        // and the whole thing dims into the deep dark of the paper box story
        .fromTo(q(".mood-out"), { opacity: 0 }, { opacity: 1, duration: 0.1 }, 0.9);
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section className="mood" id="mood" ref={root} aria-label="Grateful for where I am at. Excited for where I am going.">
      <div className="sticky mood-stage" ref={stage}>
        <div className="mood-bg" aria-hidden="true" />
        <div className="mood-coral" aria-hidden="true" />

        <Word text="Grateful" className="one" />
        <Word text="Excited" className="two" />

        <div className="tape a" aria-hidden="true"><div className="tape-run">{TAPE.repeat(6)}</div></div>
        <div className="tape b" aria-hidden="true"><div className="tape-run">{TAPE.repeat(6)}</div></div>

        <p className="mood-kicker"><span>N° 01</span> The mood <em>· grab a sticker</em></p>

        <div className="mood-bust" aria-hidden="true">
          <img src="/hero/thinker.webp" alt="" draggable="false" />
          <i className="mood-ember" ref={ember} style={{ left: `${EMBER.x * 100}%`, top: `${EMBER.y * 100}%` }} />
        </div>
        <canvas className="mood-smoke" ref={smoke} aria-hidden="true" />

        <div className="mood-quote" aria-hidden="true">
          <img className="mood-q1" src="/hero/quote-1.webp" alt="" draggable="false" />
          <img className="mood-q2" src="/hero/quote-2.webp" alt="" draggable="false" />
        </div>

        {STICKERS.map((s) => (
          <div className={`stk ${s.kind}`} key={s.id} style={{ left: `${s.x}%`, top: `${s.y}%`, "--r": `${s.r}deg` }} aria-hidden="true">
            {/* drag moves the sticker, the tilt layer holds its resting angle, the slap animates the face */}
            <span className="st-tilt">
              <i>
                {s.text.split("\n").map((line, k) => (
                  <b key={k}>{line}</b>
                ))}
              </i>
            </span>
          </div>
        ))}

        <div className="mood-out" aria-hidden="true" />
      </div>
    </section>
  );
}
