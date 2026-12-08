// The top of the story's red wall, where it comes up over the lounge: a burnt, ragged edge, a
// line of char along it with the ember still glowing in it, and sparks lifting off. It sits just
// above the section and rides up with it.
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// the ragged line, in a 1000 x 100 box: a few octaves of smoothed random, so it tears rather
// than zigzags
const EDGE = (() => {
  const R = rng(7);
  const N = 120;
  const oct = [
    [6, 18],
    [17, 8],
    [45, 4],
    [N, 2],
  ].map(([n, amp]) => ({ amp, pts: Array.from({ length: n + 1 }, () => R() * 2 - 1) }));
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const x = i / N;
    let y = 58;
    for (const o of oct) {
      const f = x * (o.pts.length - 1);
      const j = Math.floor(f);
      const t = f - j;
      const s = t * t * (3 - 2 * t);
      y += o.amp * (o.pts[j] + (o.pts[Math.min(j + 1, o.pts.length - 1)] - o.pts[j]) * s);
    }
    pts.push([x * 1000, Math.max(14, Math.min(92, y))]);
  }
  return pts;
})();
const LINE = EDGE.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
const FILL = `${LINE} L1000,101 L0,101 Z`;

const SPARKS = (() => {
  const R = rng(23);
  return Array.from({ length: 18 }, () => ({
    x: R() * 100,
    d: (R() * 3).toFixed(2),
    t: (1.6 + R() * 1.8).toFixed(2),
    dx: ((R() - 0.5) * 60).toFixed(0),
    s: (1.5 + R() * 2).toFixed(1),
  }));
})();

export default function WallBurn({ color }) {
  return (
    <div className="wall-burn" aria-hidden="true">
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
        <defs>
          <filter id="wb-blur" x="-5%" y="-200%" width="110%" height="500%">
            <feGaussianBlur stdDeviation="2.6 3.6" />
          </filter>
        </defs>
        {/* the scorch the fire leaves on the red, under the char */}
        <path d={LINE} fill="none" stroke="#4a0806" strokeWidth="16" opacity="0.75" filter="url(#wb-blur)" />
        <path d={FILL} fill={color} />
        <path d={LINE} fill="none" stroke="#5c0c08" strokeWidth="9" opacity="0.8" filter="url(#wb-blur)" transform="translate(0 2)" />
        {/* the char, then the ember's glow and its thread of fire */}
        <path d={LINE} fill="none" stroke="#1a0905" strokeWidth="7" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <g className="wb-ember">
          <path d={LINE} fill="none" stroke="#ff4a00" strokeWidth="12" opacity="0.55" filter="url(#wb-blur)" />
          <path d={LINE} fill="none" stroke="#ff7a1a" strokeWidth="5" filter="url(#wb-blur)" />
          <path d={LINE} fill="none" stroke="#ffc46a" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </g>
      </svg>
      {SPARKS.map((p, i) => (
        <i
          key={i}
          style={{
            left: `${p.x}%`,
            top: `${EDGE[Math.round((p.x / 100) * (EDGE.length - 1))][1]}%`,
            "--d": `${p.d}s`,
            "--t": `${p.t}s`,
            "--dx": `${p.dx}px`,
            "--s": `${p.s}px`,
          }}
        />
      ))}
    </div>
  );
}
