"use client";

// The hero card: a Toasted rolling paper (near white, the TOASTED watermark in rows, a gum strip
// along the top, a soft fold), burnt away on every side, its edges still glowing,
// hanging from two silver chains that come down from above the screen and pass through holes
// punched in its top corners (each hole has a steel grommet).
//   - The paper is drawn by WebGL (two passes): once per size, the paper itself (fibres, laid
//     lines, watermark, gum, fold, gentle wrinkles, the scorch from tan to brown to char, ash) with its
//     burnt outline stored as a distance; then every frame, the live embers along that outline,
//     their glow, the soft shadow, and the holes.
//   - The chains are drawn link by link on a 2D canvas from metal sprites (face-on rings and
//     edge-on links, alternating, with baked shading and shadow), along a curve from the hole up
//     past the top of the screen. The last link goes through the hole and behind the paper.
//   - The card swings like a sign on two chains: a damped pendulum, nudged by a slow breeze and
//     by the pointer brushing past it, with a little twist; the chains lag behind as it swings.
import { useEffect, useRef } from "react";

const M = 56; // the paper canvas reaches this far past the card (css px), for its glow and shadow
const HOLE = { x: 0.15, y: 0.13 }; // the holes, as fractions of the card (from its top left)

const NOISE = /* glsl */ `
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
    return v;
  }
`;

