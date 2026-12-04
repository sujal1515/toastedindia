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
//     next one)
//   - alive: the ticket leans after the pointer; the ring draws itself, the signature is written
//     in and underlined; the stamp swings a little and lifts when pointed at
// The ticket is dealt in by the intro timeline in components/Site.jsx (.tc, .tc-stamp,
// .tc-ring path, .tc-sign-ink, .tc-sign-line path).
import { useEffect, useRef, useState } from "react";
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
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
