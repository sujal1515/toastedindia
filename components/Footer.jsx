"use client";

// The footer: Narcissus. The brand, like the boy in the myth, is in love with its own reflection.
//   - coral, with loose loops of smoke drifting across it
//   - a few words, all about us: "Okay, enough about you. Back to us." One way to order, one
//     way to reach us, a short menu, and the small print
//   - a giant TOASTED standing on a waterline, admiring its reflection rippling in the pool
//     below; point at a letter and it rises to look closer, and so does its reflection
//   - the letters surface from the water as the footer comes into view
// Minimal on purpose. Its top edge melts into the dark the drop burnt down to.
import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { INSTAGRAM } from "@/lib/products";
import { cart } from "@/lib/cart";

const WORD = "TOASTED".split("");

// a loose looping line, like smoke curling off a paper (a prolate cycloid), across the footer
function loops(y, amp, step, phase, n) {
  let d = "";
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2 * 5 + phase;
    const x = -200 + step * t - amp * 1.35 * Math.sin(t);
    const yy = y - amp * Math.cos(t) + Math.sin(t * 0.37) * amp * 0.5;
    d += `${i ? "L" : "M"}${x.toFixed(1)} ${yy.toFixed(1)} `;
  }
  return d;
}

export default function Footer({ links, onJump }) {
  const root = useRef(null);
  const [up, setUp] = useState(-1);
  const curls = useMemo(() => [loops(260, 120, 52, 0.4, 420), loops(640, 150, 60, 2.1, 420)], []);

  // the words rise, and the letters surface from the water (their reflections with them)
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const q = gsap.utils.selector(root);
    const ctx = gsap.context(() => {
      gsap.set(q(".ft-head b"), { yPercent: 110 });
      gsap.set(q(".ft-fade"), { opacity: 0, y: 18 });
      gsap.set(q(".ft-l > span"), { yPercent: 105 });
      gsap
        .timeline({ scrollTrigger: { trigger: q(".ft-top")[0], start: "top 82%", once: true } })
        .to(q(".ft-head b"), { yPercent: 0, duration: 1.1, stagger: 0.1, ease: "power4.out" })
        .to(q(".ft-fade"), { opacity: 1, y: 0, duration: 0.7, stagger: 0.06, ease: "power3.out" }, 0.25);
      gsap.to(q(".ft-l > span"), {
        yPercent: 0,
        duration: 1.3,
        stagger: 0.07,
        ease: "power4.out",
        scrollTrigger: { trigger: q(".ft-mark")[0], start: "top 95%", once: true },
      });
    }, root);
    return () => ctx.revert();
  }, []);

  // a letter leans in to look at itself (and its reflection leans up to meet it)
  const lean = (ev) => {
    const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest("[data-i]");
    setUp(el ? Number(el.dataset.i) : -1);
  };

  const word = (mirror) =>
    WORD.map((ch, i) => (
      <span key={i} className={`ft-l${up === i ? " up" : ""}`} data-i={mirror ? undefined : i} aria-hidden="true">
        <span>{ch}</span>
      </span>
    ));

  return (
    <footer className="ft" ref={root}>
      {/* loose loops of smoke, drifting */}
      <svg className="ft-curls" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {curls.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </svg>

      <div className="ft-top">
        <div className="ft-main">
          <h2 className="ft-head" aria-label="Okay, enough about you. Back to us.">
            <span><b>Okay, enough</b></span>
            <span><b>about you.</b></span>
            <span><b className="ft-us">Back to us.</b></span>
          </h2>
          <button type="button" className="ft-pill ft-fade" onClick={() => cart.open()} data-cursor>
            <span>Order now</span>
            <i aria-hidden="true">↗</i>
          </button>
          <div className="ft-dm ft-fade">
            <small>Slide into our DMs</small>
            <a href={INSTAGRAM} target="_blank" rel="noreferrer">@toastedindia</a>
          </div>
        </div>

        <nav className="ft-col ft-fade" aria-label="Main menu">
          <small>Main menu</small>
          {links.map((l) => (
            <a key={l.sel} href={l.sel} onClick={(e) => { e.preventDefault(); onJump(l.sel); }}>
              {l.label}
            </a>
          ))}
        </nav>
        <nav className="ft-col ft-fade" aria-label="Elsewhere">
          <small>Elsewhere</small>
          <a href={INSTAGRAM} target="_blank" rel="noreferrer">Instagram <i aria-hidden="true">↗</i></a>
          <a href="#top" onClick={(e) => { e.preventDefault(); onJump(0); }}>Back to the top <i aria-hidden="true">↑</i></a>
        </nav>

        <p className="ft-line ft-fade">
          Rolled in Mumbai.
          <br />
          Admired everywhere.
        </p>
        <p className="ft-legal ft-fade">
          © {new Date().getFullYear()} Toasted India · For adults 18+ only. Smoking is injurious to health.
          Toasted sells smoking accessories only.
        </p>
      </div>

      {/* TOASTED on the waterline, and its reflection in the pool */}
      <div className="ft-mark" onPointerMove={lean} onPointerLeave={() => setUp(-1)} onPointerDown={lean} role="img" aria-label="Toasted">
        <div className="ft-word">{word(false)}</div>
        <div className="ft-pool" aria-hidden="true">
          <div className="ft-word ft-mirror">{word(true)}</div>
        </div>
      </div>
      <svg className="ft-defs" aria-hidden="true" focusable="false">
        <filter id="ft-ripple" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.006 0.06" numOctaves="2" seed="3">
            <animate attributeName="baseFrequency" dur="9s" values="0.006 0.06;0.008 0.075;0.006 0.06" repeatCount="indefinite" />
          </feTurbulence>
          <feDisplacementMap in="SourceGraphic" scale="14" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>

      {/* the tab on the right edge */}
      <p className="ft-tab" aria-hidden="true">
        <b>18+</b>
        <span>Admire responsibly</span>
      </p>
    </footer>
  );
}