const VERT = `attribute vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

// pass 1: the paper, and its burnt outline as a signed distance (in the alpha)
const PAPER = /* glsl */ `
  precision highp float;
  uniform vec2 uRes;
  uniform float uM;
  uniform float uDpr;
  uniform float uSeed;
  uniform vec4 uHoles;
  uniform float uHoleR;
  uniform sampler2D uWm;
  uniform float uWmOn;
  uniform vec2 uWmTile;
  ${NOISE}
  float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  vec2 hash2(vec2 p){ return vec2(hash(p), hash(p + 19.19)); }
  // crumpled paper breaks into flat facets with sharp creases between them: the nearest of a
  // jittered grid of points picks the facet (and its tilt); the gap to the second nearest is
  // the distance to the crease
  vec3 facets(vec2 q){
    vec2 i = floor(q), f = fract(q);
    float d1 = 9.0, d2 = 9.0;
    vec2 id = vec2(0.0);
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        vec2 o = hash2(i + g) * 0.85 + 0.075;
        float d = length(g + o - f);
        if (d < d1) { d2 = d1; d1 = d; id = i + g; } else if (d < d2) { d2 = d; }
      }
    vec2 tilt = hash2(id + 7.7) * 2.0 - 1.0;
    return vec3(tilt, d2 - d1);
  }
  void main(){
    vec2 p = gl_FragCoord.xy;
    vec2 c = uRes * 0.5;
    vec2 b = c - uM;
    vec2 q = p / uDpr + uSeed;
    // the outline, eaten away by the fire (deeper at the corners)
    float n = fbm(q / 90.0) * 0.55 + fbm(q / 28.0) * 0.3 + noise(q / 6.0) * 0.15;
    vec2 rel = abs(p - c) / b;
    float corner = smoothstep(0.5, 1.0, rel.x) * smoothstep(0.5, 1.0, rel.y);
    float bite = smoothstep(0.58, 0.78, fbm(q / 55.0 + 13.0));
    float d = sdBox(p - c, b, 6.0 * uDpr) + ((n - 0.5) * 2.0 * 20.0 + 12.0 + corner * 26.0 * n + bite * 14.0) * uDpr;
    // the fire spared the paper round the holes (it has to hold the chains)
    float near = min(length(p - uHoles.xy), length(p - uHoles.zw));
    d = min(d, mix(d, -18.0 * uDpr, smoothstep(uHoleR * 7.0, uHoleR * 2.5, near)));

    // a Toasted rolling paper: thin and near white, with fibre streaks along it, the fine laid
    // lines of the mould, the TOASTED watermark in staggered rows, a gum strip along the top and
    // a soft fold across the middle
    vec2 cp = (p - c) / uDpr;       // css px from the card's centre, y up
    vec2 hb = b / uDpr;             // the card's half size, css px
    float ty = hb.y - cp.y;         // css px down from the card's top edge
    vec3 paper = vec3(0.985, 0.968, 0.935) * (0.985 + 0.025 * fbm(q / 140.0));
    float streak = noise(vec2(q.x / 42.0, q.y / 1.2)) * 0.6 + noise(vec2(q.x / 110.0, q.y / 3.0)) * 0.4;
    paper *= 0.972 + 0.04 * streak;
    paper *= 1.0 - 0.014 * smoothstep(0.55, 1.0, sin(q.y * 2.1) * 0.5 + 0.5);
    paper *= 1.0 - 0.01 * smoothstep(0.93, 1.0, sin(q.x * 0.205) * 0.5 + 0.5);
    // the watermark
    float an = -0.15;
    vec2 wq = mat2(cos(an), sin(an), -sin(an), cos(an)) * (cp + vec2(0.0, 18.0)) / uWmTile;
    float wm = texture2D(uWm, wq).a * uWmOn;
    paper = mix(paper, vec3(0.95, 0.5, 0.5), wm * 0.24);
    // the gum strip, a touch yellower and glossy, with a fine line where it ends
    float gumH = clamp(hb.y * 0.42, 44.0, 76.0);
    float gum = smoothstep(gumH + 1.2, gumH - 1.2, ty);
    paper = mix(paper, paper * vec3(0.98, 0.87, 0.76), gum * 0.85);
    paper += gum * vec3(0.04) * smoothstep(0.55, 0.9, noise(vec2(q.x / 30.0, q.y / 3.0)));
    paper *= 1.0 - 0.1 * exp(-pow((ty - gumH) / 1.1, 2.0));
    // soft wrinkles (thin paper: gentle)
    vec3 fa = facets(q / 70.0 + fbm(q / 50.0) * 0.6);
    vec3 nn = normalize(vec3(fa.xy * 0.12, 1.0));
    float lit = dot(nn, normalize(vec3(-0.5, 0.6, 0.65)));
    paper *= 0.9 + 0.14 * lit;
    paper *= 1.0 - 0.05 * (1.0 - smoothstep(0.0, 0.04, fa.z));
    // the fold: a crease with a sliver of light under it, the half above in a little shade
    float fy = ty - hb.y * 1.12;
    paper *= 1.0 - 0.07 * exp(-pow(fy / 1.0, 2.0)) - 0.045 * smoothstep(0.0, 70.0, -fy) * smoothstep(-160.0, -40.0, fy);
    paper += 0.025 * exp(-pow((fy - 2.2) / 1.4, 2.0));

    // the scorch: tan, brown, then char at the edge, with grey ash flakes
    // (thin paper: the scorch is narrow)
    float w = (16.0 + 22.0 * fbm(q / 38.0 + 7.0)) * uDpr;
    float t = clamp((d + w) / w, 0.0, 1.0);
    vec3 col = mix(paper, paper * vec3(0.8, 0.6, 0.38), smoothstep(0.0, 0.5, t));
    col = mix(col, vec3(0.36, 0.2, 0.08), smoothstep(0.45, 0.8, t));
    col = mix(col, vec3(0.05, 0.035, 0.03), smoothstep(0.78, 0.9, t));
    // the charred crust: cracked, with grey ash flakes catching the light
    float crust = smoothstep(0.86, 1.0, t);
    float crack = pow(1.0 - abs(noise(q / 5.0) * 2.0 - 1.0), 6.0);
    col = mix(col, vec3(0.02, 0.015, 0.012), crust * crack * 0.8);
    float ash = smoothstep(0.62, 0.8, noise(q / 3.2 + 4.0)) * crust;
    col = mix(col, vec3(0.5, 0.47, 0.44), ash * 0.5);
    gl_FragColor = vec4(col, clamp(0.5 - (d / uDpr) / 80.0, 0.0, 1.0));
  }
