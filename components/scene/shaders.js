import { NOISE_GLSL } from "@/lib/glkit";

export const noise = /* glsl */ `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float vnoise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
    for (int i = 0; i < 5; i++){ v += a * vnoise(p); p = m * p; a *= 0.5; }
    return v;
  }
`;

// the same layered noise, over a vnoise read from a texture (lib/glkit.js)
export const fbmGlsl = /* glsl */ `
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
    for (int i = 0; i < 5; i++){ v += a * vnoise(p); p = m * p; a *= 0.5; }
    return v;
  }
`;

/* ---------- Smoke: smooth gradient noise, so it billows instead of looking blocky ---------- */
// sfbm(p, octaves) is about -0.5..0.5. Each octave is turned a little so no grid shows through.
export const smokeLib = /* glsl */ `
  vec2 sgrad(vec2 p){
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
  }
  float gnoise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(dot(sgrad(i), f), dot(sgrad(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
               mix(dot(sgrad(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), dot(sgrad(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x), u.y);
  }
  float sfbm(vec2 p, int oct){
    float v = 0.0, a = 0.5;
    mat2 m = mat2(1.62, 1.18, -1.18, 1.62);
    for (int i = 0; i < 7; i++){
      if (i >= oct) break;
      v += a * gnoise(p);
      p = m * p + 3.1;
      a *= 0.5;
    }
    return v;
  }
`;

/* ---------- Full-screen smoke background ---------- */
export const bgVert = /* glsl */ `
  varying vec2 vUv;
  void main(){
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

// The smoke is soft, so it's worked out at a reduced size into a texture (bgFrag, with the smoke's
// thickness in alpha), then stretched over the screen with the crisp parts, the halftone dots and
// the film grain, added at full size (bgShowFrag). Same picture, a fraction of the work.
export const bgFrag = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uAspect;
  uniform float uWarp;
  uniform float uHero;   // 1 through the hero and the thinker section, fades as the story starts
  uniform vec2 uCenter;  // where the vortex sits (behind David's head, then behind the thinker)
  uniform vec2 uMouse;
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uHot;
  uniform vec3 uTrail[10];   // pointer smoke: x, y (in p units) and age in seconds
  ${NOISE_GLSL}
  ${fbmGlsl}
  mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  void main(){
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
    float t = uTime * 0.06;

    // the pointer leaves puffs that swell, rise and fade; they thicken the smoke where they are
    float trail = 0.0;
    for (int i = 0; i < 10; i++) {
      vec3 tp = uTrail[i];
      if (tp.z < 0.0 || tp.z > 3.0) continue;
      float age = tp.z;
      vec2 c = tp.xy + vec2(sin(age * 1.4 + float(i)) * 0.03, age * 0.07);
      float rr = 0.05 + age * 0.09;
      vec2 d = p - c;
      trail += exp(-dot(d, d) / (rr * rr)) * (1.0 - age / 3.0);
    }
    trail = clamp(trail, 0.0, 1.0);

    // domain-warped smoke (the same flow as the original hero)
    vec2 q = vec2(fbm(p * 1.4 + vec2(0.0, t)), fbm(p * 1.4 + vec2(5.2, -t * 1.3)));
    vec2 w = vec2(fbm(p * 1.8 + 3.5 * q + vec2(1.7, 9.2) + t * 0.6),
                  fbm(p * 1.8 + 3.5 * q + vec2(8.3, 2.8) - t * 0.5));
    float f = fbm(p * 1.3 + (2.6 + uWarp * 2.0 + trail * 1.2) * w + uMouse * 0.25);
    f += trail * 0.22;

    vec3 col = mix(uDeep, uMid, smoothstep(0.15, 0.85, f));
    col = mix(col, uHot, smoothstep(0.62, 1.05, f + length(q) * 0.28) * 0.75);

    // a slow vortex of smoke wrapping round a soft glow (no rays out of it: they all met at one
    // point, which showed as a pinch in the middle)
    vec2 hp = p - uCenter;
    float hr = length(hp);
    vec2 sp = rot(1.1 / (hr + 0.35) + uTime * 0.09) * hp;
    float arms = fbm(sp * 2.6 + q * 1.5);
    float vortex = smoothstep(0.42, 0.9, arms) * smoothstep(1.0, 0.08, hr);
    col += mix(uMid * 1.3, uHot, arms * 0.5) * vortex * 0.16 * uHero;
    float core = exp(-hr * hr * 4.2) * (0.85 + 0.15 * sin(uTime * 0.8));
    col += (vec3(0.42, 0.3, 0.95) * 0.5 + vec3(1.0, 0.8, 0.3) * 0.08) * core * uHero;

    // ember glow following the pointer, hotter in the fresh trail
    float glow = smoothstep(0.75, 0.0, length(p - uMouse * vec2(uAspect, 1.0) * 0.5));
    col += uHot * (glow * 0.10 + trail * 0.06);

    gl_FragColor = vec4(col, f);
  }
`;
export const bgShowFrag = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uAspect;
  uniform sampler2D uSmoke;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  void main(){
    vec4 s = texture2D(uSmoke, vUv);
    vec3 col = s.rgb;
    // poster-style halftone dots
    vec2 g = vUv * vec2(uAspect, 1.0) * 90.0;
    float dots = smoothstep(0.32, 0.28, length(fract(g) - 0.5));
    col += dots * 0.035 * smoothstep(0.3, 0.9, s.a);

    // vignette + grain
    float r = length((vUv - 0.5) * vec2(uAspect, 1.0));
    col *= 1.0 - 0.55 * smoothstep(0.35, 1.05, r);
    col += (hash(vUv * 900.0 + uTime) - 0.5) * 0.035;

    gl_FragColor = vec4(col, 1.0);
  }
