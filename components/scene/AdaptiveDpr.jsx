"use client";

// Keeps the 3D in step with the finger (or the wheel) by drawing it at a lower resolution when the
// phone or laptop falls behind, and sharper again once it has room to spare.
//   - it watches how long frames take: a phone that can't keep up hands frames back late
//   - after half a second of slow frames (under ~50 a second) it steps the resolution down a
//     notch; after two seconds of quick ones it steps back up
//   - each change resizes the drawing buffer, which costs a frame, so it waits 1.5s between
//     changes, and if stepping up made it slow again it stops trying to step up for a while
//   - smoke, glass and soft light hide the difference; the page's own text and pictures are
//     HTML and stay sharp
// `cap` is called every frame and gives the sharpest resolution wanted right now; `floor` (a number,
// or called the same way) is the lowest it may go.
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { perf } from "@/lib/store";

// (it never drops below about three quarters of the sharpest: lower than that, edges turn to steps
// and print smears)
const STEPS = [1, 0.9, 0.82, 0.74];
const SLOW = 1 / 50;
const QUICK = 1 / 57;

export default function AdaptiveDpr({ cap, onChange, steps = STEPS, floor = 0, grains = false }) {
  const s = useRef({ k: 0, sum: 0, times: [], quick: 0, last: -9, upAt: -9, hold: 0, out: -1, wall: 0, grace: 0 });
  useFrame((_, delta) => {
    const r = s.current;
    const now = performance.now() / 1000; // (the canvas's own clock restarts after every pause)
    // a long gap is a pause (hidden tab, stopped render loop), not a slow frame; and the first
    // second after one is the canvas waking up, so it isn't counted either
    const wall = performance.now();
    if (wall - r.wall > 250) {
      r.grace = wall + 1000;
      r.times.length = 0;
      r.sum = 0;
    }
    r.wall = wall;
    if (delta < 0.25 && wall > r.grace) {
      r.times.push(delta);
      r.sum += delta;
    }
    if (r.times.length >= 30 || (r.sum > 0.7 && r.times.length >= 8)) {
      // (the middle one, not the average: a single long pause, from something loading, says
      // nothing about how quickly this machine draws)
      const avg = r.times.sort((a, b) => a - b)[r.times.length >> 1];
      r.times.length = 0;
      r.sum = 0;
      if (avg > SLOW) {
        r.quick = 0;
        if (r.k < steps.length - 1 && now - r.last > 1.5) {
          // just stepped up and slow again: stay down longer before the next try
          if (now - r.upAt < 3) r.hold = now + 12;
          // (far behind: two notches at once)
          r.k = Math.min(steps.length - 1, r.k + (avg > 1 / 28 ? 2 : 1));
          if (grains) perf.k = r.k;
          r.last = now;
        }
      } else if (avg < QUICK) {
        r.quick += 1;
        if (r.k > 0 && r.quick >= 4 && now - r.last > 1.5 && now > r.hold) {
          r.k -= 1;
          if (grains) perf.k = r.k;
          r.last = r.upAt = now;
          r.quick = 0;
        }
      } else {
        r.quick = 0;
      }
    }
    const top = cap();
    const want = Math.round(Math.max(Math.min(top, typeof floor === "function" ? floor() : floor), top * steps[r.k]) * 100) / 100;
    if (want !== r.out) {
      r.out = want;
      onChange(want);
    }
  });
  return null;
}
