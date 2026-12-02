"use client";

// "The mood": a quiet pause between the hero and the paper box, pinned while you scroll.
// Near-black, one bust, one line. A thin burn line runs across the screen; as you scroll an
// ember travels along it, leaving ash behind, and each word of the line above lights up as the
// ember reaches it. The bust's joint burns brighter and smokes more as it goes. At the end the
// ember flares and the scene dims into the paper box story.
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// where the ember sits on the bust image (fractions of its width and height)
const EMBER = { x: 0.22, y: 0.619 };
const LINES = ["Grateful for where I am at.", "Excited for where I’m going."];
const WORDS = LINES.map((l) => l.split(" "));
const COUNT = WORDS.flat().length;

// Smoke: soft puffs that swell, curl and fade as they rise off the ember.
function startSmoke(canvas, stage, emberEl, heat) {
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const puff = document.createElement("canvas");
  puff.width = puff.height = 128;
  const pc = puff.getContext("2d");
  const g = pc.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(235,230,245,0.5)");
  g.addColorStop(0.45, "rgba(220,215,235,0.18)");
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
    acc += dt * (3 + 12 * h);
    while (acc > 1 && parts.length < 120) {
      acc -= 1;
      parts.push({ x: ex, y: ey, vx: -5 - Math.random() * 8, vy: -(22 + Math.random() * 26 + h * 26), r: 3 + Math.random() * 3, life: 0, max: 3 + Math.random() * 2.5, ph: Math.random() * 6.28, a: 0.4 + h * 0.5 });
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
      p.x += (p.vx + Math.sin(t * 1.3 + p.ph + p.life * 1.6) * (6 + 22 * k)) * dt;
      p.y += p.vy * dt;
      p.vy *= 0.996;
      p.r += dt * (11 + 18 * k);
      ctx.globalAlpha = p.a * Math.sin(Math.PI * Math.min(1, k * 1.15)) * 0.5;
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

export default function Mood() {
  const root = useRef(null);
  const stage = useRef(null);
  const ember = useRef(null);
  const smoke = useRef(null);
  const heat = useRef(0);

  useEffect(() => smoke.current && startSmoke(smoke.current, stage.current, ember.current, heat), []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const q = gsap.utils.selector(root);
    const words = q(".mw");
    const ctx = gsap.context(() => {
      // the bust and the label arrive
      gsap
        .timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: root.current, start: "top top", end: "bottom bottom", scrub: 0.6 } })
        .fromTo(q(".mood-bust"), { xPercent: -50, yPercent: -40, opacity: 0, scale: 0.92 }, { xPercent: -50, yPercent: -50, opacity: 1, scale: 1, duration: 0.14, ease: "power2.out" }, 0)
        .fromTo(q(".mood-kicker, .mood-count"), { opacity: 0 }, { opacity: 1, duration: 0.06 }, 0.04)
        .fromTo(q(".mood-line"), { opacity: 0 }, { opacity: 1, duration: 0.06 }, 0.06)
        .fromTo(q(".mood-out"), { opacity: 0 }, { opacity: 1, duration: 0.1 }, 0.9);
      // the burn: the ember travels the line from 12% to 88% of the way through
      ScrollTrigger.create({
        trigger: root.current,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          const b = gsap.utils.clamp(0, 1, (self.progress - 0.12) / 0.76);
          stage.current.style.setProperty("--burn", b.toFixed(4));
          heat.current = Math.min(1, b * 1.4);
          const lit = Math.round(b * COUNT);
          words.forEach((w, i) => w.classList.toggle("on", i < lit));
          stage.current.classList.toggle("flare", self.progress > 0.86);
          const n = stage.current.querySelector(".mood-count b");
          if (n) n.textContent = String(Math.round(b * 100)).padStart(2, "0");
        },
      });
    }, root);
    return () => ctx.revert();
  }, []);

  let n = 0;
  return (
    <section className="mood" id="mood" ref={root} aria-label={LINES.join(" ")}>
      <div className="sticky mood-stage" ref={stage}>
        <p className="mood-kicker">N° 02 <span>— the mood</span></p>
        <p className="mood-count" aria-hidden="true"><b>00</b>%</p>

        <div className="mood-bust" aria-hidden="true">
          <img src="/hero/thinker.webp" alt="" draggable="false" />
          <i className="mood-ember" ref={ember} style={{ left: `${EMBER.x * 100}%`, top: `${EMBER.y * 100}%` }} />
        </div>
        <canvas className="mood-smoke" ref={smoke} aria-hidden="true" />

        <div className="mood-words" aria-hidden="true">
          {WORDS.map((line, li) => (
            <p key={li}>
              {line.map((w) => (
                <span className="mw" key={n++}>{w} </span>
              ))}
            </p>
          ))}
        </div>

        {/* the burn line: ash behind the ember, fresh paper ahead */}
        <div className="mood-line" aria-hidden="true">
          <i className="ml-ash" />
          <i className="ml-ember" />
        </div>

        <div className="mood-out" aria-hidden="true" />
      </div>
    </section>
  );
}
