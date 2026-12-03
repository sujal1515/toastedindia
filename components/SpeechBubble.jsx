"use client";

// David's speech bubble: a white comic bubble with a coral shadow, sat where the poster has it
// (positioned from lib/heroLayout.js, the same numbers the WebGL David uses). Every couple of
// seconds his curse scrambles into a new one.
import { useEffect, useRef, useState } from "react";
import { heroLayout } from "@/lib/heroLayout";

const CURSES = ["#%*@", "$!#&", "@*%!", "&#@$", "%@!*"];
const GLYPHS = "#%*@$!&?";

export default function SpeechBubble() {
  const box = useRef(null);
  const [text, setText] = useState(CURSES[0]);

  // follow David's layout
  useEffect(() => {
    const place = () => {
      // the page's width without the scrollbar, so the bubble never tucks under it
      const w = document.documentElement.clientWidth;
      const h = window.innerHeight;
      const L = heroLayout(w, h);
      const el = box.current;
      if (!el) return;
      let bw;
      let x;
      let y;
      if (L.tall) {
        bw = Math.min(0.38 * w, 190);
        x = w - bw - 14;
        y = L.top + 0.02 * L.bh;
      } else {
        // beside the top of his head, the tail just touching the curls (as on the poster), above
        // the card; a little smaller and higher on squarer screens, where the card is closer
        const compact = w / h < 1.6;
        bw = 0.36 * L.bw;
        x = L.left + 0.95 * L.bw;
        y = L.top - (compact ? 0.1 : 0.05) * L.bh;
        // keep it clear of the card's left chain (it hangs from above the hole, 15% into the card)
        const copy = document.querySelector(".hero-copy");
        if (copy) {
          const r = copy.getBoundingClientRect();
          x = Math.min(x, r.left + 0.15 * r.width - bw - 22);
        }
        // keep it on screen and clear of the header
        x = Math.min(x, w - bw - 16);
        y = Math.max(y, 112);
      }
      el.style.setProperty("--bw", `${bw}px`);
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, []);

  // scramble to the next curse every few seconds
  useEffect(() => {
    let i = 0;
    let raf = 0;
    const id = setInterval(() => {
      i = (i + 1) % CURSES.length;
      const target = CURSES[i];
      const start = performance.now();
      const run = (now) => {
        const k = (now - start) / 420;
        if (k >= 1) return setText(target);
        setText(
          target
            .split("")
            .map((ch, n) => (k * target.length > n + 0.5 ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
            .join("")
        );
        raf = requestAnimationFrame(run);
      };
      raf = requestAnimationFrame(run);
    }, 2600);
    return () => {
      clearInterval(id);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="hb-bubble" ref={box} aria-hidden="true">
      <div className="hb-bubble-in">
        <span>{text}</span>
      </div>
    </div>
  );
}
