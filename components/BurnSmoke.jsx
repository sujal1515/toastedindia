"use client";

// The end of the drop: the last panel catches and burns away, and the smoke off it fills the
// screen, then lifts from the bottom up as the footer rises into place.
//   burn.b  0..1 while the drop is still held on its last panel (it has burnt away by 1): holes
//           catch at the bottom edge, and a little later in the middle, and spread with ragged,
//           crawling edges. Ahead of each edge the paper browns and chars; the edge itself is a
//           thin line of glowing ember with small flames licking off it; sparks fly up off it,
//           and smoke rolls up off it, thickening until it fills the screen.
//   burn.o  0..1 as the drop scrolls away and the footer comes up: the smoke lifts from the
//           bottom up, just ahead of the footer.
// Both are written by components/Site.jsx. WebGL, at half resolution, over the page; only drawn
// while the transition is under way. Its shader is a long one, so it's only made once the rest of
// the page is up and quiet (or the visitor is getting near), never while the gate is loading.
import { useEffect, useRef } from "react";
import { burn } from "@/lib/store";
import { PHONE } from "@/lib/device";
import { NOISE_GLSL, bindNoise, buildProgram, whenNearOrQuiet } from "@/lib/glkit";

const VERT = `attribute vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;
const FRAG = /* glsl */ `
  precision highp float;
  uniform vec2 uRes;
  uniform float uTime;
  uniform float uB;
  uniform float uO;
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  ${NOISE_GLSL}
  #define noise vnoise
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
    return v;
  }
  float A; // aspect
  float T;
  // distance from where the paper caught: three points, the later ones lit later (their delay
  // is added on); paper burns up faster than across, so height counts for less. Ragged and
  // slowly crawling.
  float field(vec2 p){
    vec2 k = vec2(1.0, 0.72);
    float d = length((p - vec2(0.78 * A, -0.08)) * k);
    d = min(d, length((p - vec2(0.16 * A, -0.06)) * k) + 0.16);
    d = min(d, length((p - vec2(0.46 * A, 0.64)) * k) + 0.5);
    d += (fbm(p * 2.6 + vec2(0.0, -T * 0.03)) - 0.5) * 0.36;
    d += (fbm(p * 11.0 + 3.7) - 0.5) * 0.07;
    return d;
  }
  // sparks: a grid of cells drifting up, a few of them lit
  float sparks(vec2 p, float scale, float speed, float seed){
    vec2 q = p * scale;
    q.y -= T * speed;
    q.x += sin(q.y * 0.7 + seed) * 0.4;
    vec2 g = floor(q), f = fract(q);
    float r = hash(g + seed);
    vec2 c = vec2(0.2 + 0.6 * hash(g + seed + 1.3), 0.2 + 0.6 * hash(g + seed + 7.1));
    float d = length((f - c) * vec2(1.0, 0.55));
    float tw = 0.55 + 0.45 * sin(T * (9.0 + r * 14.0) + r * 40.0);
    return smoothstep(0.075, 0.0, d) * step(0.86, r) * tw;
  }
  void main(){
    vec2 uv = gl_FragCoord.xy / uRes;
    A = uRes.x / uRes.y;
    T = uTime;
    vec2 p = vec2(uv.x * A, uv.y);
    float b = uB;
    float o = uO;

    // ---- the burn ----
    float R = -0.06 + (1.1 + 0.3 * A) * pow(clamp(b / 0.92, 0.0, 1.0), 2.4);
    float x = field(p) - R; // < 0 burnt through, > 0 paper still there
    float hole = smoothstep(0.004, -0.004, x);
    hole = max(hole, smoothstep(0.9, 1.0, b)); // (nothing is left at the very end)
    float charA = 1.0 - smoothstep(0.0, 0.045 + 0.02 * noise(p * 30.0), x);
    float scorch = (1.0 - smoothstep(0.01, 0.1 + 0.07 * fbm(p * 5.0), x)) * 0.75;
    vec3 HOLE = vec3(0.043, 0.031, 0.07);
    vec3 c = vec3(0.16, 0.075, 0.02); // browned paper: darker, warmer
    float a = scorch * step(0.0005, b);
    c = mix(c, vec3(0.05, 0.03, 0.022), charA);
    a = max(a, charA * step(0.0005, b));
    c = mix(c, HOLE, hole);
    a = max(a, hole);
    // once the smoke is thick and the drop has gone dark behind it, the burnt sheet goes
    a *= 1.0 - smoothstep(0.0, 0.12, o);
    vec3 col = c * a;

    // the ember: a thin glowing line along the edge, flickering, white-hot at its core
    float burning = step(0.0005, b) * (1.0 - smoothstep(0.93, 1.0, b));
    // (hotter in some stretches than others, and flickering)
    float fl = 0.25 + 0.95 * pow(noise(p * 7.0 + vec2(T * 0.6, -T * 0.9)), 1.4) + 0.35 * noise(p * 30.0 + vec2(T * 2.2, -T * 3.1));
    float e = exp(-pow((x + 0.003) / 0.007, 2.0)) * fl;
    float core = exp(-pow((x + 0.002) / 0.0028, 2.0)) * smoothstep(0.35, 0.9, fl);
    vec3 emb = mix(vec3(0.85, 0.16, 0.02), vec3(1.0, 0.62, 0.2), clamp(e, 0.0, 1.0));
    emb = mix(emb, vec3(1.0, 0.93, 0.72), core * 0.8);
    col += emb * (e * 1.15 + core * 0.9) * burning;
    // smouldering just inside the hole: the burnt edge still glowing in spots, cooling
    float smoulder = exp(x / 0.035) * step(x, 0.0) * smoothstep(0.55, 0.8, fbm(p * 16.0 + vec2(0.0, T * 0.25)));
    col += vec3(0.9, 0.22, 0.03) * smoulder * 1.2 * burning;
    // a warm cast on the paper just ahead of the edge
    col += vec3(0.55, 0.16, 0.02) * exp(-max(x, 0.0) / 0.05) * step(0.0, x) * 0.22 * burning;
    // small flames licking up off the edge
    float lick = pow(fbm(vec2(p.x * 7.0, p.y * 3.0 - T * 2.6)), 2.2);
    float flame = exp(-abs(x - 0.012) / 0.03) * lick * smoothstep(-0.01, 0.02, x);
    col += mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.75, 0.3), lick) * flame * 1.3 * burning;
    // sparks flying up off it
    float sp = sparks(p, 18.0, 2.4, 0.0) + 0.7 * sparks(p, 31.0, 3.6, 11.0);
    float near = exp(-pow((x - 0.1) / 0.16, 2.0));
    col += vec3(1.0, 0.7, 0.32) * sp * near * 1.6 * burning;

    // ---- the smoke ----
    vec2 w = vec2(fbm(p * 1.4 + vec2(0.0, -T * 0.08)), fbm(p * 1.4 + vec2(5.2, 1.7 - T * 0.1)));
    // a second warp layer, so the smoke folds and curls rather than just drifting
    vec2 w2 = vec2(fbm(p * 2.3 + w * 2.2 + vec2(1.7, 9.2 - T * 0.16)), fbm(p * 2.3 + w * 2.2 + vec2(8.3, 2.8 - T * 0.13)));
    vec2 bp = p * 2.2 + w2 * 1.6 + vec2(T * 0.02, -T * 0.2);
    float dens = fbm(bp);
    // the same smoke a little toward the light above: tells which side of each curl is lit
    float densL = fbm(bp + vec2(0.03, 0.09)) - dens;
    float fine = fbm(p * 6.5 + w2 * 2.4 + vec2(0.0, -T * 0.4));
    dens = dens * 0.7 + fine * 0.3;
    // it rises off the edge: where the edge was a little below here
    float xs = field(p - vec2((w.x - 0.5) * 0.2, 0.2 + 0.12 * w.y)) - R;
    float src = exp(-pow((xs - 0.02) / 0.13, 2.0)) * 0.75;
    src = max(src, 0.28 * smoothstep(0.02, -0.15, xs)); // the burnt part keeps smoking
    src *= smoothstep(0.0, 0.1, b);
    float fill = smoothstep(0.62, 0.97, b);
    float m = max(src * 0.8, fill);
    // then it lifts from the bottom up, just ahead of the footer
    float line = o * 1.55 - 0.2;
    float cleared = smoothstep(line - 0.05, line + 0.38, uv.y + (dens - 0.5) * 0.5);
    m *= mix(1.0, cleared, smoothstep(0.0, 0.06, o)) * (1.0 - smoothstep(0.88, 1.0, o));
    float sa = smoothstep(0.2, 0.75, dens + m * 0.55 - 0.2) * m;
    sa = clamp(sa * 1.15, 0.0, 0.97);
    float lit = smoothstep(0.3, 0.85, dens + (fine - 0.5) * 0.35);
    // self-shadowing: curls facing up catch the light, their undersides go dark
    float face = clamp(-densL * 5.0 + 0.5, 0.0, 1.0);
    lit = clamp(lit * 0.55 + face * 0.6 - 0.08, 0.0, 1.0);
    vec3 sc = mix(vec3(0.07, 0.055, 0.09), vec3(0.7, 0.66, 0.7), lit);
    // thin smoke scatters a little cool
    sc = mix(sc, vec3(0.42, 0.44, 0.54), (1.0 - smoothstep(0.35, 0.7, dens)) * 0.25);
    // lit from beneath by the fire
    sc += vec3(0.55, 0.18, 0.03) * exp(-abs(x) / 0.08) * burning * (1.0 - lit * 0.5);

    // smoke over the burn
    vec3 outc = sc * sa + col * (1.0 - sa * 0.9);
    float outa = sa + a * (1.0 - sa);
    gl_FragColor = vec4(outc, outa);
  }
