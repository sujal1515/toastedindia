"use client";

// "The thinker": the section after the hero, pinned while you scroll. A marble bust with a lit
// joint, on the right, drawn as a 3D model by the scene (components/scene/ThinkerBust.jsx; this
// section only lays out his box, .tk-bust). He condenses out of the smoke that rolls in between
// the hero and this section (components/HeroSmoke.jsx). His ember glows and breathes, and real
// smoke curls up off it. On the left, kept quiet: the line, the way to the papers, and one slow
// thought at a time that turns over as you scroll.
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { think } from "@/lib/store";

const THOUGHTS = [
  { q: "Grateful for where I am at. Excited for where I’m going.", by: "Herbal Communication" },
  { q: "Don’t chase. Attract. What is yours will find you.", by: "Toasted Blues" },
  { q: "Tired, but I have goals.", by: "Midnight Munchies" },
  { q: "Chai on a rainy day. One puff at a time.", by: "Bombay Blaze" },
];

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Smoke: soft puffs that swell, curl and fade as they rise off the ember. The ember's place on
// screen comes from the 3D bust, so the smoke stays on it as he turns.
function startSmoke(canvas, stage, emberEl) {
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
    const E = think.ember;
    const lit = E.on ? smooth(0.15, 0.6, think.show) : 0;
    const ex = E.x - sr.left;
    const ey = E.y - sr.top;
    const ew = E.w * 0.044;
    // the glow on the ember itself
    emberEl.style.opacity = lit.toFixed(3);
    if (lit > 0) emberEl.style.transform = `translate3d(${(ex - ew / 2).toFixed(1)}px, ${(ey - ew / 2).toFixed(1)}px, 0)`;
    emberEl.style.width = `${ew.toFixed(1)}px`;

    const s = ew / 12; // smoke scales with the bust
    const h = think.heat;
    acc += dt * (4 + 10 * h) * lit;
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
  const [n, setN] = useState(0);

  useEffect(() => smoke.current && startSmoke(smoke.current, stage.current, ember.current), []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const q = gsap.utils.selector(root);
    let cur = 0;
    const ctx = gsap.context(() => {
      // the smoke between the hero and here: it rolls in as the hero leaves, fills the screen,
      // then lifts, and the thinker condenses out of it, then the words settle in
      const veil = { trigger: root.current, start: "top bottom", end: "top -30%" };
      ScrollTrigger.create({
        ...veil,
        onUpdate: (self) => {
          think.veil = self.progress;
          think.show = smooth(0.5, 0.97, self.progress);
        },
        onRefresh: (self) => {
          think.veil = self.progress;
          think.show = smooth(0.5, 0.97, self.progress);
        },
      });
      gsap
        .timeline({ defaults: { ease: "power2.out" }, scrollTrigger: { ...veil, scrub: 0.6 } })
        .fromTo(q(".tk-copy > *"), { y: 36, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.05, duration: 0.2 }, 0.62)
        .fromTo(q(".tk-thought"), { y: 36, opacity: 0 }, { y: 0, opacity: 1, duration: 0.2 }, 0.8)
        .set({}, {}, 1);
      // the thoughts turn over, and the ember burns hotter, as you scroll through
      ScrollTrigger.create({
        trigger: root.current,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          const p = self.progress;
          stage.current.style.setProperty("--tp", p.toFixed(4));
          think.heat = 0.3 + 0.7 * p;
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
        {/* his box: the scene draws him here */}
        <div className="tk-bust" aria-hidden="true" />
        <i className="tk-ember" ref={ember} aria-hidden="true" />
        <canvas className="tk-smoke" ref={smoke} aria-hidden="true" />

        <div className="tk-left">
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

          <div className="tk-thought">
            <p className="tk-thought-head">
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
          </div>
        </div>
      </div>
    </section>
  );
}
