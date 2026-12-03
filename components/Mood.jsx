"use client";

// "Eight moods": the section after the hero, pinned while you scroll. One head, eight moods:
// the same David from the hero is gradient-mapped into a new colourway for every mood, a giant
// word slams in behind him letter by letter, a product sticker flips over to the paper (or tray)
// that matches, and the smoke behind the page (the WebGL background) flashes that mood's colour
// with a shock ring. Each mood has a one-tap "add to bag".
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { scroll } from "@/lib/store";
import { cart } from "@/lib/cart";
import { productBySlug } from "@/lib/products";

// tones: the gradient map from shadow to highlight; hot: the smoke's flash colour
const MOODS = [
  { word: ["GRATEFUL"], line: "Grateful for where I am at.", slug: "herbal-communication", tones: ["#120a2c", "#5b2d9e", "#ff9f1c", "#fff3cf"], hot: "#ffb627" },
  { word: ["LOCKED", "IN"], line: "Tired, but I have goals.", slug: "midnight-munchies", tones: ["#0b0912", "#5c1020", "#ff4d4d", "#ffe9df"], hot: "#ff4d4d" },
  { word: ["MAIN", "CHARACTER"], line: "Don’t chase. Attract.", slug: "toasted-blues", tones: ["#0a0f3a", "#2f45c9", "#7fb2ff", "#f3f6ff"], hot: "#4d7cff" },
  { word: ["IN MY", "HEAD"], line: "Where darkness meets enlightenment.", slug: "puff-n-tough", tones: ["#0d0610", "#5a0b3b", "#ff2e63", "#ffd6e2"], hot: "#ff2e63" },
  { word: ["MONSOON"], line: "Chai on a rainy day.", slug: "bombay-blaze", tones: ["#04161c", "#0d5c63", "#2ec4b6", "#e9fff9"], hot: "#2ec4b6" },
  { word: ["MUNCHIES"], line: "3am. Fridge light. No regrets.", slug: "midnight-munchies", tones: ["#1a0826", "#a0237a", "#ff8a00", "#fff07a"], hot: "#ff8a00" },
  { word: ["COSMIC"], line: "What if the moon is just shy?", slug: "herbal-communication", tones: ["#07061d", "#3b1d8f", "#8a5cff", "#c9fff1"], hot: "#8a5cff" },
  { word: ["HOPEFUL"], line: "Excited for where I’m going.", slug: "bombay-blaze", tones: ["#1c0517", "#c2207a", "#ff6b5b", "#ffe8a8"], hot: "#ff5a8a" },
];
const N = MOODS.length;
const SRC = "/hero/david-chrome.webp";

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// a 256-step lookup table through the mood's tones
function lut(tones) {
  const c = tones.map(hex);
  const out = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * (c.length - 1);
    const k = Math.min(c.length - 2, Math.floor(t));
    const f = t - k;
    for (let j = 0; j < 3; j++) out[i * 3 + j] = c[k][j] + (c[k + 1][j] - c[k][j]) * f;
  }
  return out;
}

// the head, gradient-mapped into every mood once, at a size that suits the screen
function paintHeads(img, height) {
  const h = Math.round(height);
  const w = Math.round((h * img.naturalWidth) / img.naturalHeight);
  const base = document.createElement("canvas");
  base.width = w;
  base.height = h;
  const bx = base.getContext("2d", { willReadFrequently: true });
  bx.drawImage(img, 0, 0, w, h);
  const src = bx.getImageData(0, 0, w, h).data;
  // the poster's light and shade, with a little extra contrast in the mid tones
  const lum = new Uint8ClampedArray(w * h);
  for (let i = 0, p = 0; p < lum.length; i += 4, p++) {
    const l = (src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114) / 255;
    lum[p] = 255 * Math.min(1, Math.max(0, (l - 0.5) * 1.12 + 0.5));
  }
  return MOODS.map((m) => {
    const table = lut(m.tones);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const cx = c.getContext("2d");
    const out = cx.createImageData(w, h);
    const d = out.data;
    for (let i = 0, p = 0; p < lum.length; i += 4, p++) {
      const v = lum[p] * 3;
      d[i] = table[v];
      d[i + 1] = table[v + 1];
      d[i + 2] = table[v + 2];
      d[i + 3] = src[i + 3];
    }
    cx.putImageData(out, 0, 0);
    return c;
  });
}

