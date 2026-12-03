"use client";

// The hero's David, in liquid chrome.
// He is a real mesh: the bust from the poster, given volume by public/hero/david-normal.webp
// (rounded at his outline, swelling towards the middle, with the relief of his brows, nose,
// lips and curls). The fine carving comes from the poster itself, so nothing about him changes:
// looking straight on he lines up with the poster to the pixel, and the depth only shows as he
// turns. He is shaded as polished chrome reflecting a studio in the brand colours:
//   - a sharp chrome horizon, a big cream softbox up left, a coral strip on the right and a
//     lavender one on the left, all slowly turning, so the reflections slide over him
//   - the pointer is a light: the hotspot follows it across his face, and he turns to look
//   - every few seconds a glint sweeps across him; a thin-film shimmer plays at his edges
//   - his eyes stay red: glossy red enamel that smoulders
//   - he pours in as molten metal from the bottom, and melts away as the hero scrolls off
// Behind him: a soft shadow and a coral glow lift him off the smoke, and two rows of giant type
// slide past in opposite directions. He is pinned to the screen (lib/heroLayout.js) and sits
// behind the 3D logo.
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { scroll, ease } from "@/lib/store";
import { heroLayout } from "@/lib/heroLayout";

const DZ = 9; // distance in front of the camera: behind the logo
const DEPTH = 0.3477; // the volume map's full depth, as a fraction of the bust's height
const RELIEF = 0.55; // how much of it to use

const NOISE = /* glsl */ `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
`;

const vert = /* glsl */ `
  uniform sampler2D uNrm;
  uniform float uDepth;
  uniform float uDist;
  varying vec2 vUv;
  void main(){
    vUv = uv;
    vec3 p = position;
    p.z += texture2D(uNrm, uv).b * uDepth;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    // cancel the perspective swelling of the parts nearer the camera, so straight on he
    // matches the poster exactly; turning him still shows his depth
    mv.xy *= -mv.z / uDist;
    gl_Position = projectionMatrix * mv;
  }
`;