`;

export default function BurnSmoke() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    let end = () => {};
    const start = () => (end = run(canvas) || end);
    const cancel = whenNearOrQuiet(document.querySelector(".reels") || canvas, start, 7000);
    return () => {
      cancel();
      end();
    };
  }, []);
  return <canvas className="burn-smoke" ref={ref} aria-hidden="true" />;
}

function run(canvas) {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return;
  let end = () => {};
  const cancel = buildProgram(gl, VERT, FRAG, (prog) => (end = burnLoop(canvas, gl, prog)));
  return () => {
    cancel();
    end();
  };
}

function burnLoop(canvas, gl, prog) {
  gl.useProgram(prog);
  bindNoise(gl, prog);
  const at = gl.getAttribLocation(prog, "aPos");
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const uRes = gl.getUniformLocation(prog, "uRes");
  const uTime = gl.getUniformLocation(prog, "uTime");
  const uB = gl.getUniformLocation(prog, "uB");
  const uO = gl.getUniformLocation(prog, "uO");

  const size = () => {
    // half the page's own size (phones too: their sharp screens would otherwise make it the
    // full page size, four times the pixels, for soft smoke nobody can see the difference in)
    const s = PHONE ? 0.5 : Math.min(1, (window.devicePixelRatio || 1) * 0.5);
    canvas.width = Math.max(2, Math.round(window.innerWidth * s));
    canvas.height = Math.max(2, Math.round(window.innerHeight * s));
  };
  size();
  window.addEventListener("resize", size);

  let raf;
  let shown = null;
  // eased toward the scroll values, so the fire moves on smoothly between wheel ticks
  let b = burn.b;
  let o = burn.o;
  let last = performance.now();
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const k = 1 - Math.exp(-dt * 9);
    b += (burn.b - b) * k;
    o += (burn.o - o) * k;
    if (Math.abs(burn.b - b) < 1e-4) b = burn.b;
    if (Math.abs(burn.o - o) < 1e-4) o = burn.o;
    const on = b > 0.001 && o < 0.999 && !document.hidden;
    if (on !== shown) {
      shown = on;
      canvas.style.visibility = on ? "visible" : "hidden";
    }
    if (!on) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, now / 1000);
    gl.uniform1f(uB, b);
    gl.uniform1f(uO, o);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", size);
  };
}