`;

// pass 2, every frame: embers, glow, shadow, the holes and their grommets
const FIRE = /* glsl */ `
  precision highp float;
  uniform sampler2D uS;
  uniform vec2 uRes;
  uniform float uDpr;
  uniform float uTime;
  uniform vec4 uHoles;
  uniform float uHoleR;
  ${NOISE}
  float distAt(vec2 uv){ return (0.5 - texture2D(uS, uv).a) * 80.0 * uDpr; }
  // a steel grommet round a hole: returns its colour (rgb) and coverage (a)
  vec4 grommet(vec2 p, vec2 h){
    float r = length(p - h);
    float rw = uHoleR * 0.6;
    float tt = (r - uHoleR) / rw;
    float a = smoothstep(-0.08, 0.04, tt) * smoothstep(1.06, 0.94, tt);
    vec2 dir = (p - h) / max(r, 0.001);
    float g = dot(dir, normalize(vec2(-0.6, 0.8)));
    // a rolled rim: the inner slope catches the light from the other side
    float s = mix(-g, g, smoothstep(0.25, 0.65, tt));
    vec3 metal = mix(vec3(0.3, 0.32, 0.36), vec3(0.96, 0.97, 0.99), 0.5 + 0.5 * s);
    metal += vec3(1.0) * pow(max(0.0, s), 12.0) * 0.5 * smoothstep(0.3, 0.6, tt);
    return vec4(metal, a);
  }
  void main(){
    vec2 p = gl_FragCoord.xy;
    vec2 uv = p / uRes;
    vec4 S = texture2D(uS, uv);
    float d = (0.5 - S.a) * 80.0 * uDpr;
    float cov = smoothstep(0.9 * uDpr, -0.9 * uDpr, d);
    vec2 q = p / uDpr;

    // embers: a live line just inside the burnt edge, flickering and crawling
    float fl = noise(q / 8.0 + vec2(0.0, -uTime * 1.2)) * 0.6 + noise(q / 28.0 + uTime * 0.22) * 0.4;
    float hot = smoothstep(0.42, 0.78, fl);
    float band = exp(-pow((d + 2.4 * uDpr) / (3.0 * uDpr), 2.0));
    float inner = exp(-pow((d + 8.0 * uDpr) / (6.0 * uDpr), 2.0)) * smoothstep(0.6, 0.86, fl) * 0.4;
    float e = band * (0.03 + 1.6 * hot) + inner;
    vec3 ember = mix(vec3(1.0, 0.22, 0.03), vec3(1.0, 0.85, 0.5), clamp(hot * band * 1.2, 0.0, 1.0));
    vec3 col = S.rgb + ember * e;

    // glow just past the edge, where it is hot
    float glowA = exp(-max(d, 0.0) / (6.0 * uDpr)) * (0.03 + 0.5 * hot) * smoothstep(-3.0 * uDpr, 1.0 * uDpr, d);
    vec3 glowC = mix(vec3(1.0, 0.32, 0.06), vec3(1.0, 0.62, 0.2), hot);


    // a soft shadow below and right
    vec2 so = vec2(12.0, -18.0) * uDpr / uRes;
    float sh = 0.0;
    for (int i = 0; i < 6; i++) {
      float an = float(i) * 1.0472;
      vec2 o = so + vec2(cos(an), sin(an)) * 7.0 * uDpr / uRes;
      sh += smoothstep(16.0 * uDpr, -16.0 * uDpr, distAt(uv - o));
    }
    sh = sh / 6.0 * 0.55;

    // the holes, with a steel grommet each
    for (int i = 0; i < 2; i++) {
      vec2 h = i == 0 ? uHoles.xy : uHoles.zw;
      float hr = length(p - h);
      // a faint dent in the paper round the grommet
      col *= 1.0 - 0.25 * exp(-pow((hr - uHoleR * 1.75) / (uHoleR * 0.35), 2.0));
      vec4 g = grommet(p, h);
      col = mix(col, g.rgb, g.a);
      cov *= smoothstep(uHoleR - 0.8 * uDpr, uHoleR + 0.4 * uDpr, hr);
      sh *= smoothstep(uHoleR * 0.6, uHoleR * 1.2, length(p - h + vec2(12.0, -18.0) * uDpr));
    }

    float under = max(glowA, sh);
    vec3 underC = glowC * glowA;
    float a = cov + (1.0 - cov) * under;
    gl_FragColor = vec4(col * cov + (1.0 - cov) * underC, a);
  }