const frag = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uNrm;
  uniform vec2 uTexel;
  uniform float uTime;
  uniform float uIntro;
  uniform float uLeave;
  uniform float uFlat;
  uniform mat3 uRot;
  uniform vec2 uPtr;
  uniform float uSpin;
  varying vec2 vUv;
  ${NOISE}

  float lumAt(vec2 uv, float bias){ return dot(texture2D(uMap, uv, bias).rgb, vec3(0.299, 0.587, 0.114)); }
  float box(float dx, float dy, vec2 hs, float soft){
    dx = mod(dx + 3.14159, 6.28318) - 3.14159;
    return (1.0 - smoothstep(hs.x - soft, hs.x + soft, abs(dx))) * (1.0 - smoothstep(hs.y - soft, hs.y + soft, abs(dy)));
  }

  // the studio he reflects: brand purples, cream and coral
  vec3 env(vec3 r){
    float c = cos(uSpin), s = sin(uSpin);
    r.xz = mat2(c, -s, s, c) * r.xz;
    float el = r.y;
    float az = atan(r.x, r.z);
    float hz = el + 0.04 * sin(az * 2.0 + uTime * 0.35) + 0.05;
    vec3 sky = mix(vec3(0.97, 0.96, 1.0), vec3(0.5, 0.47, 0.7), smoothstep(0.0, 0.9, hz));
    vec3 ground = mix(vec3(0.07, 0.05, 0.12), vec3(0.36, 0.3, 0.46), smoothstep(-0.5, 0.0, hz));
    vec3 col = mix(ground, sky, smoothstep(-0.012, 0.012, hz));
    col += vec3(1.0, 0.97, 0.9) * exp(-pow(hz / 0.022, 2.0)) * 0.9;
    col += vec3(1.0, 0.97, 0.92) * 1.9 * box(az + 0.8, el - 0.42, vec2(0.45, 0.2), 0.1);
    col += vec3(1.0, 0.5, 0.38) * 0.85 * box(az - 1.3, el - 0.12, vec2(0.13, 0.75), 0.13);
    col += vec3(0.62, 0.56, 1.0) * 0.7 * box(az + 1.75, el - 0.05, vec2(0.14, 0.6), 0.12);
    return col;
  }

  void main(){
    vec4 c = texture2D(uMap, vUv);
    float a = c.a;
    float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));

    // --- pouring in / melting away ---
    float n1 = noise(vUv * vec2(7.0, 3.0) + vec2(0.0, uTime * 0.6));
    float front = uIntro * 1.3 - 0.15 + (n1 - 0.5) * 0.14;
    float poured = smoothstep(0.0, 0.012, front - vUv.y);
    float hot = (1.0 - smoothstep(0.0, 0.07, front - vUv.y)) * poured * (1.0 - step(0.999, uIntro));
    float n2 = noise(vUv * 9.0 + 3.0) * 0.7 + noise(vUv * 31.0) * 0.3;
    float melt = uLeave * 1.25 - 0.1;
    float kept = smoothstep(melt, melt + 0.02, n2);
    float burn = (1.0 - smoothstep(melt, melt + 0.07, n2)) * kept * step(0.001, uLeave);

    // --- the surface: the volume, plus the carving from the poster ---
    vec3 nb = texture2D(uNrm, vUv).rgb * 2.0 - 1.0;
    vec2 base = nb.xy * uFlat;
    vec2 e = uTexel * 1.6;
    vec2 g1 = vec2(lumAt(vUv + vec2(e.x, 0.0), 0.0) - lumAt(vUv - vec2(e.x, 0.0), 0.0),
                   lumAt(vUv + vec2(0.0, e.y), 0.0) - lumAt(vUv - vec2(0.0, e.y), 0.0));
    vec2 e2 = uTexel * 6.0;
    vec2 g2 = vec2(lumAt(vUv + vec2(e2.x, 0.0), 2.0) - lumAt(vUv - vec2(e2.x, 0.0), 2.0),
                   lumAt(vUv + vec2(0.0, e2.y), 2.0) - lumAt(vUv - vec2(0.0, e2.y), 2.0));
    vec2 slope = base - g1 * 0.45 - g2 * 0.5;
    // molten ripples while he pours in
    slope += (hot + burn) * vec2(sin(vUv.y * 90.0 + uTime * 9.0), cos(vUv.x * 80.0 - uTime * 7.0)) * 0.35;
    vec3 nl = normalize(vec3(slope, max(0.25, sqrt(max(0.0, 1.0 - dot(nb.xy, nb.xy))))));
    vec3 nv = normalize(uRot * nl);
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 R = reflect(-V, nv);

    // --- chrome ---
    vec3 col = env(R);
    // the pointer is a light
    vec3 Lp = normalize(vec3(uPtr.x * 0.9, uPtr.y * 0.7, 1.0));
    col += vec3(1.0, 0.98, 0.94) * 1.3 * pow(max(dot(R, Lp), 0.0), 40.0);
    float fres = pow(1.0 - max(dot(nv, V), 0.0), 3.0);
    col *= mix(0.82, 1.08, fres);
    // thin-film shimmer at the edges
    col += (0.5 + 0.5 * cos(6.28318 * (fres * 1.4 + uTime * 0.05 + vec3(0.0, 0.33, 0.67)))) * fres * 0.3;
    // the poster's own light and shade, so every crease and curl reads as it does there
    float occ = mix(0.3, 1.0, smoothstep(0.03, 0.6, lum));
    col *= occ;
    col = mix(col, col * (0.55 + 0.8 * lum), 0.35);
    // a glint sweeping across him every few seconds
    float ph = fract(uTime / 5.5);
    float pos = mix(-0.4, 1.6, smoothstep(0.0, 0.4, ph));
    float band = exp(-pow((vUv.x * 0.75 + vUv.y * 0.55 + nv.x * 0.12 - pos) / 0.035, 2.0));
    col += vec3(1.0, 0.98, 0.95) * band * 0.75 * (0.4 + 0.6 * occ);

    // --- his red eyes: glossy enamel that smoulders ---
    float red = smoothstep(0.07, 0.22, c.r - max(c.g, c.b));
    vec3 eye = vec3(0.92, 0.07, 0.1) * (0.4 + 0.95 * lum) * (0.85 + 0.2 * sin(uTime * 1.9));
    eye += env(R) * 0.16 + vec3(1.0, 0.3, 0.25) * 0.12;
    col = mix(col, eye, red);

    // gentle roll-off so the highlights stay creamy
    col = col / (1.0 + col * 0.22) * 1.12;

    // molten edges
    col = mix(col, vec3(1.0, 0.62, 0.3) * 1.5, hot * 0.85);
    col = mix(col, vec3(1.0, 0.45, 0.32) * 1.4, burn * 0.9);

    // the poster cuts the top of his head flat: there he drifts up as smoke
    float wisp = noise(vec2(vUv.x * 11.0, uTime * 0.5)) * 0.6 + noise(vec2(vUv.x * 29.0 - uTime * 0.3, uTime * 0.8)) * 0.4;
    float top = smoothstep(1.0, 0.84, vUv.y + (wisp - 0.5) * 0.13);
    col = mix(vec3(0.86, 0.83, 0.97), col, smoothstep(0.0, 0.85, top));
    a *= poured * kept * top;
    if (a < 0.02) discard;
    gl_FragColor = vec4(col, a);
  }
