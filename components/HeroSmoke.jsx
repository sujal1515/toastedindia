"use client";

// The smoke between the hero and the thinker. As the hero scrolls up, a bank of smoke rolls in
// along its bottom edge and rises with it, thickens until it fills the screen, then lifts away
// from the bottom up and the thinker is there, condensing out of it (think.show). It is driven
// by think.veil (0..1, written by components/Thinker.jsx), and only drawn while that is
// between 0 and 1. WebGL, at half resolution (smoke is soft), over the page.
import { useEffect, useRef } from "react";
import { think } from "@/lib/store";

const VERT = `attribute vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;
const FRAG = /* glsl */ `
  precision highp float;
  uniform vec2 uRes;
  uniform float uTime;
  uniform float uV;
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.02 + 17.1; a *= 0.5; }
    return v;
  }
  void main(){
    vec2 uv = gl_FragCoord.xy / uRes;
    vec2 p = vec2(uv.x * uRes.x / uRes.y, uv.y);
    float t = uTime;
    float v = uV;

    // billowing smoke, rising and curling (domain-warped noise drifting up)
    vec2 w = vec2(fbm(p * 1.5 + vec2(0.0, -t * 0.07)), fbm(p * 1.5 + vec2(5.2, 1.7 - t * 0.09)));
    float dens = fbm(p * 2.1 + w * 1.7 + vec2(t * 0.015, -t * 0.16));
    float fine = fbm(p * 6.0 + w * 2.2 + vec2(0.0, -t * 0.32));
    dens = dens * 0.72 + fine * 0.28;

    // a bank along the hero's bottom edge, rising with it (the edge is at 1.3 v up the screen)
    float edge = 1.3 * v;
    float grow = smoothstep(0.0, 0.5, v);
    float band = exp(-pow((uv.y - edge + 0.02 + (w.x - 0.5) * 0.25) / (0.09 + 0.5 * grow), 2.0)) * smoothstep(0.0, 0.07, v);
    // it fills the screen...
    float fill = smoothstep(0.24, 0.52, v);
    // ...then lifts away from the bottom up, and the thinker is there
    float lift = smoothstep(0.55, 0.98, v);
    float line = lift * 1.6 - 0.3;
    float cleared = smoothstep(line - 0.05, line + 0.4, uv.y + (dens - 0.5) * 0.5);
    float m = max(band, fill) * mix(1.0, cleared, smoothstep(0.0, 0.05, lift)) * (1.0 - smoothstep(0.9, 1.0, v));

    float a = smoothstep(0.2, 0.75, dens + m * 0.5 - 0.2) * m;
    a = clamp(a * 1.15, 0.0, 0.95);
    // lit from above: pale lavender on the tops of the billows, deep violet in their shade,
    // a touch of warmth low down
    float lit = smoothstep(0.32, 0.85, dens + (fine - 0.5) * 0.35);
    vec3 col = mix(vec3(0.1, 0.075, 0.2), vec3(0.76, 0.7, 0.92), lit);
    col = mix(col, col * vec3(1.12, 0.86, 0.82), (1.0 - uv.y) * 0.3);
    gl_FragColor = vec4(col * a, a);
  }
`;

export default function HeroSmoke() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return;
    const prog = gl.createProgram();
    [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ].forEach(([type, src]) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(prog, sh);
    });
    gl.bindAttribLocation(prog, 0, "aPos");
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, "uRes");
    const uTime = gl.getUniformLocation(prog, "uTime");
    const uV = gl.getUniformLocation(prog, "uV");

    const size = () => {
      const s = Math.min(1, (window.devicePixelRatio || 1) * 0.5);
      canvas.width = Math.max(2, Math.round(window.innerWidth * s));
      canvas.height = Math.max(2, Math.round(window.innerHeight * s));
    };
    size();
    window.addEventListener("resize", size);

    let raf;
    let shown = null;
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const v = think.veil;
      const on = v > 0.001 && v < 0.999 && !document.hidden;
      if (on !== shown) {
        shown = on;
        canvas.style.visibility = on ? "visible" : "hidden";
      }
      if (!on) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, now / 1000);
      gl.uniform1f(uV, v);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", size);
    };
  }, []);
  return <canvas className="hero-smoke" ref={ref} aria-hidden="true" />;
}
