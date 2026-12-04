"use client";

// The hero's hand of cards: the five pieces of the drop, fanned out like a hand of cards.
//   - each card is the product shot over a strip in that product's own colours, with its name
//   - the hand breathes while it waits; point at it and it spreads, and it leans after the
//     pointer; the card under the pointer lifts out of the hand
//   - a card takes you to its screen in the drop
//   - a sticker, rotating, slapped on the corner of the hand
// The cards are dealt in by the intro timeline in components/Site.jsx (.hx-card-in).
import { useEffect, useRef } from "react";
import { products } from "@/lib/products";

const BADGE = "100% natural · chemical free · ultra thin · ";

export default function HeroDeck({ onProduct }) {
  const deck = useRef(null);

  // the hand leans after the pointer (eased, so it drifts rather than jumps)
  useEffect(() => {
    const el = deck.current;
    if (!el || window.matchMedia("(hover: none)").matches) return;
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let raf = 0;
    const tick = () => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      el.style.setProperty("--lx", x.toFixed(4));
      el.style.setProperty("--ly", y.toFixed(4));
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(tick) : 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const move = (e) => {
      const r = el.getBoundingClientRect();
      tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      kick();
    };
    const leave = () => {
      tx = 0;
      ty = 0;
      kick();
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, []);

  const n = products.length;
  return (
    <div className="hx-deck" ref={deck}>
      <div className="hx-hand hx-sway">
        {products.map((p, i) => (
          <a
            key={p.slug}
            href="#drop"
            className="hx-card"
            style={{ "--i": i - (n - 1) / 2, "--bg": p.theme.bg, "--ink": p.theme.ink, "--accent": p.theme.accent }}
            onClick={(e) => {
              e.preventDefault();
              onProduct(i);
            }}
            aria-label={`${p.name} ${p.name2}, ${p.kind}`}
          >
            <span className="hx-card-in">
              <span className="hx-shot">
                <img src={`/products/${p.slug}.jpg`} alt="" draggable="false" />
              </span>
              <span className="hx-tag">
                <b>
                  {p.name} <span>{p.name2}</span>
                </b>
                <em>{p.kind}</em>
              </span>
            </span>
          </a>
        ))}
      </div>
      <div className="hx-badge" aria-hidden="true">
        <svg viewBox="0 0 120 120">
          <defs>
            <path id="hx-ring" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" />
          </defs>
          <text>
            <textPath href="#hx-ring" textLength="285">
              {BADGE}
            </textPath>
          </text>
        </svg>
        <i />
      </div>
    </div>
  );
}
