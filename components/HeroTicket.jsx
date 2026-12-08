"use client";

// The hero's right side: a pass for the drop, on thick cotton paper.
//   - the paper: warm grey, with a pressed cotton grain and a few soft blotches, a perforated
//     edge along the top and the right like a sheet torn from a book of tickets, and the thin
//     ruled lines of a printed form
//   - the top is a boarding pass for the sesh: the logo, DROP PASS / admit one, a barcode and the
//     serial, the route in big letters (BOM, Mumbai, to SESH, wherever you are) with a rolled
//     paper drifting smoke between them, and a row of fields (date, boarding, gate, seat, class),
//     the class ringed in red by hand
//   - below: the line (PAPER THIN. VIBES THICK.), a red seal, (SESH), Toasted signed by hand
//     across the seal, and the small print: what it costs, where it's from, the site
//   - a round postage stamp in the corner carrying one of Toasted's stickers (click it for the
//     next one). It drifts in from off the screen like a loose stamp on the air, tumbling, and
//     presses itself down onto the ticket. Pick it up and it peels off and dangles after the
//     pointer, swinging with how fast you move it; let go and it floats back to its corner and
//     sticks down again.
//   - alive: the ticket leans after the pointer; the ring draws itself, the signature is written
//     in and underlined
//   - a real sheet of card: the ticket itself (not a copy, so it looks the same all the way) sails
//     in from off the top right, swaying and turning in 3D, and settles into its place with a
//     small press. Pick it up with the mouse and it lifts, its shadow dropping away, and trails the
//     pointer on a spring, tilting with how fast you move it; let go and it glides back and lies
//     down where it was. Only transforms and opacity move, so it stays smooth (useTicketFlight)
// The intro timeline in components/Site.jsx fires "hero:ticket"; once the ticket has landed it
// is ringed, signed and stamped from here.
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { products } from "@/lib/products";
import { SIGN_D } from "@/lib/signature";

const STICKERS = [3, 1, 2, 4].map((n) => `/stickers/sticker-${n}.webp`);
const FIELDS = [
  ["Date", "04—06 Dec"],
  ["Boarding", "After dark"],
  ["Gate", "05"],
  ["Seat", "Any"],
  ["Class", "Chill"],
];
// the barcode: bars of a few widths, fixed
const BARS = (() => {
  const out = [];
  let x = 0;
  for (let i = 0; x < 118; i++) {
    const v = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
    const r = v - Math.floor(v);
    const w = r < 0.45 ? 1 : r < 0.75 ? 2 : r < 0.92 ? 3 : 4;
    if (i % 2 === 0) out.push([x, w]);
    x += w + (r > 0.6 ? 1.5 : 1);
  }
  return out;
})();
const FROM = Math.min(...products.map((p) => p.price));

// a round postage stamp's perforation: the holes bitten out of the edge of its disc
const HOLES = Array.from({ length: 44 }, (_, i) => {
  const a = (i / 44) * Math.PI * 2;
  return [100 + Math.cos(a) * 96, 100 + Math.sin(a) * 96];
});

// a hand-drawn ring, loose and doubled back on itself
const RING = "M 70 8 C 28 4, 4 18, 6 30 C 8 44, 46 50, 78 44 C 104 38, 112 22, 92 12 C 76 4, 44 6, 30 12";

