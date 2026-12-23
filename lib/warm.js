import * as THREE from "three";
import { PHONE } from "./device";

// Gets a three.js scene's shaders ready without freezing the page: starts them all compiling, then
// waits for the graphics driver to finish them in the background, and only then calls `done`.
// (Drawing something whose shader is still compiling makes the whole page wait for it.)
// `jobs`: { object, camera, scene, target }. Shaders differ between drawing to the screen and
// drawing into a render target, so `target` says which one this object is going to use.
// `env`: a reflection map to compile with that isn't in the scene yet. It's only there during the
// call, so whatever is on screen keeps its present shaders until the new ones are ready.
// `side`: for one mesh, the face it will be drawn from, when an effect draws the other one.
export function warmPrograms(gl, jobs, done) {
  const mats = new Set();
  jobs.forEach(({ object, camera, scene, target = null, env, side }) => {
    const mat = side !== undefined && object.material;
    const sideWas = mat && mat.side;
    if (mat) mat.side = side;
    const lit = scene ?? object;
    const envWas = lit.environment;
    if (env) lit.environment = env;
    const hidden = [];
    // hidden things are skipped, so everything is shown just for the call
    object.traverse((o) => {
      if (!o.visible) {
        hidden.push(o);
        o.visible = true;
      }
    });
    const prev = gl.getRenderTarget();
    try {
      gl.setRenderTarget(target);
      gl.compile(object, camera, scene ?? null).forEach((m) => mats.add(m));
    } catch (e) {
      console.warn(e);
    } finally {
      gl.setRenderTarget(prev);
      if (env) lit.environment = envWas;
      if (mat) mat.side = sideWas;
      hidden.forEach((o) => (o.visible = false));
    }
  });
  let timer = 0;
  const t0 = performance.now();
  const check = () => {
    let busy = false;
    mats.forEach((m) => {
      const p = gl.properties.get(m).currentProgram; // (none: the material was thrown away since)
      if (!p || p.isReady()) mats.delete(m);
      else busy = true;
    });
    if (busy && performance.now() - t0 < 20000) timer = setTimeout(check, 30);
    else done();
  };
  timer = setTimeout(check, 0);
  return () => clearTimeout(timer);
}

// The same, a few shaders at a time, for things made while the visitor is already looking at
// the page: even in the background, dozens at once keep the graphics chip from drawing.
// `hurry`: once it returns true (they're nearly there) the rest are all started together.
const AT_ONCE = PHONE ? 2 : 4;
export function warmGently(gl, jobs, done, hurry = () => false) {
  const todo = [];
  jobs.forEach((job) => {
    const seen = new Set();
    job.object.traverse((o) => {
      if (!o.material) return;
      const key = [].concat(o.material).map((m) => m.uuid).join() + !!o.isInstancedMesh + !!o.isSkinnedMesh + !!o.receiveShadow;
      if (seen.has(key)) return;
      seen.add(key);
      todo.push({ ...job, object: o, scene: job.scene ?? job.object });
    });
  });
  let stop = () => {};
  let timer = 0;
  const next = () => {
    if (!todo.length) return done();
    stop = warmPrograms(gl, todo.splice(0, hurry() ? todo.length : AT_ONCE), () => (timer = setTimeout(next, 16)));
  };
  next();
  return () => {
    stop();
    clearTimeout(timer);
  };
}

// What the hero needs ready before the gate can open, beyond the scene itself: the things drawn
// into textures. Each part adds its own; ReadySignal (components/scene/Scene.jsx) warms them all.
export const heroJobs = new Map();

// Wraps materials that aren't in any scene (the ones effects draw with) so they can be warmed too.
export function materialJob(materials, camera, target) {
  const object = new THREE.Scene();
  const geometry = new THREE.PlaneGeometry(1, 1);
  materials.forEach((m) => object.add(new THREE.Mesh(geometry, m)));
  return { object, camera, target };
}

// The lounge is drawn on its own layer, and the camera only looks at that layer once it has dropped
// in. Up in the hero none of it (meshes, lights, shadow maps) costs anything.
export const ROOM_LAYER = 1;
