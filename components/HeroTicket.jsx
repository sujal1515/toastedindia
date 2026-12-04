"use client";

// The hero's right side: a ticket for the drop, on thick cotton paper.
//   - the paper: warm grey, with a pressed cotton grain and a few soft blotches, a perforated
//     edge along the top and the right like a sheet torn from a book of tickets, and the thin
//     ruled lines of a printed form
//   - on it, like a form filled in: the logo, the edition, a strip of dates with the drop's three
//     days ringed in red by hand, the line (PAPER THIN. VIBES THICK.), a red stamp and a
//     signature, and the small print: what it costs, where it's from, the site
//   - a yellow label slapped over the top edge, and a round postage stamp in the corner carrying
//     one of Toasted's stickers (click it for the next one), with its own label
//   - alive: the ticket leans after the pointer; the rings and the signature draw themselves in;
//     the stamp swings a little and lifts when pointed at
// The ticket is dealt in by the intro timeline in components/Site.jsx (.tc, .tc-label, .tc-stamp,
// .tc-ring path, .tc-sign path).
import { useEffect, useRef, useState } from "react";
import { products } from "@/lib/products";

const STICKERS = [3, 1, 2, 4].map((n) => `/stickers/sticker-${n}.webp`);
const DAYS = [1, 2, 3, 4, 5, 6, 7, 8];
const RINGED = [4, 5, 6];
const FROM = Math.min(...products.map((p) => p.price));

// a round postage stamp's perforation: the holes bitten out of the edge of its disc
const HOLES = Array.from({ length: 44 }, (_, i) => {
  const a = (i / 44) * Math.PI * 2;
  return [100 + Math.cos(a) * 96, 100 + Math.sin(a) * 96];
});

// a hand-drawn ring, loose and doubled back on itself
const RING = "M 70 8 C 28 4, 4 18, 6 30 C 8 44, 46 50, 78 44 C 104 38, 112 22, 92 12 C 76 4, 44 6, 30 12";

export default function HeroTicket({ onShop }) {
  const tilt = useRef(null);
  const [sticker, setSticker] = useState(0);

  // the ticket leans after the pointer
  useEffect(() => {
    const el = tilt.current;
    if (!el || window.matchMedia("(hover: none)").matches) return;
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let raf = 0;
    const tick = () => {
      x += (tx - x) * 0.07;
      y += (ty - y) * 0.07;
      el.style.setProperty("--lx", x.toFixed(4));
      el.style.setProperty("--ly", y.toFixed(4));
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(tick) : 0;
    };
    const move = (e) => {
      const r = el.getBoundingClientRect();
      tx = Math.max(-1.4, Math.min(1.4, ((e.clientX - r.left) / r.width) * 2 - 1));
      ty = Math.max(-1.4, Math.min(1.4, ((e.clientY - r.top) / r.height) * 2 - 1));
      if (!raf) raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", move);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
    };
  }, []);

  return (
    <div className="tc-zone">
      <div className="tc" ref={tilt}>
        <div className="tc-lean">
          <div className="tc-shadow">
            <div className="tc-paper">
              {/* top: the logo and the edition, then the ruled space of the form */}
              <div className="tc-top">
                <div className="tc-brand">
                  <i className="tc-logo" aria-hidden="true" />
                  <span>
                    Toasted
                    <br />
                    Rolling papers
                  </span>
                </div>
                <p className="tc-ed">
                  2026—Dec
                  <br />
                  Drop—05
                </p>
              </div>

              {/* the strip of dates, with the drop's three days ringed by hand */}
              <div className="tc-cal">
                <div className="tc-cal-k">
                  <span style={{ gridColumn: "1 / 2" }}>Rolled by:</span>
                  <span style={{ gridColumn: "2 / 4" }}>Toasted India</span>
                  <span style={{ gridColumn: "4 / 7", textAlign: "center" }}>December</span>
                  <span style={{ gridColumn: "7 / 8" }}>Bandra—Mumbai</span>
                  <span style={{ gridColumn: "8 / 9", textAlign: "right" }}>Goa</span>
                </div>
                <div className="tc-cal-d">
                  {DAYS.map((d) => (
                    <span key={d}>
                      {d}
                      {RINGED.includes(d) && (
                        <svg className="tc-ring" viewBox="0 0 116 52" aria-hidden="true">
                          <path pathLength="1" d={RING} />
                        </svg>
                      )}
                    </span>
                  ))}
                </div>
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
                <svg className="tc-sign" viewBox="0 0 260 120" aria-hidden="true">
                  <path
                    pathLength="1"
                    d="M14 88 C 22 52, 40 22, 52 26 C 62 30, 40 84, 34 100 C 50 70, 66 52, 76 58 C 84 64, 70 84, 80 84 C 92 84, 98 60, 108 62 C 118 64, 104 86, 116 86 C 128 86, 136 54, 146 58 C 154 62, 142 84, 154 84 C 170 84, 176 40, 190 30 C 198 24, 200 40, 188 56 C 178 70, 182 86, 196 82 C 214 76, 226 62, 246 60 M 40 104 C 90 92, 170 90, 238 76"
                  />
                </svg>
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
                    href="#drop"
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

          {/* the label slapped over the top edge */}
          <p className="tc-label">03 Days</p>

          {/* the round postage stamp in the corner */}
          <button
            type="button"
            className="tc-stamp"
            onClick={() => setSticker((s) => (s + 1) % STICKERS.length)}
            aria-label="Next sticker"
          >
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
              <span className="tc-stamp-label">
                5 moods
                <br />
                in the drop (sesh)
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