// The stamp's pose: offset from its corner (px), turn (deg), tip in 3D (deg), size, and how far
// it's lifted off the paper (0 stuck down, 1 held up), which sets its shadow.
function applyStamp(el, p) {
  if (!el) return;
  el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) rotate(${p.r.toFixed(2)}deg) rotateX(${p.rx.toFixed(2)}deg) rotateY(${p.ry.toFixed(2)}deg) scale(${p.s.toFixed(4)})`;
  el.style.setProperty("--lift", p.lift.toFixed(3));
  el.style.opacity = p.o.toFixed(3);
}

function useStamp(next) {
  const fly = useRef(null);
  const pose = useRef({ x: 0, y: 0, r: 0, rx: 0, ry: 0, s: 1, lift: 0, o: 0 });
  const drag = useRef(null);
  const tween = useRef(null);
  const apply = () => applyStamp(fly.current, pose.current);

  // pressed down onto the paper: a quick squash as it lands, the shadow pulling in tight
  const stick = (tl, at) =>
    tl
      .to(pose.current, { s: 0.94, lift: 0, rx: 0, ry: 0, duration: 0.14, ease: "power2.in", onUpdate: apply }, at)
      .to(pose.current, { s: 1, duration: 0.55, ease: "elastic.out(1.1, 0.45)", onUpdate: apply });

  // in from off the screen: drifting down on the air, tumbling, then stuck down
  useEffect(() => {
    const el = fly.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const p = pose.current;
    apply();
    const go = () => {
      tween.current?.kill();
      if (reduce) {
        Object.assign(p, { x: 0, y: 0, r: 0, rx: 0, ry: 0, s: 1, lift: 0, o: 1 });
        apply();
        return;
      }
      const r = el.getBoundingClientRect();
      // start above and off to the right of the screen
      const sx = window.innerWidth - r.left + r.width * 0.6;
      const sy = -r.bottom - r.height * 0.8;
      Object.assign(p, { x: sx, y: sy, r: -150, rx: 55, ry: -40, s: 1.35, lift: 1, o: 1 });
      apply();
      const tl = gsap.timeline();
      // a falling leaf: it sways side to side and rocks as it comes down
      const drift = { k: 0 };
      tl.to(drift, {
        k: 1,
        duration: 1.7,
        ease: "power2.out",
        onUpdate: () => {
          const k = drift.k;
          const sway = Math.sin(k * Math.PI * 3.2) * (1 - k) * r.width * 0.9;
          p.x = sx * (1 - k) + sway;
          p.y = sy * (1 - k);
          p.r = -150 * (1 - k) + Math.sin(k * Math.PI * 3.2 + 0.6) * 22 * (1 - k);
          p.rx = 55 * (1 - k) * Math.cos(k * Math.PI * 2.4);
          p.ry = -40 * (1 - k) * Math.sin(k * Math.PI * 2.1 + 0.4);
          p.s = 1.35 - 0.3 * k;
          p.lift = 1 - 0.55 * k;
          apply();
        },
      });
      stick(tl, ">");
      tween.current = tl;
    };
    window.addEventListener("hero:stamp", go);
    if (window.__heroStamp) go();
    return () => {
      window.removeEventListener("hero:stamp", go);
      tween.current?.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // pick it up: it peels off and dangles after the pointer
  const onPointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const p = pose.current;
    tween.current?.kill();
    e.currentTarget.setPointerCapture(e.pointerId);
    const d = { x0: e.clientX - p.x, y0: e.clientY - p.y, tx: p.x, ty: p.y, vx: 0, vy: 0, lx: e.clientX, ly: e.clientY, moved: 0, raf: 0, up: false };
    drag.current = d;
    gsap.to(p, { s: 1.14, lift: 1, duration: 0.3, ease: "back.out(2)", onUpdate: apply });
    const loop = () => {
      // springs toward the pointer, swinging with its speed like a loose stamp in the fingers
      const k = 0.28;
      const nx = p.x + (d.tx - p.x) * k;
      const ny = p.y + (d.ty - p.y) * k;
      const vx = nx - p.x;
      const vy = ny - p.y;
      p.x = nx;
      p.y = ny;
      p.r += (Math.max(-28, Math.min(28, vx * 1.1)) - p.r) * 0.18;
      p.ry += (Math.max(-35, Math.min(35, vx * 1.6)) - p.ry) * 0.2;
      p.rx += (Math.max(-35, Math.min(35, -vy * 1.6)) - p.rx) * 0.2;
      apply();
      if (!d.up) d.raf = requestAnimationFrame(loop);
    };
    d.raf = requestAnimationFrame(loop);
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    d.tx = e.clientX - d.x0;
    d.ty = e.clientY - d.y0;
    d.moved += Math.hypot(e.clientX - d.lx, e.clientY - d.ly);
    d.lx = e.clientX;
    d.ly = e.clientY;
  };
  // let go: it floats back to its corner, settling as it goes, and sticks down again
  const onPointerUp = () => {
    const d = drag.current;
    if (!d) return;
    d.up = true;
    cancelAnimationFrame(d.raf);
    drag.current = null;
    const p = pose.current;
    if (d.moved < 6) next();
    const far = Math.hypot(p.x, p.y);
    const tl = gsap.timeline();
    const from = { x: p.x, y: p.y, r: p.r };
    const glide = { k: 0 };
    tl.to(glide, {
      k: 1,
      duration: Math.min(1.1, 0.35 + far / 1400),
      ease: "power3.inOut",
      onUpdate: () => {
        const k = glide.k;
        // a little float on the way, rocking as it slows
        const bob = Math.sin(k * Math.PI) * Math.min(40, far * 0.12);
        p.x = from.x * (1 - k);
        p.y = from.y * (1 - k) - bob;
        p.r = from.r * (1 - k) + Math.sin(k * Math.PI * 2) * 6 * (1 - k);
        p.rx *= 0.86;
        p.ry *= 0.86;
        p.s = 1.14 - 0.1 * k;
        apply();
      },
    });
    stick(tl, ">");
    tween.current = tl;
  };
  return { fly, onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp };
}

/* ------------------------------------------------------------------ */
/* The ticket as a loose sheet of card: in from off the screen, picked up, put back              */
/* ------------------------------------------------------------------ */
// The real ticket is moved (so it always looks exactly like itself): offset from its place (px),
// turned (deg), tipped in 3D (deg), sized, and how far it's lifted off the page (0 lying in place,
// 1 held up), which sets the soft shadow it casts below (.tc-cast).
function applyTicket(el, cast, p) {
  if (!el) return;
  el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) rotate(${p.r.toFixed(2)}deg) rotateX(${p.rx.toFixed(2)}deg) rotateY(${p.ry.toFixed(2)}deg) scale(${p.s.toFixed(4)})`;
  el.style.opacity = p.o.toFixed(3);
  if (cast) {
    const l = p.lift;
    cast.style.transform = `translate3d(${(p.x + l * 34).toFixed(1)}px, ${(p.y + l * 70).toFixed(1)}px, 0) rotate(${(p.r - 2.4).toFixed(2)}deg) scale(${(p.s * (0.94 + l * 0.08)).toFixed(4)})`;
    cast.style.opacity = (l * 0.55 * p.o).toFixed(3);
  }
}

