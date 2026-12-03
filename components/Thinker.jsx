"use client";

// "The thinker": the section after the hero, pinned while you scroll. A marble bust with a
// lit joint, in the middle of the smoke. Its ember glows and breathes, and real smoke curls up
// off it. On the left, the line and the way to the papers; on the right, a few slow thoughts
// that turn over as you scroll, and what is in every pack. Clean, quiet, lots of room.
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// where the ember sits on the bust image (fractions of its width and height)
const EMBER = { x: 0.2218, y: 0.63 };
const THOUGHTS = [
  { q: "Grateful for where I am at. Excited for where I’m going.", by: "Herbal Communication" },
  { q: "Don’t chase. Attract. What is yours will find you.", by: "Toasted Blues" },
  { q: "Tired, but I have goals.", by: "Midnight Munchies" },
  { q: "Chai on a rainy day. One puff at a time.", by: "Bombay Blaze" },
];
const FACTS = [
  ["Ultra thin", "Burns slow and even"],
  ["Chemical free", "Nothing but paper"],
  ["32 leaves & tips", "In every pack"],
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
  g.addColorStop(0.45, "rgba(225,220,240,0.2)");
  g.addColorStop(1, "rgba(225,220,240,0)");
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
    const s = er.width / 12; // smoke scales with the bust
    const h = heat.current;
    acc += dt * (4 + 10 * h);
    while (acc > 1 && parts.length < 120) {
      acc -= 1;
      parts.push({ x: ex, y: ey, vx: (-6 - Math.random() * 8) * s, vy: -(22 + Math.random() * 24 + h * 20) * s, r: (3 + Math.random() * 3) * s, life: 0, max: 3 + Math.random() * 2.5, ph: Math.random() * 6.28, a: 0.45 + h * 0.4 });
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
      p.x += (p.vx + Math.sin(t * 1.3 + p.ph + p.life * 1.6) * (6 + 22 * k) * s) * dt;
      p.y += p.vy * dt;
      p.vy *= 0.996;
      p.r += dt * (11 + 18 * k) * s;
      ctx.globalAlpha = p.a * Math.sin(Math.PI * Math.min(1, k * 1.15)) * 0.8;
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

export default function Thinker({ jump }) {
  const root = useRef(null);
  const stage = useRef(null);
  const ember = useRef(null);
  const smoke = useRef(null);
  const heat = useRef(0.3);
  const [n, setN] = useState(0);

  useEffect(() => smoke.current && startSmoke(smoke.current, stage.current, ember.current, heat), []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const q = gsap.utils.selector(root);
    let cur = 0;
    const ctx = gsap.context(() => {
      // everything settles in as the section scrolls up
      gsap
        .timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: root.current, start: "top 85%", end: "top top", scrub: 0.6 } })
        .fromTo(q(".tk-bust"), { yPercent: 16, opacity: 0, scale: 0.94 }, { yPercent: 0, opacity: 1, scale: 1 }, 0)
        .fromTo(q(".tk-copy > *"), { y: 40, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.06 }, 0.25)
        .fromTo(q(".tk-side > *"), { y: 40, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.06 }, 0.35);
      // the thoughts turn over, and the ember burns hotter, as you scroll through
      ScrollTrigger.create({
        trigger: root.current,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          const p = self.progress;
          stage.current.style.setProperty("--tp", p.toFixed(4));
          heat.current = 0.3 + 0.7 * p;
          const k = Math.min(THOUGHTS.length - 1, Math.floor(p * THOUGHTS.length * 0.999));
          if (k !== cur) {
            cur = k;
            setN(k);
          }
        },
      });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section className="thinker" id="thinker" ref={root} aria-label="The thinker">
      <div className="sticky tk" ref={stage}>
        <div className="tk-glow" aria-hidden="true" />

        <div className="tk-bust" aria-hidden="true">
          <div className="tk-bust-in">
            <img src="/hero/thinker-joint.webp" alt="" draggable="false" />
            <i className="tk-ember" ref={ember} style={{ left: `${EMBER.x * 100}%`, top: `${EMBER.y * 100}%` }} />
          </div>
        </div>
        <canvas className="tk-smoke" ref={smoke} aria-hidden="true" />

        <div className="tk-copy">
          <p className="tk-kicker">
            <span>N° 02</span> The thinker
          </p>
          <h2 className="tk-title">
            <span>Light up.</span>
            <em>Think slow.</em>
          </h2>
          <p className="tk-body">Ultra-thin, chemical-free papers for the moments that don’t need rushing. Roll one, sit back, let the big thoughts arrive.</p>
          <div className="tk-cta">
            <a className="tk-btn" href="#drop" onClick={jump ? jump("#drop") : undefined}>
              Find your paper <i aria-hidden="true">→</i>
            </a>
            <a className="tk-link" href="#story" onClick={jump ? jump("#story") : undefined}>
              The ritual
            </a>
          </div>
        </div>

        <div className="tk-side">
          <p className="tk-side-head">
            <span>Slow thoughts</span>
            <span className="tk-count" aria-hidden="true">
              <b>{String(n + 1).padStart(2, "0")}</b> / {String(THOUGHTS.length).padStart(2, "0")}
            </span>
          </p>
          <div className="tk-thoughts">
            {THOUGHTS.map((t, i) => (
              <blockquote key={t.by} className={i === n ? "on" : i < n ? "past" : undefined} aria-hidden={i !== n}>
                <p>{t.q}</p>
                <cite>— {t.by}</cite>
              </blockquote>
            ))}
          </div>
          <div className="tk-bar" aria-hidden="true">
            <i />
          </div>
          <ul className="tk-facts">
            {FACTS.map(([a, b]) => (
              <li key={a}>
                <b>{a}</b>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