`;

// the soft shadow and the coral glow behind him
const backFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uShow;
  varying vec2 vUv;
  void main(){
    vec2 uv = (vUv - 0.5) * 1.14 + 0.5;
    vec2 su = uv - vec2(0.028, -0.022);
    float inside = step(0.0, su.x) * step(su.x, 1.0) * step(0.0, su.y) * step(su.y, 1.0);
    float sh = texture2D(uMap, clamp(su, 0.0, 1.0), 4.5).a * inside * smoothstep(1.0, 0.85, su.y);
    float glow = exp(-pow(length((uv - vec2(0.5, 0.62)) * vec2(1.0, 1.2)) / 0.42, 2.0));
    vec4 c = vec4(vec3(1.0, 0.45, 0.35), glow * 0.26);
    c = mix(c, vec4(0.04, 0.02, 0.1, 1.0), sh * 0.6);
    c.a = max(c.a, sh * 0.6);
    gl_FragColor = vec4(c.rgb, c.a * uShow);
  }
`;
const backVert = /* glsl */ `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

// a strip of outlined type, tiled sideways
function typeStrip(text, outline) {
  const font = getComputedStyle(document.body).getPropertyValue("--font-display").trim() || "sans-serif";
  const px = 220;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  ctx.font = `${px}px ${font}`;
  const w = Math.ceil(ctx.measureText(text).width);
  c.width = w;
  c.height = Math.round(px * 1.15);
  ctx.font = `${px}px ${font}`;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  if (outline) {
    ctx.strokeStyle = "rgba(246,240,220,0.38)";
    ctx.lineWidth = 3.5;
    ctx.strokeText(text, 0, c.height / 2);
  } else {
    ctx.fillStyle = "rgba(246,240,220,0.09)";
    ctx.fillText(text, 0, c.height / 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { t, aspect: c.width / c.height };
}

export function HeroDavid() {
  const { camera, size } = useThree();
  const [map, nrm] = useTexture(["/hero/david-chrome.webp", "/hero/david-normal.webp"]);
  map.colorSpace = THREE.NoColorSpace;
  map.anisotropy = 8;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  nrm.colorSpace = THREE.NoColorSpace;
  nrm.generateMipmaps = false;
  nrm.minFilter = THREE.LinearFilter;

  const mesh = useRef();
  const back = useRef();
  const rows = useRef([]);
  const strips = useRef([]);
  const look = useRef({ x: 0, y: 0 });
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const euler = useMemo(() => new THREE.Euler(), []);
  const m4 = useMemo(() => new THREE.Matrix4(), []);

  const uniforms = useMemo(
    () => ({
      uMap: { value: map },
      uNrm: { value: nrm },
      uTexel: { value: new THREE.Vector2(1 / map.image.width, 1 / map.image.height) },
      uTime: { value: 0 },
      uIntro: { value: 0 },
      uLeave: { value: 0 },
      uDepth: { value: DEPTH * RELIEF },
      uFlat: { value: RELIEF },
      uDist: { value: DZ },
      uRot: { value: new THREE.Matrix3() },
      uPtr: { value: new THREE.Vector2() },
      uSpin: { value: 0 },
    }),
    [map, nrm]
  );
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, transparent: true }),
    [uniforms]
  );
  const backUniforms = useMemo(() => ({ uMap: { value: map }, uShow: { value: 0 } }), [map]);
  const backMaterial = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: backVert, fragmentShader: backFrag, uniforms: backUniforms, transparent: true, depthWrite: false }),
    [backUniforms]
  );
  useEffect(() => () => (material.dispose(), backMaterial.dispose()), [material, backMaterial]);

  // the type is drawn once the brand font is ready
  useEffect(() => {
    let dead = false;
    document.fonts.ready.then(() => {
      if (dead) return;
      strips.current = [typeStrip("ROLLING PAPERS! ✦ ", true), typeStrip("WHOLE PERSONALITY ✦ ", false)];
      strips.current.forEach((s, i) => {
        const m = rows.current[i];
        if (m) {
          m.material.map = s.t;
          m.material.needsUpdate = true;
        }
      });
    });
    return () => {
      dead = true;
      strips.current.forEach((s) => s.t.dispose());
    };
  }, []);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const W = size.width;
    const H = size.height;
    const vh = 2 * DZ * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const k = vh / H; // world units per CSS px at this depth
    const L = heroLayout(W, H);
    const leave = scroll.heroLeave;
    const intro = Math.min(1, ease(Math.max(0, scroll.intro * 1.1 - 0.05)));

    // he turns to look at the pointer, with a slow idle sway
    const lk = look.current;
    const f = 1 - Math.exp(-dt * 3);
    lk.x += (scroll.mouse.x - lk.x) * f;
    lk.y += (scroll.mouse.y - lk.y) * f;
    const yaw = lk.x * 0.3 + Math.sin(t * 0.33) * 0.1 + (1 - intro) * 0.5;
    const pitch = -lk.y * 0.12 + Math.sin(t * 0.27) * 0.035;
    euler.set(pitch, yaw, 0, "YXZ");
    q.setFromEuler(euler);

    // pinned to his box, rising out with the page as the hero scrolls
    const cx = (L.left + L.bw / 2 - W / 2) * k;
    const cy = (H / 2 - (L.top + L.bh / 2)) * k + leave * vh + Math.sin(t * 0.8) * 0.006 * L.bh * k;
    tmp.set(cx, cy, -DZ).applyQuaternion(camera.quaternion).add(camera.position);
    const m = mesh.current;
    m.position.copy(tmp);
    m.quaternion.copy(camera.quaternion).multiply(q);
    m.scale.set(L.bw * k, L.bh * k, L.bh * k);
    m.visible = leave < 0.999;

    // the shadow and glow stay flat behind him
    tmp.set(cx, cy, -DZ - 0.6).applyQuaternion(camera.quaternion).add(camera.position);
    const b = back.current;
    b.position.copy(tmp);
    b.quaternion.copy(camera.quaternion);
    const kb = (DZ + 0.6) / DZ;
    b.scale.set(L.bw * k * kb * 1.14, L.bh * k * kb * 1.14, 1);
    b.visible = m.visible;
    backUniforms.uShow.value = Math.min(1, intro * 1.3) * (1 - leave);

    uniforms.uTime.value = t;
    uniforms.uIntro.value = intro;
    uniforms.uLeave.value = leave;
    uniforms.uRot.value.setFromMatrix4(m4.makeRotationFromQuaternion(q));
    uniforms.uPtr.value.set(lk.x, lk.y);
    uniforms.uSpin.value = t * 0.12 + lk.x * 0.6;

    // the type behind him
    rows.current.forEach((row, i) => {
      if (!row) return;
      const s = strips.current[i];
      const rowH = (L.tall ? 0.075 : 0.16) * H;
      const y = (L.tall ? [0.17, 0.3] : [0.3, 0.62])[i] * H;
      tmp.set(0, (H / 2 - y) * k + leave * vh * 1.2, -DZ - 2).applyQuaternion(camera.quaternion).add(camera.position);
      row.position.copy(tmp);
      row.quaternion.copy(camera.quaternion);
      const kk = (DZ + 2) / DZ; // it sits a little further back
      row.scale.set(W * k * kk * 1.1, rowH * k * kk, 1);
      row.visible = !!s && leave < 0.999;
      if (s) {
        s.t.repeat.x = (W * 1.1) / (rowH * s.aspect);
        s.t.offset.x = (i ? -1 : 1) * (t * 0.025 + leave * 0.6);
      }
      row.material.opacity = Math.min(1, scroll.intro * 1.4) * (1 - leave);
    });
  });

  return (
    <>
      {[0, 1].map((i) => (
        <mesh key={i} ref={(r) => (rows.current[i] = r)} renderOrder={1}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial transparent depthWrite={false} toneMapped={false} opacity={0} />
        </mesh>
      ))}
      <mesh ref={back} material={backMaterial} renderOrder={2}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={mesh} material={material} renderOrder={3}>
        <planeGeometry args={[1, 1, 200, 236]} />
      </mesh>
    </>
  );
}