function useTicketFlight(ticket, cast, onLanded) {
  const pose = useRef({ x: 0, y: 0, r: 0, rx: 0, ry: 0, s: 1, lift: 0, o: 0 });
  const st = useRef({ landed: false, tween: null, drag: null });
  const apply = () => applyTicket(ticket.current, cast.current, pose.current);

  // laid down onto the page: a soft press as it touches, the shadow pulling in under it
  const settle = (tl) =>
    tl
      .to(pose.current, { s: 0.985, lift: 0, rx: 0, ry: 0, r: 0, duration: 0.16, ease: "power2.in", onUpdate: apply })
      .to(pose.current, { s: 1, duration: 0.5, ease: "back.out(2.4)", onUpdate: apply })
      .call(() => {
        // resting: no transform at all, so it's exactly the page's own ticket again
        ticket.current.style.transform = "";
        ticket.current.style.willChange = "";
      });

  // in from off the screen (components/Site.jsx fires "hero:ticket" as the hero comes in): high
  // in the air, nearer than the page, drifting down and across like a dropped ticket, swaying and
  // rocking a little less each time, and laid down in its place
  useEffect(() => {
    const s = st.current;
    const p = pose.current;
    apply();
    const land = () => {
      s.landed = true;
      onLanded();
    };
    const go = () => {
      const el = ticket.current;
      if (!el || s.started) return;
      s.started = true;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        Object.assign(p, { x: 0, y: 0, r: 0, rx: 0, ry: 0, s: 1, lift: 0, o: 1 });
        apply();
        el.style.transform = "";
        return land();
      }
      const r = el.getBoundingClientRect();
      const W = window.innerWidth;
      // start: past the top-right corner of the screen
      const sx = W - r.left + r.width * 0.15;
      const sy = -r.bottom - r.height * 0.1;
      Object.assign(p, { x: sx, y: sy, r: 20, rx: 32, ry: -26, s: 1.24, lift: 1, o: 1 });
      el.style.willChange = "transform";
      apply();
      const f = { k: 0 };
      const tl = gsap.timeline({ onComplete: land });
      // one clean arc: it drops faster than it drifts across, so it curves down into place, and
      // every turn and tip just eases out as it comes in (no back-and-forth)
      tl.to(f, {
        k: 1,
        duration: 1.1,
        ease: "power3.out",
        onUpdate: () => {
          const q = 1 - f.k; // what's left of the flight
          p.x = sx * q;
          p.y = sy * Math.pow(q, 1.6);
          p.r = 20 * q;
          p.rx = 32 * q * q;
          p.ry = -26 * q * q;
          p.s = 1 + 0.24 * q * q;
          p.lift = 0.2 + 0.8 * q;
          apply();
        },
      });
      settle(tl);
      s.tween = tl;
    };
    window.addEventListener("hero:ticket", go);
    if (window.__heroTicket) go();
    return () => {
      window.removeEventListener("hero:ticket", go);
      s.tween?.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // pick it up (mouse or pen; on touch the ticket is left to scrolling the page): it lifts off
  // the page and follows the pointer on a soft spring, tipping with how fast it's moved like card
  // catching the air; let go and it glides back and is laid down in its place
  const onPointerDown = (e) => {
    const s = st.current;
    if (e.pointerType === "touch" || e.button !== 0 || !s.landed) return;
    if (e.target.closest("a, button")) return;
    e.preventDefault();
    const p = pose.current;
    const el = ticket.current;
    const d = { x0: e.clientX, y0: e.clientY, tx: p.x, ty: p.y, ox: e.clientX - p.x, oy: e.clientY - p.y, lifted: false, raf: 0 };
    s.drag = d;
    const loop = () => {
      const nx = p.x + (d.tx - p.x) * 0.2;
      const ny = p.y + (d.ty - p.y) * 0.2;
      const vx = nx - p.x;
      const vy = ny - p.y;
      p.x = nx;
      p.y = ny;
      const lim = (v, m) => Math.max(-m, Math.min(m, v));
      p.r += (lim(vx * 0.35, 8) - p.r) * 0.12;
      p.ry += (lim(vx * 0.9, 22) - p.ry) * 0.14;
      p.rx += (lim(-vy * 0.9, 22) - p.rx) * 0.14;
      apply();
      d.raf = requestAnimationFrame(loop);
    };
    const move = (ev) => {
      if (!d.lifted) {
        if (Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) < 4) return;
        d.lifted = true;
        s.tween?.kill();
        document.documentElement.classList.add("tc-holding");
        el.style.willChange = "transform";
        gsap.to(p, { s: 1.05, lift: 1, duration: 0.35, ease: "power3.out", onUpdate: apply });
        d.raf = requestAnimationFrame(loop);
      }
      d.tx = ev.clientX - d.ox;
      d.ty = ev.clientY - d.oy;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      s.drag = null;
      if (!d.lifted) return;
      cancelAnimationFrame(d.raf);
      document.documentElement.classList.remove("tc-holding");
      gsap.killTweensOf(p);
      const far = Math.hypot(p.x, p.y);
      const from = { x: p.x, y: p.y, r: p.r, rx: p.rx, ry: p.ry };
      const g = { k: 0 };
      const tl = gsap.timeline();
      tl.to(g, {
        k: 1,
        duration: Math.min(0.95, 0.4 + far / 1500),
        ease: "power3.inOut",
        onUpdate: () => {
          const k = g.k;
          const q = 1 - k;
          p.x = from.x * q;
          p.y = from.y * q - Math.sin(k * Math.PI) * Math.min(26, far * 0.06);
          p.r = from.r * q;
          p.rx = from.rx * q;
          p.ry = from.ry * q;
          p.s = 1 + 0.05 * q;
          p.lift = 0.3 + 0.7 * q;
          apply();
        },
      });
      settle(tl);
      s.tween = tl;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  return { onPointerDown };
}

export default function HeroTicket({ onShop }) {
  const tilt = useRef(null);
  const cast = useRef(null);
  const leanState = useRef({ x: 0, y: 0, tx: 0, ty: 0, raf: 0 });
  const [sticker, setSticker] = useState(0);
  const nextSticker = () => setSticker((s) => (s + 1) % STICKERS.length);
  const stamp = useStamp(nextSticker);
  // once it lies in its place: the class is ringed, it's signed and underlined, and the stamp
  // comes in and presses itself into the corner
  const landed = () => {
    const q = gsap.utils.selector(tilt.current);
    gsap
      .timeline()
      .fromTo(q(".tc-ring path"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.5, ease: "power2.inOut" }, 0.15)
      .fromTo(q(".tc-sign-ink"), { clipPath: "inset(-30% 100% -30% 0%)" }, { clipPath: "inset(-30% 0% -30% 0%)", duration: 1.4, ease: "power1.inOut" }, 0.35)
      .fromTo(q(".tc-sign-line path"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.5, ease: "power2.out" }, 1.65)
      .call(() => {
        window.__heroStamp = true;
        window.dispatchEvent(new Event("hero:stamp"));
      }, null, 0.25);
  };
  const paper = useTicketFlight(tilt, cast, landed);

  // the ticket leans after the pointer
  useEffect(() => {
    const el = tilt.current;
    if (!el || window.matchMedia("(hover: none)").matches) return;
    const L = leanState.current;
    const tick = () => {
      L.x += (L.tx - L.x) * 0.07;
      L.y += (L.ty - L.y) * 0.07;
      el.style.setProperty("--lx", L.x.toFixed(4));
      el.style.setProperty("--ly", L.y.toFixed(4));
      L.raf = Math.abs(L.tx - L.x) + Math.abs(L.ty - L.y) > 0.001 ? requestAnimationFrame(tick) : 0;
    };
    const move = (e) => {
      const r = el.getBoundingClientRect();
      L.tx = Math.max(-1.4, Math.min(1.4, ((e.clientX - r.left) / r.width) * 2 - 1));
      L.ty = Math.max(-1.4, Math.min(1.4, ((e.clientY - r.top) / r.height) * 2 - 1));
      if (!L.raf) L.raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", move);
    return () => {
      cancelAnimationFrame(L.raf);
      window.removeEventListener("pointermove", move);
    };
  }, []);

  return (
    <div className="tc-zone">
      {/* the soft shadow it casts on the page while it's up in the air */}
      <div className="tc-cast" ref={cast} aria-hidden="true" />
      <div className="tc" ref={tilt} onPointerDown={paper.onPointerDown}>
        <div className="tc-lean">
          <div className="tc-shadow">
            <div className="tc-paper">
              {/* top: a boarding pass for the sesh */}
              <div className="tc-pass">
                <div className="tc-brand">
                  <i className="tc-logo" aria-hidden="true" />
                  <span>
                    Toasted
                    <br />
                    Rolling papers co.
                  </span>
                </div>
                <p className="tc-kind">
                  Drop pass
                  <span>Admit one · Valid for one sesh</span>
                </p>
                <div className="tc-serial" aria-hidden="true">
                  <svg viewBox="0 0 120 30" preserveAspectRatio="none">
                    {BARS.map(([x, w]) => (
                      <rect key={x} x={x} y="0" width={w} height="30" />
                    ))}
                  </svg>
                  <span>N° 0005—26DEC</span>
                </div>
              </div>
              <div className="tc-route">
                <p className="tc-stop">
                  <small>From</small>
                  <b>BOM</b>
                  <span>Mumbai, IN</span>
                </p>
                <div className="tc-way" aria-hidden="true">
                  <i />
                  {/* a rolled paper, drifting smoke */}
                  <span className="tc-way-note">Non-stop · Rolled by hand</span>
                  <svg viewBox="0 0 90 40">
                    <path className="tc-way-smoke" d="M80 13 C 85 8, 76 6, 81 0 M 86 15 C 92 9, 84 7, 89 1" />
                    <path className="tc-way-cone" d="M8 22 L 74 16 L 74 28 L 8 26 Z" />
                    <path className="tc-way-band" d="M8 22 L 17 21.2 L 17 26.4 L 8 26 Z" />
                    <path className="tc-way-tip" d="M74 16 L 80 16.8 L 80 27.2 L 74 28 Z" />
                  </svg>
                  <i />
                </div>
                <p className="tc-stop tc-stop-to">
                  <small>To</small>
                  <b>SESH</b>
                  <span>Wherever you are</span>
                </p>
              </div>
              <div className="tc-fields">
                {FIELDS.map(([k, v]) => (
                  <p key={k}>
                    <small>{k}</small>
                    <b>
                      {v}
                      {k === "Class" && (
                        <svg className="tc-ring" viewBox="0 0 116 52" preserveAspectRatio="none" aria-hidden="true">
                          <path pathLength="1" d={RING} />
                        </svg>
                      )}
                    </b>
                  </p>
                ))}
              </div>

              {/* the line, the red stamp, and the signature */}
              <div className="tc-mid">
                <p className="tc-title">
                  <span>Paper thin.</span>
                  <span>Vibes thick.</span>
                </p>
                <div className="tc-seal" aria-hidden="true">
                  <svg viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="48" />
                    <g>
                      {Array.from({ length: 8 }, (_, i) => (
                        <path
                          key={i}
                          transform={`rotate(${i * 45} 50 50)`}
                          d="M50 50 C 44 40, 46 26, 54 20 C 60 16, 66 22, 62 28 C 58 33, 52 30, 54 26"
                        />
                      ))}
                    </g>
                    <circle className="tc-seal-in" cx="50" cy="50" r="40" />
                  </svg>
                </div>
                <p className="tc-nick" aria-hidden="true">
                  <span>(</span>Sesh<span>)</span>
                </p>
                {/* Toasted, signed across the seal, and underlined */}
                <div className="tc-sign" aria-hidden="true">
                  <svg className="tc-sign-ink" viewBox="-80 -800 2300 1000">
                    <path d={SIGN_D} />
                  </svg>
                  <svg className="tc-sign-line" viewBox="-80 -800 2300 1000">
                    <path pathLength="1" d="M 120 120 C 600 40, 1300 10, 2160 -150 C 2210 -160, 2200 -120, 2140 -110" />
                  </svg>
                </div>
              </div>

              {/* the small print */}
              <div className="tc-foot">
                <div>
                  <p>
                    Cost: from ₹{FROM}
                    <br />
                    and a relaxed soul
                    <br />
                    (don&apos;t be shy) <span className="tc-gap" /> (roll one)
                  </p>
                  <a
                    className="tc-url"
                    href="#dive"
                    onClick={(e) => {
                      e.preventDefault();
                      onShop?.();
                    }}
                  >
                    [ Shop the drop → ]
                  </a>
                </div>
                <div>
                  <p>
                    Location:
                    <br />
                    Made in Mumbai — Maharashtra
                    <br />
                    India (+91)
                  </p>
                  <p className="tc-url">[ Drop live 04 Dec ]</p>
                </div>
                <div />
              </div>
            </div>
          </div>

          {/* the round postage stamp in the corner */}
          <button
            type="button"
            className="tc-stamp"
            // keyboard: Enter / Space for the next sticker (a pointer press is handled on release)
            onClick={(e) => e.detail === 0 && nextSticker()}
            onPointerDown={stamp.onPointerDown}
            onPointerMove={stamp.onPointerMove}
            onPointerUp={stamp.onPointerUp}
            onPointerCancel={stamp.onPointerCancel}
            aria-label="Next sticker"
          >
            <span className="tc-stamp-fly" ref={stamp.fly}>
            <span className="tc-stamp-swing">
              <svg className="tc-stamp-edge" viewBox="0 0 200 200" aria-hidden="true">
                <defs>
                  <mask id="tc-perf">
                    <circle cx="100" cy="100" r="96" fill="#fff" />
                    {HOLES.map(([x, y], i) => (
                      <circle key={i} cx={x.toFixed(2)} cy={y.toFixed(2)} r="4.6" fill="#000" />
                    ))}
                  </mask>
                </defs>
                <circle cx="100" cy="100" r="96" mask="url(#tc-perf)" />
                <circle className="tc-stamp-line" cx="100" cy="100" r="84" />
              </svg>
              <span className="tc-stamp-art">
                {STICKERS.map((src, i) => (
                  <img key={src} src={src} alt="" draggable="false" className={i === sticker ? "on" : ""} />
                ))}
              </span>
            </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