`;

/* ---------- Rolling paper: a flat leaf that rolls itself, then twists into a cone ---------- */
export const paperVert = /* glsl */ `
  uniform float uRoll;   // 0..1: the roll front travels up the leaf, like a carpet
  uniform float uTight;  // 0..1: the finished roll twists into a cone
  uniform float uWave;   // 0..1: how much the loose part of the leaf flutters
  uniform float uFold;   // 0..1: the lengthwise crease every leaf has from being interleaved in the pack
  uniform float uTime;
  uniform float uH;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vWound;
  void main(){
    vUv = uv;
    float y = position.y + uH * 0.5;
    float r = 0.115;
    float front = uRoll * uH;
    float cone = mix(1.0, mix(0.62, 1.3, uv.x), uTight);

    vec3 p = position;
    vec3 n = vec3(0.0, 0.0, 1.0);
    float yy = y;
    float zz = 0.0;
    vWound = 0.0;
    if (y < front) {
      float a = (front - y) / r;          // how far this strip has wound round
      float rr = r * (1.0 - 0.012 * a);   // inner layers sit a little tighter
      yy = front - sin(a) * rr * cone;
      zz = (r - cos(a) * rr) * cone;
      n = vec3(0.0, sin(a), cos(a));
      vWound = a;
    } else {
      // the loose part of the leaf is never perfectly flat
      float lift = (y - front) / uH;
      float wx = position.x * 2.1 + uTime * 0.9;
      float wy = y * 4.6 - uTime * 1.2;
      zz = (sin(wx) * 0.075 + sin(wy) * 0.045 + sin(wx * 2.3 + wy) * 0.024) * uWave * lift;
      zz += abs(position.y) * 0.42 * uFold;
      n = normalize(vec3(-cos(wx) * 0.16 * uWave * lift, -cos(wy) * 0.2 * uWave * lift - sign(position.y) * 0.42 * uFold, 1.0));
    }
    p.y = yy - mix(uH * 0.5, front, uRoll);
    p.z = zz - r * cone * uRoll;

    vNormal = normalize(normalMatrix * n);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

export const paperFrag = /* glsl */ `
  precision highp float;
  uniform float uRoll;
  uniform float uTight;
  uniform float uEmber;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uFade;      // 0..1: atmospheric fade for leaves deep in the background
  uniform vec3 uFogCol;
  uniform sampler2D uMark;  // the brand watermark pressed into the sheet
  uniform vec3 uL1;         // key light direction, in view space
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vWound;
  ${noise}
  void main(){
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(vView);

    /* --- the sheet itself --- */
    // long fibres running both ways, plus slow mottling, like real pulp
    float fibA = fbm(vUv * vec2(260.0, 36.0));
    float fibB = fbm(vUv * vec2(34.0, 240.0) + 7.0);
    float fibre = mix(fibA, fibB, 0.5);
    float mottle = fbm(vUv * vec2(9.0, 5.0) + 3.0);
    n = normalize(n + vec3(fibA - 0.5, fibB - 0.5, 0.0) * 0.24);

    // watermark: laid lines, chain lines and a diagonal pattern pressed into the paper.
    // Pressed = thinner, so it barely changes the colour but lets more light through.
    float laid = smoothstep(0.34, 0.5, abs(fract(vUv.y * 46.0) - 0.5));
    float chain = smoothstep(0.46, 0.5, abs(fract(vUv.x * 9.0) - 0.5));
    float diag = smoothstep(0.44, 0.5, abs(fract((vUv.x * 3.2 + vUv.y) * 11.0) - 0.5));
    float mark = texture2D(uMark, vUv * vec2(2.0, 1.0)).r;
    float thin = clamp(laid * 0.3 + chain * 0.4 + diag * 0.35 + mark * 0.9, 0.0, 1.0);
    // the fold line down the middle of every interleaved leaf
    float crease = smoothstep(0.01, 0.0, abs(vUv.y - 0.5));

    // unbleached paper, as Toasted's leaves are
    vec3 albedo = vec3(0.9, 0.82, 0.68);
    albedo *= 0.93 + 0.1 * fibre;
    albedo -= mottle * 0.035 + thin * 0.05 + crease * 0.07;

    // glossy gum strip along the top edge
    float gum = smoothstep(0.925, 0.94, vUv.y);
    albedo = mix(albedo, vec3(0.86, 0.74, 0.55), gum * 0.55);

    // rolled cardboard filter tip
    float tip = smoothstep(0.2, 0.19, vUv.x) * uTight;
    vec3 card = vec3(0.86, 0.72, 0.52) * (0.88 + 0.22 * fbm(vUv * vec2(420.0, 8.0)));
    albedo = mix(albedo, card, tip);

    /* --- light --- */
    vec3 L1 = normalize(uL1);                     // key
    vec3 L2 = normalize(vec3(-0.8, -0.2, 0.35));  // coral fill
    float d1 = max(dot(n, L1), 0.0);
    float d2 = max(dot(n, L2), 0.0);
    float wrap = dot(n, L1) * 0.5 + 0.5;
    vec3 col = albedo * (0.46 + 0.5 * d1 + 0.14 * wrap);
    col += albedo * vec3(1.0, 0.36, 0.36) * d2 * 0.34;

    // thin paper glows when the light is behind it; the watermark shows up brightest
    float through = max(dot(-n, L1), 0.0) * exp(-max(vWound - 3.0, 0.0) * 0.4) * (1.0 - tip);
    col += albedo * vec3(1.0, 0.88, 0.66) * through * (0.3 + 0.95 * thin);

    // layers inside the roll shade each other
    col *= 1.0 - 0.5 * (1.0 - exp(-max(vWound - 5.6, 0.0) * 0.5));

    vec3 h = normalize(L1 + v);
    col += pow(max(dot(n, h), 0.0), 48.0) * (0.05 + 0.55 * gum);
    col += pow(1.0 - max(dot(n, v), 0.0), 3.0) * vec3(1.0, 0.4, 0.4) * 0.2;

    /* --- the lit end: scorched paper, char line, glowing ring, ash --- */
    if (uEmber > 0.001) {
      float line = 1.0 - 0.13 * uEmber;                         // where the burn has reached
      float jag = (fbm(vec2(vUv.y * 46.0, uTime * 0.35)) - 0.5) * 0.035;
      float x = vUv.x + jag;
      float scorch = smoothstep(line - 0.07, line, x);
      float charred = smoothstep(line - 0.012, line + 0.008, x);
      float ring = exp(-pow((x - (line + 0.022)) / 0.016, 2.0));
      float ash = smoothstep(line + 0.035, line + 0.07, x);
      float flick = 0.7 + 0.3 * sin(uTime * 7.0 + vUv.y * 40.0) * fbm(vUv * 70.0 + uTime * 0.8);
      float cracks = smoothstep(0.52, 0.7, fbm(vUv * vec2(120.0, 46.0) + uTime * 0.15));

      col = mix(col, col * vec3(0.62, 0.42, 0.22), scorch * 0.85);
      col = mix(col, vec3(0.05, 0.035, 0.03), charred);
      vec3 ashCol = vec3(0.62, 0.6, 0.58) * (0.6 + 0.6 * fbm(vUv * vec2(160.0, 60.0)));
      col = mix(col, ashCol, ash * 0.9);
      col += vec3(1.0, 0.34, 0.05) * ring * 2.4 * flick * uEmber;
      col += vec3(1.0, 0.8, 0.35) * pow(ring, 3.0) * flick * uEmber;
      col += vec3(1.0, 0.3, 0.04) * ash * cracks * 1.3 * flick * uEmber;
    }

    col = mix(col, uFogCol, uFade);
    gl_FragColor = vec4(col, uOpacity);
  }
`;

/* ---------- 3D logo: lit face with a sheen that sweeps across ---------- */
export const logoVert = /* glsl */ `
  varying vec2 vUv;
  void main(){
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const logoFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uTime;
  varying vec2 vUv;
  void main(){
    float a = texture2D(uMap, vUv).a;
    if (a < 0.5) discard;
    // soft top-light across the face
    vec3 col = vec3(0.965, 0.94, 0.86) * (0.9 + 0.13 * vUv.y);
    // the edge of each letter sits a touch darker, like a pressed bevel
    col *= 0.9 + 0.1 * smoothstep(0.5, 0.95, a);
    // sheen
    float sweep = fract(uTime * 0.16) * 2.4 - 0.7;
    float band = smoothstep(0.09, 0.0, abs(vUv.x + vUv.y * 0.35 - sweep));
    col += band * 0.22;
    gl_FragColor = vec4(col, 1.0);
  }
`;

/* ---------- Smoke particles ---------- */
export const smokeVert = /* glsl */ `
  attribute vec3 aSeed;
  uniform float uTime;
  uniform float uPixelRatio;
  #ifdef CAP
  uniform float uMaxSize; // phones: a puff never grows past this many pixels across
  #endif
  varying float vLife;
  varying vec3 vSeed;
  varying float vSpin;
  void main(){
    float life = fract(uTime * (0.07 + aSeed.x * 0.06) + aSeed.y);
    vLife = life;
    vSeed = aSeed;
    // each puff turns slowly as it rises, some one way, some the other
    vSpin = aSeed.z * 6.283 + life * (aSeed.x - 0.5) * 3.0;
    vec3 p = position;
    float sway = sin(life * 5.0 + aSeed.z * 6.283 + uTime * 0.4);
    p.x += sway * (0.12 + life * 0.7) + (aSeed.x - 0.5) * life * 1.2;
    p.y += life * (2.6 + aSeed.z * 1.6);
    p.z += cos(life * 4.0 + aSeed.y * 6.283) * life * 0.6;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (140.0 + life * 1000.0) * uPixelRatio / -mv.z;
    #ifdef CAP
    gl_PointSize = min(gl_PointSize, uMaxSize);
    #endif
  }
`;

/* ---------- Smoke particles, phones ----------
   The same puffs, but their noise is worked out once, ahead of time, into a sheet of tiles (four
   puffs across, eight stages of each one's life down), instead of for every pixel of every puff
   on every frame. Each puff then reads its tile, turned and lit just as above. */
export const SMOKE_ATLAS = { cols: 4, rows: 8, tile: 192, span: 1.44 };

export const smokeBakeVert = /* glsl */ `
  varying vec2 vUv;
  void main(){
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const smokeBakeFrag = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  ${smokeLib}
  void main(){
    vec2 g = vUv * vec2(${SMOKE_ATLAS.cols}.0, ${SMOKE_ATLAS.rows}.0);
    vec2 cell = floor(g);
    // the tile covers a little more than the puff, so a turned puff never runs off its tile
    vec2 uv = (fract(g) - 0.5) * ${SMOKE_ATLAS.span};
    float life = cell.y / ${SMOKE_ATLAS.rows - 1}.0;
    vec2 o = vec2(fract(cell.x * 0.318 + 0.13), fract(cell.x * 0.618 + 0.71)) * 31.0;
    vec2 w = vec2(sfbm(uv * 2.6 + o, 3), sfbm(uv * 2.6 + o + 7.3, 3));
    float n = sfbm(uv * (4.2 - life * 1.6) + w * 1.6 + o + vec2(0.0, -life * 2.0), 5) + 0.5;
    gl_FragColor = vec4(clamp(n, 0.0, 1.0), 0.0, 0.0, 1.0);
  }
`;

export const smokeFragPhone = /* glsl */ `
  precision highp float;
  uniform sampler2D uAtlas;
  uniform float uAlpha;
  uniform float uBoost; // fewer puffs on phones, each a little denser
  varying float vLife;
  varying vec3 vSeed;
  varying float vSpin;
  float nAt(vec2 uv, float col, float row){
    float e = 0.5 / ${SMOKE_ATLAS.tile}.0;
    vec2 t = clamp(uv / ${SMOKE_ATLAS.span} + 0.5, vec2(e), vec2(1.0 - e));
    return texture2D(uAtlas, (vec2(col, row) + t) / vec2(${SMOKE_ATLAS.cols}.0, ${SMOKE_ATLAS.rows}.0)).r;
  }
  void main(){
    vec2 c = gl_PointCoord - 0.5;
    float cs = cos(vSpin), sn = sin(vSpin);
    vec2 uv = mat2(cs, -sn, sn, cs) * c;
    float col = floor(fract(vSeed.x * 3.7 + vSeed.y * 1.3) * ${SMOKE_ATLAS.cols}.0);
    float lf = clamp(vLife, 0.0, 1.0) * ${SMOKE_ATLAS.rows - 1}.0;
    float r0 = min(floor(lf), ${SMOKE_ATLAS.rows - 2}.0);
    float n = mix(nAt(uv, col, r0), nAt(uv, col, r0 + 1.0), lf - r0);
    float r = length(c) + (n - 0.5) * 0.42;
    float shape = smoothstep(0.5, 0.06, r);
    float dens = shape * smoothstep(0.32, 0.78, n);
    float lit = clamp(0.55 - c.y * 1.3 + (n - 0.5) * 1.2, 0.0, 1.0);
    vec3 cl = mix(vec3(0.46, 0.44, 0.52), vec3(0.99, 0.96, 0.92), lit);
    cl = mix(cl, vec3(0.78, 0.8, 0.9), (1.0 - dens) * 0.3);
    float fade = smoothstep(0.0, 0.18, vLife) * (1.0 - smoothstep(0.55, 1.0, vLife));
    float a = (1.0 - exp(-dens * 2.2)) * fade * 0.3 * uAlpha * uBoost;
    if (a < 0.002) discard;
    gl_FragColor = vec4(cl, a);
  }
`;

export const smokeFrag = /* glsl */ `
  precision highp float;
  uniform float uAlpha;
  varying float vLife;
  varying vec3 vSeed;
  varying float vSpin;
  ${smokeLib}
  void main(){
    // every puff is its own little cloud: a soft ball eaten into wisps by noise, turning,
    // unfurling as it rises (finer when young, looser as it spreads)
    vec2 c = gl_PointCoord - 0.5;
    float cs = cos(vSpin), sn = sin(vSpin);
    vec2 uv = mat2(cs, -sn, sn, cs) * c;
    vec2 o = vSeed.xy * 31.0;
    vec2 w = vec2(sfbm(uv * 2.6 + o, 3), sfbm(uv * 2.6 + o + 7.3, 3));
    float n = sfbm(uv * (4.2 - vLife * 1.6) + w * 1.6 + o + vec2(0.0, -vLife * 2.0), 5) + 0.5;
    float r = length(c) + (n - 0.5) * 0.42;
    float shape = smoothstep(0.5, 0.06, r);
    float dens = shape * smoothstep(0.32, 0.78, n);
    // light from above: the tops of the curls catch it, the undersides sit in their own shadow
    float lit = clamp(0.55 - c.y * 1.3 + (n - 0.5) * 1.2, 0.0, 1.0);
    vec3 col = mix(vec3(0.46, 0.44, 0.52), vec3(0.99, 0.96, 0.92), lit);
    // thin edges scatter a touch cooler
    col = mix(col, vec3(0.78, 0.8, 0.9), (1.0 - dens) * 0.3);
    float fade = smoothstep(0.0, 0.18, vLife) * (1.0 - smoothstep(0.55, 1.0, vLife));
    float a = (1.0 - exp(-dens * 2.2)) * fade * 0.3 * uAlpha;
    gl_FragColor = vec4(col, a);
  }
`;

/* ---------- Product photo planes inside the tunnel ---------- */
export const photoVert = /* glsl */ `
  uniform float uTime;
  uniform float uVel;
  varying vec2 vUv;
  varying float vDepth;
  void main(){
    vUv = uv;
    vec3 p = position;
    p.z += sin(p.x * 1.6 + uTime * 1.2) * 0.07 + sin(p.y * 2.0 + uTime) * 0.05;
    p.z -= uVel * 1.6 * (p.x * p.x + p.y * p.y) * 0.18;   // bends back with speed
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

export const photoFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uVel;
  uniform vec3 uFog;
  uniform vec3 uFrame;
  varying vec2 vUv;
  varying float vDepth;
  float box(vec2 p, vec2 b, float r){
    vec2 d = abs(p) - b + r;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
  }
  void main(){
    vec2 c = vUv - 0.5;
    float outer = box(c, vec2(0.5), 0.04);
    if (outer > 0.0) discard;
    float inner = box(c, vec2(0.47), 0.03);

    vec2 uv = (vUv - 0.5) / 0.94 + 0.5;
    float s = uVel * 0.035;
    vec3 col;
    col.r = texture2D(uMap, uv + vec2(s, 0.0)).r;
    col.g = texture2D(uMap, uv).g;
    col.b = texture2D(uMap, uv - vec2(s, 0.0)).b;
    col = mix(col, uFrame, smoothstep(-0.004, 0.004, inner));

    col = mix(col, uFog, smoothstep(14.0, 48.0, vDepth));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

/* ---------- Smoke veil: fills the screen as the camera dives into the smoke ---------- */
export const veilVert = /* glsl */ `
  varying vec2 vUv;
  void main(){
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const veilFrag = /* glsl */ `
  precision highp float;
  uniform float uAmount;  // 0 clear .. 1 solid smoke
  uniform float uOut;     // 0 while it thickens (diving in), 1 while it clears (onto the lounge)
  uniform float uTime;
  uniform float uAspect;
  uniform float uDetail;  // octaves for the fine layer (fewer on phones)
  varying vec2 vUv;
  ${smokeLib}
  // billowing smoke: noise warped by noise warped by noise, all of it drifting up and curling
  vec2 warp(vec2 p, float t){
    vec2 q = vec2(sfbm(p * 1.3 + vec2(0.0, -t * 0.10), 3), sfbm(p * 1.3 + vec2(5.2, 1.3 - t * 0.12), 3));
    vec2 r = vec2(sfbm(p * 1.9 + q * 2.6 + vec2(1.7 + t * 0.03, 9.2 - t * 0.16), 3),
                  sfbm(p * 1.9 + q * 2.6 + vec2(8.3 - t * 0.02, 2.8 - t * 0.14), 3));
    return p * 1.25 + r * 2.1;
  }
  void main(){
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
    float t = uTime;
    vec2 b = warp(p, t);
    vec2 drift = vec2(0.0, -t * 0.05);
    float n = sfbm(b + drift, 5) + 0.5;
    float fine = sfbm(b * 3.3 + vec2(0.0, -t * 0.4), int(uDetail));
    // a second look a little toward the light (above, to the right): where the smoke thins that
    // way, this side faces the light; where it thickens, this side is in the smoke's own shadow
    float nl = sfbm(b + vec2(0.04, 0.1) + drift, 5) + 0.5;
    float rad = length(p * vec2(0.85, 1.0));
    float k = uAmount;
    // how much smoke there is here: diving in, it rolls in from the edges and closes over the
    // middle; coming out, it parts from the middle first and the room shows through the hole
    float cov = k * 1.5 - 0.42;
    cov += (1.0 - uOut) * (rad - 0.5) * 0.7 * (1.0 - k);
    cov -= uOut * (0.55 - rad) * 0.9 * (1.0 - k);
    float dens = n + cov - 0.5;
    // fine wisps eat into the thin edges, never the thick middle
    dens += fine * 0.55 * (1.0 - smoothstep(0.1, 0.6, dens));
    dens = clamp(dens, 0.0, 1.5);
    float a = 1.0 - exp(-dens * dens * 10.0);
    a = max(a, smoothstep(0.86, 0.97, k)); // solid at the peak: nothing behind shows through
    float lit = clamp((n - nl) * 7.0 + 0.5 + fine * 0.6, 0.0, 1.0);
    vec3 shade = vec3(0.24, 0.22, 0.3);
    vec3 light = vec3(0.97, 0.94, 0.9);
    vec3 col = mix(shade, light, lit);
    // thick smoke goes a little grey inside, thin smoke scatters cool
    col *= 0.78 + 0.3 * smoothstep(0.0, 1.0, n);
    col = mix(col, vec3(0.66, 0.67, 0.78), (1.0 - smoothstep(0.0, 0.5, dens)) * 0.4);
    // and a warm cast low down, from the paper still smouldering beneath it
    col += vec3(0.5, 0.2, 0.08) * (1.0 - lit) * smoothstep(0.3, -0.6, p.y) * 0.18;
    gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
  }
`;

/* ---------- Steam off the chai ---------- */
export const steamVert = /* glsl */ `
  varying vec2 vUv;
  void main(){
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const steamFrag = /* glsl */ `
  precision highp float;
  uniform float uTime;
  varying vec2 vUv;
  ${smokeLib}
  // Smoke off a lit tip, the way it really goes: a thin, smooth ribbon rising straight from the
  // ember, which starts to waver, then folds over on itself and tears into curls that spread
  // and fade.
  float strand(vec2 uv, float t, float seed){
    float y = uv.y;
    float turb = smoothstep(0.04, 0.62, y);
    // the whole column sways (slowly, from the air in the room), more the higher it gets
    float sway = sfbm(vec2(y * 1.6 - t * 0.35, seed), 3) * (0.06 + turb * 0.5);
    // the ribbon waves, faster up the column as it breaks up
    float wave = sin(y * (18.0 + seed * 6.0) - t * 3.2 + seed * 4.0) * 0.012 * smoothstep(0.02, 0.2, y) * (1.0 - turb);
    // and then folds: noise pushes it sideways, harder the higher up
    float fold = sfbm(vec2(uv.x * 3.0 + seed, y * 4.5 - t * 0.9), 4) * turb * 0.42;
    float x = uv.x - 0.5 - sway - wave - fold;
    float width = 0.008 + turb * turb * 0.16;
    float ribbon = exp(-x * x / (width * width));
    // up high it tears into wisps
    float tear = sfbm(vec2(x * 9.0 / (0.25 + turb), y * 6.0 - t * 1.2 + seed), 4) + 0.5;
    return ribbon * mix(1.0, smoothstep(0.35, 0.75, tear) * 1.6, turb);
  }
  void main(){
    vec2 uv = vUv;
    float t = uTime;
    float d = strand(uv, t, 0.0) + 0.55 * strand(uv + vec2(0.012, 0.0), t * 0.93, 3.7);
    float fade = smoothstep(0.0, 0.03, uv.y) * (1.0 - smoothstep(0.5, 0.98, uv.y)) * smoothstep(0.5, 0.36, abs(uv.x - 0.5));
    float turb = smoothstep(0.04, 0.62, uv.y);
    // thin smoke scatters blue-ish; where it gathers it's whiter
    vec3 col = mix(vec3(0.74, 0.78, 0.92), vec3(0.96, 0.94, 0.9), clamp(d, 0.0, 1.0));
    float a = (1.0 - exp(-d * 1.6)) * fade * (0.8 - 0.4 * turb);
    gl_FragColor = vec4(col, a);
  }
`;

/* ---------- Haze: the smoke the lounge comes out of, and the haze that hangs in it ---------- */
export const hazeFrag = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uAmount;
  uniform float uSeed;
  varying vec2 vUv;
  ${smokeLib}
  // A bank of smoke hanging in the room: slow, layered, lit from above, with the edges broken
  // up so no puff ever shows the outline of the card it's drawn on.
  void main(){
    float t = uTime;
    vec2 p = vUv * vec2(2.2, 1.6) + uSeed;
    vec2 q = vec2(sfbm(p + vec2(t * 0.03, -t * 0.02), 3), sfbm(p * 1.3 + vec2(3.1, t * 0.025), 3));
    vec2 b = p * 1.4 + q * 2.2 - vec2(t * 0.02, -t * 0.012);
    float n = sfbm(b, 5) + 0.5;
    float nl = sfbm(b + vec2(0.0, 0.08), 5) + 0.5;
    float fine = sfbm(b * 3.2 + vec2(0.0, -t * 0.08), 3);
    vec2 c = vUv - 0.5;
    float r = length(c * vec2(1.0, 1.3)) + (n - 0.5) * 0.3;
    float edge = smoothstep(0.5, 0.1, r);
    float dens = (n - 0.32 + fine * 0.3 * (1.0 - n)) * edge;
    dens = max(dens, 0.0);
    float a = (1.0 - exp(-dens * 3.0)) * uAmount;
    float lit = clamp((n - nl) * 6.0 + 0.55, 0.0, 1.0);
    vec3 col = mix(vec3(0.42, 0.4, 0.5), vec3(0.9, 0.87, 0.9), lit);
    gl_FragColor = vec4(col, a);
  }
`;