export default function Mood({ jump }) {
  const root = useRef(null);
  const stage = useRef(null);
  const heads = useRef([]); // two canvases, crossfaded
  const front = useRef(0);
  const painted = useRef(null);
  const cur = useRef(-1);
  const [i, setI] = useState(0);
  const m = MOODS[i];
  const p = productBySlug(m.slug);

  // paint the eight heads once the image has loaded (it is already cached from the hero)
  useEffect(() => {
    let dead = false;
    const img = new Image();
    img.decoding = "async";
    img.src = SRC;
    img.onload = () => {
      const run = () => {
        if (dead) return;
        const H = Math.min(1100, Math.max(520, window.innerHeight * Math.min(2, window.devicePixelRatio || 1) * 0.85));
        painted.current = paintHeads(img, H);
        // show the current mood straight away
        const k = Math.max(0, cur.current);
        heads.current.forEach((c) => {
          c.width = painted.current[0].width;
          c.height = painted.current[0].height;
        });
        heads.current[front.current].getContext("2d").drawImage(painted.current[k], 0, 0);
        heads.current[front.current].style.opacity = 1;
      };
      // (the scene keeps the main thread busy, so idle time may never come: don't wait long)
      if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 600 });
      else setTimeout(run, 200);
    };
    return () => {
      dead = true;
    };
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const q = gsap.utils.selector(root);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const show = (k) => {
      if (k === cur.current) return;
      const first = cur.current < 0;
      const dir = k > cur.current ? 1 : -1;
      cur.current = k;
      setI(k);
      const mood = MOODS[k];
      scroll.mood.hot = hex(mood.hot).map((v) => v / 255);
      if (!first) scroll.mood.pulse = 1;

      // the head: paint the new colourway on the back canvas and cross over, with a glitch
      const P = painted.current;
      if (P) {
        const back = 1 - front.current;
        const c = heads.current[back];
        const cx = c.getContext("2d");
        cx.clearRect(0, 0, c.width, c.height);
        cx.drawImage(P[k], 0, 0);
        gsap.killTweensOf(heads.current);
        gsap.to(heads.current[back], { opacity: 1, duration: reduce ? 0 : 0.35, ease: "power2.out" });
        gsap.to(heads.current[front.current], { opacity: 0, duration: reduce ? 0 : 0.35, ease: "power2.in" });
        front.current = back;
      }
      if (reduce || first) return;
      const el = stage.current;
      el.classList.remove("mz-hit");
      void el.offsetWidth; // restart the glitch and shake
      el.classList.add("mz-hit");
      // a burst of stars in the mood's colour
      q(".mz-star").forEach((s, n) => {
        const a = (n / 10) * Math.PI * 2 + Math.random() * 0.4;
        const r = 120 + Math.random() * 220;
        gsap.fromTo(
          s,
          { x: 0, y: 0, scale: 0.2, rotate: 0, opacity: 1 },
          { x: Math.cos(a) * r * 1.4, y: Math.sin(a) * r, scale: 0.6 + Math.random(), rotate: dir * (90 + Math.random() * 180), opacity: 0, duration: 1.1, ease: "power3.out" }
        );
      });
    };

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: root.current,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          const pr = self.progress;
          scroll.mood.p = pr;
          stage.current.style.setProperty("--mp", pr.toFixed(4));
          show(Math.min(N - 1, Math.floor(pr * N * 0.999)));
        },
        onRefresh: (self) => show(Math.min(N - 1, Math.floor(self.progress * N * 0.999))),
      });
      // the stage arrives as it scrolls in
      gsap.fromTo(
        q(".mz-head, .mz-word-wrap"),
        { yPercent: 18, opacity: 0 },
        { yPercent: 0, opacity: 1, ease: "none", stagger: 0.1, scrollTrigger: { trigger: root.current, start: "top 85%", end: "top top", scrub: 0.5 } }
      );
      gsap.fromTo(
        q(".mz-card-wrap"),
        { yPercent: 40, rotate: 14, opacity: 0 },
        { yPercent: 0, rotate: 0, opacity: 1, ease: "none", scrollTrigger: { trigger: root.current, start: "top 60%", end: "top top", scrub: 0.5 } }
      );
    }, root);
    show(0);
    return () => ctx.revert();
  }, []);

  // the giant word: letters drop in, a fresh set every mood (keyed so they re-animate)
  useEffect(() => {
    if (cur.current < 0) return;
    const q = gsap.utils.selector(root);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const letters = q(".mz-word .mzc");
    gsap.fromTo(
      letters,
      { yPercent: -130, rotate: () => gsap.utils.random(-35, 35), opacity: 0 },
      { yPercent: 0, rotate: 0, opacity: 1, duration: 0.7, ease: "back.out(2.2)", stagger: { each: 0.035, from: "random" } }
    );
    gsap.fromTo(q(".mz-line"), { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.7, ease: "power3.out", delay: 0.15 });
    gsap.fromTo(q(".mz-card"), { rotateY: -90 }, { rotateY: 0, duration: 0.6, ease: "back.out(1.6)" });
  }, [i]);

  const longest = Math.max(...m.word.map((w) => w.length));
  const add = () => cart.add(m.slug, 1);
  const num = String(i + 1).padStart(2, "0");

  return (
    <section className="mood" id="mood" ref={root} aria-label="Eight moods">
      <div className="sticky mz" ref={stage} style={{ "--hot": m.hot, "--ink": m.tones[3], "--chars": longest, "--lines": m.word.length }}>
        <div className="mz-flash" aria-hidden="true" />
        <div className="mz-frame" aria-hidden="true" />

        <p className="mz-kicker">N° 02 <span>— one head, eight moods</span></p>
        <p className="mz-count" aria-live="polite">
          <b>{num}</b>
          <span>/08</span>
        </p>

        {/* the giant word, with two echoes behind it */}
        <div className="mz-word-wrap">
        <h2 className="mz-word" key={`w${i}`} aria-label={m.word.join(" ")}>
          {["echo2", "echo1", "main"].map((layer) => (
            <span className={`mz-layer ${layer}`} key={layer} aria-hidden="true">
              {m.word.map((w, li) => (
                <span className="mz-wl" key={li}>
                  {w.split("").map((c, ci) => (
                    <span className={layer === "main" ? "mzc" : undefined} key={ci}>
                      {c === " " ? " " : c}
                    </span>
                  ))}
                </span>
              ))}
            </span>
          ))}
        </h2>
        </div>

        <div className="mz-stars" aria-hidden="true">
          {Array.from({ length: 10 }, (_, n) => (
            <i className="mz-star" key={n}>✦</i>
          ))}
        </div>

        {/* one head */}
        <div className="mz-head" aria-hidden="true">
          <div className="mz-head-in">
            <canvas ref={(c) => (heads.current[0] = c)} />
            <canvas ref={(c) => (heads.current[1] = c)} />
          </div>
        </div>

        <p className="mz-line" key={`l${i}`}>
          <span>“</span>
          {m.line}
          <span>”</span>
        </p>

        {/* the product sticker for this mood */}
        <div className="mz-card-wrap">
          <div className="mz-card">
            <div className="mz-card-shot">
              <img src={`/products/${p.slug}.jpg`} alt={`${p.name} ${p.name2}`} loading="lazy" draggable="false" />
              <span className="mz-card-tag">Pairs with this mood</span>
            </div>
            <div className="mz-card-body">
              <p className="mz-card-name">
                {p.name} {p.name2}
              </p>
              <p className="mz-card-kind">
                {p.kind} · <b>₹{p.price}</b>
              </p>
              <div className="mz-card-cta">
                <button type="button" className="mz-add" onClick={add} data-cursor>
                  Add to bag <i aria-hidden="true">+</i>
                </button>
                <a className="mz-more" href="#drop" onClick={jump ? jump("#drop") : undefined}>
                  See all
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* the dial: all eight moods, the current one lit */}
        <ol className="mz-dial" aria-hidden="true">
          {MOODS.map((mm, n) => (
            <li key={n} className={n === i ? "on" : n < i ? "past" : undefined} style={{ "--c": mm.hot }}>
              <i />
              <span>{mm.word.join(" ")}</span>
            </li>
          ))}
        </ol>
        <p className="mz-hint" aria-hidden="true">Scroll to switch moods</p>

        {/* a spinning sticker */}
        <div className="mz-badge" aria-hidden="true">
          <svg viewBox="0 0 120 120">
            <defs>
              <path id="mzCircle" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" />
            </defs>
            <text>
              <textPath href="#mzCircle" textLength="284" lengthAdjust="spacingAndGlyphs">ONE HEAD ✦ EIGHT MOODS ✦ ZERO CHILL ✦</textPath>
            </text>
          </svg>
          <b>{num}</b>
        </div>
      </div>
    </section>
  );
}
