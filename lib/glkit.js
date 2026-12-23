// Shared by the page's WebGL canvases, to keep loading and drawing light.
//
// buildProgram: compiles a shader without freezing the page. A long smoke shader can take a
// Windows laptop seconds to compile, and asking for its result early makes the whole page wait;
// this asks the browser whether it has finished, and only then uses it.
//
// NOISE_GLSL: smooth value noise read from a small texture of random numbers (one look per call)
// instead of worked out from sines (four per call). It looks the same, compiles far quicker and
// draws several times faster. The shader needs `uniform sampler2D uNoise` bound to the texture.

export function buildProgram(gl, vert, frag, onReady) {
  const ext = gl.getExtension("KHR_parallel_shader_compile");
  const prog = gl.createProgram();
  [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]].forEach(([type, src]) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(prog, s);
  });
  gl.linkProgram(prog);
  let timer = 0;
  const check = () => {
    if (gl.isContextLost()) return;
    if (ext && !gl.getProgramParameter(prog, ext.COMPLETION_STATUS_KHR)) {
      timer = setTimeout(check, 30);
      return;
    }
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn("shader failed to link", gl.getProgramInfoLog(prog));
      return;
    }
    onReady(prog);
  };
  timer = setTimeout(check, 0);
  return () => clearTimeout(timer);
}

// Runs `cb` once the lounge has been built and warmed up behind the hero (so the big compiles
// don't pile up), or straight away once `el` is within a few screens of view.
// (`wait` ms after that, so the several things waiting on it don't all start together)
export function whenNearOrQuiet(el, cb, wait = 0) {
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    io.disconnect();
    clearTimeout(timer);
    window.removeEventListener("scene:warm", later);
    cb();
  };
  let timer = 0;
  const later = () => (timer = setTimeout(go, wait));
  const io = new IntersectionObserver(([e]) => e.isIntersecting && go(), { rootMargin: "300% 0px" });
  io.observe(el);
  if (window.__sceneWarm) later();
  else window.addEventListener("scene:warm", later);
  return () => {
    done = true;
    io.disconnect();
    clearTimeout(timer);
    window.removeEventListener("scene:warm", later);
  };
}

export const NOISE_SIZE = 256;
let pixels;
// each pixel holds the random numbers at its own corner and the next ones across, up, and both
export function noisePixels() {
  if (pixels) return pixels;
  const N = NOISE_SIZE;
  const v = new Uint8Array(N * N);
  let seed = 20261;
  for (let i = 0; i < v.length; i++) v[i] = (((seed = (seed * 16807) % 2147483647) / 2147483647) * 256) | 0;
  pixels = new Uint8Array(N * N * 4);
  const at = (x, y) => v[(y % N) * N + (x % N)];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4;
      pixels[o] = at(x, y);
      pixels[o + 1] = at(x + 1, y);
      pixels[o + 2] = at(x, y + 1);
      pixels[o + 3] = at(x + 1, y + 1);
    }
  return pixels;
}

export function bindNoise(gl, prog) {
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, NOISE_SIZE, NOISE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, noisePixels());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.uniform1i(gl.getUniformLocation(prog, "uNoise"), 0);
}

export const NOISE_GLSL = /* glsl */ `
  uniform sampler2D uNoise;
  float vnoise(vec2 p){
    vec2 i = floor(p), f = p - i;
    vec2 u = f * f * (3.0 - 2.0 * f);
    vec4 h = texture2D(uNoise, (i + 0.5) / 256.0);
    return mix(mix(h.r, h.g, u.x), mix(h.b, h.a, u.x), u.y);
  }
`;