`;

function compile(gl, vs, fs) {
  const prog = gl.createProgram();
  [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ].forEach(([type, src]) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(prog, sh);
  });
  gl.bindAttribLocation(prog, 0, "aPos");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  const loc = {};
  const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const u = gl.getActiveUniform(prog, i);
    loc[u.name] = gl.getUniformLocation(prog, u.name);
  }
  return { prog, loc };
}

// the paper's renderer: build(w, h, dpr, holes) once per size, then frame(t) every frame
function paperRenderer(canvas) {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return null;
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const paper = compile(gl, VERT, PAPER);
  const fire = compile(gl, VERT, FIRE);
  const tex = gl.createTexture();
  const fbo = gl.createFramebuffer();
  const seed = Math.random() * 500;
  let W = 0;
  let H = 0;
  let dpr = 1;
  let holes = [0, 0, 0, 0];
  let holeR = 6;
  // the watermark tile: two logos, staggered, so the rows repeat offset by half
  const wmTex = gl.createTexture();
  let wmOn = 0;
  return {
    watermark(img) {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const x = c.getContext("2d");
      const lw = 118;
      const lh = (lw * img.height) / img.width;
      x.drawImage(img, 64 - lw / 2, 64 - lh / 2, lw, lh);
      x.drawImage(img, 192 - lw / 2, 192 - lh / 2, lw, lh);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, wmTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR));
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.REPEAT));
      gl.activeTexture(gl.TEXTURE0);
      wmOn = 1;
      if (W) this.build(W, H, dpr, holes, holeR);
    },
    build(w, h, d, hs, hr) {
      W = w;
      H = h;
      dpr = d;
      holes = hs;
      holeR = hr;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR));
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.viewport(0, 0, W, H);
      gl.useProgram(paper.prog);
      gl.uniform2f(paper.loc.uRes, W, H);
      gl.uniform1f(paper.loc.uM, M * dpr);
      gl.uniform1f(paper.loc.uDpr, dpr);
      gl.uniform1f(paper.loc.uSeed, seed);
      gl.uniform4f(paper.loc.uHoles, ...holes);
      gl.uniform1f(paper.loc.uHoleR, holeR);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, wmTex);
      gl.uniform1i(paper.loc.uWm, 1);
      gl.uniform1f(paper.loc.uWmOn, wmOn);
      gl.uniform2f(paper.loc.uWmTile, 210, 210);
      gl.activeTexture(gl.TEXTURE0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    frame(t) {
      if (!W) return;
      gl.viewport(0, 0, W, H);
      gl.useProgram(fire.prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(fire.loc.uS, 0);
      gl.uniform2f(fire.loc.uRes, W, H);
      gl.uniform1f(fire.loc.uDpr, dpr);
      gl.uniform1f(fire.loc.uTime, t);
      gl.uniform4f(fire.loc.uHoles, ...holes);
      gl.uniform1f(fire.loc.uHoleR, holeR);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

// ---------- the chains ----------
// a link sprite, its length along x. face: a ring seen face on; otherwise edge on.
function linkSprite(len, wid, t, face, dpr) {
  const pad = Math.ceil(t * 1.5 + 6);
  const c = document.createElement("canvas");
  c.width = Math.ceil((len + pad * 2) * dpr);
  c.height = Math.ceil(((face ? wid : t * 1.2) + pad * 2) * dpr);
  const x = c.getContext("2d");
  x.scale(dpr, dpr);
  const cw = c.width / dpr;
  const ch = c.height / dpr;
  x.translate(cw / 2, ch / 2);
  x.lineCap = "round";
  x.lineJoin = "round";
  if (face) {
    const r = (wid - t) / 2;
    const hl = (len - t) / 2 - r;
    const path = new Path2D();
    path.moveTo(-hl, -r);
    path.lineTo(hl, -r);
    path.arc(hl, 0, r, -Math.PI / 2, Math.PI / 2);
    path.lineTo(-hl, r);
    path.arc(-hl, 0, r, Math.PI / 2, (Math.PI * 3) / 2);
    path.closePath();
    // the dark wire and its shadow
    x.shadowColor = "rgba(0,0,0,0.55)";
    x.shadowBlur = 4;
    x.shadowOffsetX = 2;
    x.shadowOffsetY = 3;
    x.strokeStyle = "#1f2328";
    x.lineWidth = t;
    x.stroke(path);
    x.shadowColor = "transparent";
    // polished steel: bands of light and dark round the ring
    const g = x.createLinearGradient(-len / 2, -wid / 2, len / 2, wid / 2);
    g.addColorStop(0, "#f7f9fb");
    g.addColorStop(0.28, "#a9b1bb");
    g.addColorStop(0.5, "#596270");
    g.addColorStop(0.72, "#d4dae1");
    g.addColorStop(1, "#7d8692");
    x.strokeStyle = g;
    x.lineWidth = t * 0.78;
    x.stroke(path);
    // a bright highlight along the top of the wire
    const hgl = x.createLinearGradient(-len / 2, -wid / 2, len / 4, wid / 2);
    hgl.addColorStop(0, "rgba(255,255,255,0.95)");
    hgl.addColorStop(0.6, "rgba(255,255,255,0)");
    x.save();
    x.translate(-t * 0.12, -t * 0.14);
    x.strokeStyle = hgl;
    x.lineWidth = t * 0.24;
    x.stroke(path);
    x.restore();
  } else {
    const th = t * 1.3;
    const g = x.createLinearGradient(0, -th / 2, 0, th / 2);
    g.addColorStop(0, "#2c3138");
    g.addColorStop(0.3, "#eef1f5");
    g.addColorStop(0.55, "#8f98a3");
    g.addColorStop(1, "#262a30");
    x.shadowColor = "rgba(0,0,0,0.55)";
    x.shadowBlur = 4;
    x.shadowOffsetX = 2;
    x.shadowOffsetY = 3;
    x.beginPath();
    x.roundRect(-len / 2, -th / 2, len, th, th / 2);
    x.fillStyle = g;
    x.fill();
    x.shadowColor = "transparent";
    // the far wire just showing along the middle
    x.fillStyle = "rgba(20,22,26,0.35)";
    x.fillRect(-len / 2 + t, -th * 0.06, len - t * 2, th * 0.12);
    x.fillStyle = "rgba(255,255,255,0.7)";
    x.fillRect(-len / 2 + th * 0.5, -th * 0.28, len - th, th * 0.1);
  }
  return { c, w: cw, h: ch };
}

// a chain hanging from (ax, ay) to the hole (hx, hy), bowed sideways by `bow`
function drawChain(ctx, S, hx, hy, ax, ay, bow, holeR, clipW) {
  const cx = (hx + ax) / 2 + bow;
  const cy = (hy + ay) / 2;
  // sample the curve by arc length
  const pts = [];
  let len = 0;
  let px = hx;
  let py = hy;
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const x = (1 - t) * (1 - t) * hx + 2 * (1 - t) * t * cx + t * t * ax;
    const y = (1 - t) * (1 - t) * hy + 2 * (1 - t) * t * cy + t * t * ay;
    if (i) len += Math.hypot(x - px, y - py);
    pts.push([x, y, len]);
    px = x;
    py = y;
  }
  const at = (s) => {
    let j = 1;
    while (j < pts.length - 1 && pts[j][2] < s) j++;
    const a = pts[j - 1];
    const b = pts[j];
    const k = (s - a[2]) / Math.max(0.001, b[2] - a[2]);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[1] - a[1], b[0] - a[0])];
  };
  // links from the hole upwards: edge on, face on, edge on...
  const first = S.len / 2 - holeR * 0.7;
  const links = [];
  for (let i = 0, s = first; s < len + S.len; i++, s += S.pitch) links.push([i, s]);
  // the rings first, then the edge-on links over their ends, so they read as interlocked
  for (const pass of [1, 0]) {
    for (const [i, s] of links) {
      if (i % 2 !== pass) continue;
      const [x, y, ang] = at(Math.min(s, len));
      const sp = i % 2 ? S.face : S.edge;
      ctx.save();
      if (i === 0) {
        // through the hole: above the hole, or inside it; behind the paper anywhere else
        const clip = new Path2D();
        clip.rect(hx - clipW, hy - 2000, clipW * 2, 2000);
        clip.arc(hx, hy, holeR, 0, Math.PI * 2);
        ctx.clip(clip);
      }
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.drawImage(sp.c, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
      ctx.restore();
    }
  }
}

export default function BurntCard({ children }) {
  const card = useRef(null);
  const paper = useRef(null);
  const chains = useRef(null);
  const holes = useRef([]);

  useEffect(() => {
    const cardEl = card.current;
    const paperEl = paper.current;
    const chainEl = chains.current;
    const R = paperRenderer(paperEl);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cctx = chainEl.getContext("2d");
    let S = null;
    let holeR = 6;

    // sizes: the paper canvas round the card, the chain canvas over the hero, the link sprites
    const size = () => {
      const w = cardEl.offsetWidth;
      const h = cardEl.offsetHeight;
      const pw = Math.round((w + M * 2) * dpr);
      const ph = Math.round((h + M * 2) * dpr);
      paperEl.width = pw;
      paperEl.height = ph;
      holeR = Math.max(5, Math.min(9, w * 0.016));
      const hx = (M + HOLE.x * w) * dpr;
      const hy = ph - (M + HOLE.y * h) * dpr;
      R?.build(pw, ph, dpr, [hx, hy, pw - hx, hy], holeR * dpr);
      const cr = chainEl.getBoundingClientRect();
      chainEl.width = Math.round(cr.width * dpr);
      chainEl.height = Math.round(cr.height * dpr);
      const len = Math.max(17, Math.min(30, w * 0.058));
      const t = len * 0.15;
      S = { len, pitch: len - t * 1.9, face: linkSprite(len, len * 0.56, t, true, dpr), edge: linkSprite(len, len * 0.56, t, false, dpr) };
    };
    size();
    const wm = new Image();
    wm.onload = () => R?.watermark(wm);
    wm.src = "/logo-letters.png";
    const ro = new ResizeObserver(size);
    ro.observe(cardEl);
    ro.observe(chainEl);

    // the swing: a damped pendulum (phi) and a little twist (psi)
    let phi = 0;
    let vphi = 0;
    let psi = 0;
    let vpsi = 0;
    let L = 300;
    const onMove = (e) => {
      const r = cardEl.getBoundingClientRect();
      const pad = 30;
      if (e.clientX < r.left - pad || e.clientX > r.right + pad || e.clientY < r.top - pad || e.clientY > r.bottom + pad) return;
      const mx = e.movementX || 0;
      const my = e.movementY || 0;
      vphi += (mx / L) * 0.25;
      vpsi += ((e.clientX - (r.left + r.width / 2)) / r.width) * my * 0.0025 - mx * 0.0006;
    };
    window.addEventListener("pointermove", onMove);

    let visible = true;
    const hero = cardEl.closest(".hero");
    const io = new IntersectionObserver(([en]) => (visible = en.isIntersecting));
    if (hero) io.observe(hero);

    let raf;
    let last = performance.now();
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!visible || document.hidden) return;
      const t = now / 1000;

      // swing
      const wind = reduce ? 0 : Math.sin(t * 0.7) * 0.016 + Math.sin(t * 1.9 + 1) * 0.008;
      vphi += (-6.5 * Math.sin(phi) - 0.9 * vphi + wind) * dt;
      phi = Math.max(-0.3, Math.min(0.3, phi + vphi * dt));
      vpsi += (-14 * psi - 1.6 * vpsi - vphi * 0.05) * dt;
      psi = Math.max(-0.12, Math.min(0.12, psi + vpsi * dt));
      cardEl.style.transform = `translate3d(${(L * Math.sin(phi)).toFixed(2)}px, ${(L * (1 - Math.cos(phi))).toFixed(2)}px, 0) rotate(${psi.toFixed(4)}rad)`;

      R?.frame(t);

      // chains: from each hole straight up past the top of the hero, lagging as the card swings
      const cr = chainEl.getBoundingClientRect();
      cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cctx.clearRect(0, 0, cr.width, cr.height);
      if (!S) return;
      const sway = L * Math.sin(phi);
      holes.current.forEach((el, i) => {
        if (!el) return;
        const hr = el.getBoundingClientRect();
        const hx = hr.left + hr.width / 2 - cr.left;
        const hy = hr.top + hr.height / 2 - cr.top;
        const ax = hx - sway;
        const ay = -60;
        if (i === 0) L = Math.max(120, hy - ay);
        const bow = -vphi * L * 0.12 + Math.sin(t * 2.2 + i * 1.7) * 1.2;
        drawChain(cctx, S, hx, hy, ax, ay, bow, holeR, S.len);
      });
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <>
      <canvas className="hc-chains" ref={chains} aria-hidden="true" />
      <div className="hero-copy">
        <div className="hero-card-wrap">
          <div className="hero-card" ref={card}>
            <canvas className="hc-paper" ref={paper} aria-hidden="true" />
            <i className="hc-hole" ref={(el) => (holes.current[0] = el)} style={{ left: `${HOLE.x * 100}%`, top: `${HOLE.y * 100}%` }} aria-hidden="true" />
            <i className="hc-hole" ref={(el) => (holes.current[1] = el)} style={{ left: `${(1 - HOLE.x) * 100}%`, top: `${HOLE.y * 100}%` }} aria-hidden="true" />
            <div className="hc-content">{children}</div>
          </div>
        </div>
      </div>
    </>
  );
}
