"use client";

// Toasted TV: the two reels, in place of the drop, before the footer. Laid out like a quiet index:
//   - behind it, the hero's smoke (deep violet, poster purple, plum), drawn on its own little canvas
//   - one hairline row across the screen: the reel's name, a tag and where it was shot. The letters
//     come in one after another and the line draws itself across
//   - each reel is a tall 9:16 column, the first to the right, the second left of centre. The
//     section holds while you scroll, and one edge sweeps up between them: the first is cut away
//     from below as the second comes up under it (the scroll itself is in components/Site.jsx)
//   - on each reel: a hairline along the bottom that fills as it plays (drag it to scrub), and round
//     buttons in the corner: play or pause, sound, and + for the rest (back and forward 5s, the time,
//     speed, picture in picture, full screen). Tap the picture to play or pause. Keys when it's
//     focused: space or k, m, f, the arrows, j and l
// The reel on screen plays itself, muted, and stops when it's gone, unless you paused it yourself.
// Only one has sound at a time; the sound follows you to the next reel. Nothing plays by itself if
// you've asked for less motion.
import { useCallback, useEffect, useRef, useState } from "react";
import { fbmGlsl } from "./scene/shaders";
import { NOISE_GLSL, bindNoise, buildProgram, whenNearOrQuiet } from "@/lib/glkit";
import { PHONE } from "@/lib/device";

export const REELS = [
  {
    id: "reel-1",
    ch: "01",
    title: "Made in Mumbai",
    tag: "Behind the scenes",
    place: "Mumbai",
    sub: "From the screen to the street",
    src: "/reels/reel-1",
  },
  {
    id: "reel-2",
    ch: "02",
    title: "Coming soon",
    tag: "Teaser",
    place: "Mumbai",
    sub: "Something's rolling",
    src: "/reels/reel-2",
  },
];

const RATES = [1, 1.5, 2, 0.5];
const fmt = (s) => {
  if (!Number.isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
};

/* ------------------------------------------------------------------ */
/* Icons                                                               */
/* ------------------------------------------------------------------ */
const line = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" };
const I = {
  play: <path d="M8 5.5v13l11-6.5z" />,
  pause: (
    <>
      <rect x="6.5" y="5" width="4" height="14" rx="1" />
      <rect x="13.5" y="5" width="4" height="14" rx="1" />
    </>
  ),
  sound: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" {...line} strokeWidth="1.8" />
    </>
  ),
  mute: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M15.5 9.5l5 5m0-5l-5 5" {...line} strokeWidth="1.8" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" {...line} />,
  full: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" {...line} />,
  exit: <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" {...line} />,
  pip: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" {...line} strokeWidth="1.8" />
      <rect x="12" y="11.5" width="7" height="5" rx="1" />
    </>
  ),
  back: <path d="M11 7l-5 5 5 5M18 7l-5 5 5 5" {...line} />,
  fwd: <path d="M6 7l5 5-5 5M13 7l5 5-5 5" {...line} />,
};
const Icon = ({ k }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
    {I[k]}
  </svg>
);

// a line of text whose letters come in one after another
const Letters = ({ text }) => (
  <>
    {[...text].map((ch, i) => (
      <i key={i} style={{ "--i": i }}>
        {ch === " " ? " " : ch}
      </i>
    ))}
  </>
);

/* ------------------------------------------------------------------ */
/* The hero's smoke, on its own small canvas                           */
/* ------------------------------------------------------------------ */
const SMOKE_VERT = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }
`;
const SMOKE_FRAG = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  varying vec2 vUv;
  uniform float uTime;
  uniform float uAspect;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  ${NOISE_GLSL}
  ${fbmGlsl}
  mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  void main(){
    vec3 deep = vec3(0.090, 0.067, 0.184);
    vec3 mid = vec3(0.227, 0.184, 0.471);
    vec3 hot = vec3(0.478, 0.227, 0.549);
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
    float t = uTime * 0.06;
    float r = length(p);
    // the hero's domain-warped smoke
    vec2 q = vec2(fbm(p * 1.4 + vec2(0.0, t)), fbm(p * 1.4 + vec2(5.2, -t * 1.3)));
    vec2 w = vec2(fbm(p * 1.8 + 3.5 * q + vec2(1.7, 9.2) + t * 0.6), fbm(p * 1.8 + 3.5 * q + vec2(8.3, 2.8) - t * 0.5));
    float f = fbm(p * 1.3 + 2.6 * w);
    vec3 col = mix(deep, mid, smoothstep(0.15, 0.85, f));
    col = mix(col, hot, smoothstep(0.62, 1.05, f + length(q) * 0.28) * 0.75);
    // its slow vortex round a soft glow (no rays: they met at one point and showed as a pinch)
    vec2 hp = p - vec2(-0.1 * uAspect, 0.05);
    float hr = length(hp);
    vec2 sp = rot(1.1 / (hr + 0.35) + uTime * 0.09) * hp;
    float arms = fbm(sp * 2.6 + q * 1.5);
    col += mix(mid * 1.3, hot, arms * 0.5) * smoothstep(0.42, 0.9, arms) * smoothstep(1.0, 0.08, hr) * 0.16;
    col += vec3(0.29, 0.21, 0.5) * exp(-hr * hr * 4.2) * (0.85 + 0.15 * sin(uTime * 0.8));
    // the poster's halftone dots, a vignette and grain
    vec2 g = vUv * vec2(uAspect, 1.0) * 90.0;
    col += smoothstep(0.32, 0.28, length(fract(g) - 0.5)) * 0.035 * smoothstep(0.3, 0.9, f);
    col *= 1.0 - 0.55 * smoothstep(0.35, 1.05, r);
    col += (hash(vUv * 900.0 + uTime) - 0.5) * 0.035;
    gl_FragColor = vec4(col, 1.0);
  }
`;

function Smoke({ reduce }) {
  const ref = useRef(null);
  useEffect(() => {
    // (made once the rest of the page is up, never while the gate is loading)
    const c = ref.current;
    let end = () => {};
    const cancel = whenNearOrQuiet(c, () => {
      const gl = c.getContext("webgl", { antialias: false, alpha: false, depth: false, powerPreference: "low-power" });
      if (!gl) return;
      const stop = buildProgram(gl, SMOKE_VERT, SMOKE_FRAG, (prog) => {
        end = smokeLoop(c, gl, prog, reduce);
      });
      end = stop;
    }, 5000);
    return () => {
      cancel();
      end();
    };
  }, [reduce]);
  return <canvas className="rv-smoke" ref={ref} aria-hidden="true" />;
}

function smokeLoop(c, gl, prog, reduce) {
  gl.useProgram(prog);
  bindNoise(gl, prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const uTime = gl.getUniformLocation(prog, "uTime");
  const uAspect = gl.getUniformLocation(prog, "uAspect");

  // drawn at half size and stretched: it's soft smoke, so nobody can tell, and it stays light
  const fit = () => {
    const r = c.getBoundingClientRect();
    const k = PHONE ? 0.4 : 0.5;
    c.width = Math.max(1, Math.round(r.width * k));
    c.height = Math.max(1, Math.round(r.height * k));
    gl.viewport(0, 0, c.width, c.height);
    gl.uniform1f(uAspect, r.width / Math.max(1, r.height));
  };
  const draw = (now) => {
    gl.uniform1f(uTime, now / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  let raf = 0;
  let last = 0;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    if (now - last < 33) return;
    last = now;
    draw(now);
  };
  const io = new IntersectionObserver(([e]) => {
    cancelAnimationFrame(raf);
    if (!e.isIntersecting) return;
    if (reduce) draw(20000);
    else raf = requestAnimationFrame(frame);
  });
  io.observe(c);
  const ro = new ResizeObserver(() => {
    fit();
    draw(performance.now());
  });
  ro.observe(c);
  return () => {
    cancelAnimationFrame(raf);
    io.disconnect();
    ro.disconnect();
  };
}

/* ------------------------------------------------------------------ */
/* A reel                                                              */
/* ------------------------------------------------------------------ */
function Reel({ reel, index, on, show, live, wake, reduce, register }) {
  const media = useRef(null);
  const video = useRef(null);
  const track = useRef(null);
  const userPaused = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [vol, setVol] = useState(0.8);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [buf, setBuf] = useState(0);
  const [rate, setRate] = useState(1);
  const [full, setFull] = useState(false);
  const [hover, setHover] = useState(null); // { x: 0..1, t } over the scrub line
  const [pip, setPip] = useState(false);
  const [tray, setTray] = useState(false);

  const v = () => video.current;

  const play = useCallback(async (byUser) => {
    const el = v();
    if (!el) return;
    if (byUser) userPaused.current = false;
    try {
      await el.play();
    } catch {
      // the browser wants a tap first: play it muted
      el.muted = true;
      setMuted(true);
      try {
        await el.play();
      } catch {}
    }
  }, []);
  const pause = useCallback((byUser) => {
    if (byUser) userPaused.current = true;
    v()?.pause();
  }, []);
  const toggle = () => {
    if (v().paused) play(true);
    else pause(true);
  };
  const setSound = useCallback((loud) => {
    const el = v();
    el.muted = !loud;
    if (loud && el.volume === 0) el.volume = 0.8;
    setMuted(!loud);
    // only one reel talks at a time
    if (loud) window.dispatchEvent(new CustomEvent("reel:sound", { detail: reel.id }));
  }, [reel.id]);
  const seek = (s) => {
    const el = v();
    if (!el.duration) return;
    el.currentTime = Math.min(el.duration - 0.05, Math.max(0, s));
    setT(el.currentTime);
  };
  const fullscreen = () => {
    const el = media.current;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    else v().webkitEnterFullscreen?.(); // iPhone: its own player
  };
  const togglePip = async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v().requestPictureInPicture();
    } catch {}
  };

  // to the section: its video and its sound
  useEffect(() => {
    register(reel.id, { video: video.current, setSound });
    return () => register(reel.id, null);
  }, [reel.id, register, setSound]);

  // the video's own events
  useEffect(() => {
    const el = v();
    const evs = [
      ["play", () => setPlaying(true)],
      ["pause", () => setPlaying(false)],
      ["timeupdate", () => setT(el.currentTime)],
      ["loadedmetadata", () => setDur(el.duration)],
      ["durationchange", () => setDur(el.duration)],
      [
        "progress",
        () => {
          try {
            const b = el.buffered;
            setBuf(b.length ? b.end(b.length - 1) : 0);
          } catch {}
        },
      ],
      [
        "volumechange",
        () => {
          setMuted(el.muted);
          setVol(el.volume);
        },
      ],
      ["ratechange", () => setRate(el.playbackRate)],
      ["enterpictureinpicture", () => setPip(true)],
      ["leavepictureinpicture", () => setPip(false)],
    ];
    evs.forEach(([n, f]) => el.addEventListener(n, f));
    if (el.readyState > 0) setDur(el.duration);
    const other = (e) => {
      if (e.detail !== reel.id && !el.muted) {
        el.muted = true;
        setMuted(true);
      }
    };
    window.addEventListener("reel:sound", other);
    const fs = () => setFull(document.fullscreenElement === media.current);
    document.addEventListener("fullscreenchange", fs);
    return () => {
      evs.forEach(([n, f]) => el.removeEventListener(n, f));
      window.removeEventListener("reel:sound", other);
      document.removeEventListener("fullscreenchange", fs);
    };
  }, [reel.id]);

  // plays while it's on screen (unless you paused it), stops when it's cut away or scrolled off
  useEffect(() => {
    const el = v();
    if (!live) userPaused.current = false; // scrolled away: next time it plays by itself again
    if (show && live) {
      if (!reduce && !userPaused.current && el.paused) play(false);
    } else if (!el.paused && !document.pictureInPictureElement && !document.fullscreenElement) el.pause();
  }, [show, live, wake, reduce, play]);

  // keys, when it has focus (buttons and the volume keep their own)
  const onKey = (e) => {
    const el = v();
    const k = e.key.toLowerCase();
    const tag = e.target.tagName;
    if ((tag === "BUTTON" && (k === " " || k === "enter")) || (tag === "INPUT" && (k === " " || k.startsWith("arrow")))) return;
    if (k === " " || k === "k") toggle();
    else if (k === "m") setSound(el.muted);
    else if (k === "f") fullscreen();
    else if (k === "arrowright") seek(el.currentTime + 2);
    else if (k === "arrowleft") seek(el.currentTime - 2);
    else if (k === "l") seek(el.currentTime + 5);
    else if (k === "j") seek(el.currentTime - 5);
    else if (k === "arrowup") {
      el.volume = Math.min(1, el.volume + 0.1);
      setSound(true);
    } else if (k === "arrowdown") el.volume = Math.max(0, el.volume - 0.1);
    else return;
    e.preventDefault();
  };

  // the scrub line: press and drag anywhere along it
  const scrubAt = (e) => {
    const r = track.current.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  };
  const scrubDown = (e) => {
    e.stopPropagation();
    track.current.setPointerCapture(e.pointerId);
    seek(scrubAt(e) * (dur || 0));
  };
  const scrubMove = (e) => {
    const x = scrubAt(e);
    setHover({ x, t: x * (dur || 0) });
    if (track.current.hasPointerCapture?.(e.pointerId)) seek(x * (dur || 0));
  };

  const p = dur ? t / dur : 0;
  // (found out after the page has come alive: the page is built ahead of time without this button,
  // and if the first render disagreed with it React would throw the whole page away and rebuild it)
  const [pipOk, setPipOk] = useState(false);
  useEffect(() => setPipOk(!!document.pictureInPictureEnabled), []);
  return (
    <article className={`rv-item rv-${index + 1}${on ? " on" : ""}${playing ? " playing" : ""}`} data-reel={reel.id} aria-hidden={!on}>
      {/* its row: name, tag, place */}
      <div className="rv-row">
        <h3 className="rv-name">
          <Letters text={reel.title} />
        </h3>
        <span className="rv-tag">
          <Letters text={reel.tag} />
        </span>
        <span className="rv-place">
          <Letters text={reel.place} />
        </span>
      </div>
      <i className="rv-line" aria-hidden="true" />

      <div className={`rv-media${tray ? " tray" : ""}${full ? " full" : ""}`} ref={media} tabIndex={on ? 0 : -1} role="group" aria-label={`Reel ${reel.ch}: ${reel.title}. Video player`} onKeyDown={onKey} inert={!on}>
        <video
          ref={video}
          playsInline
          muted
          loop
          preload="metadata"
          poster={`${reel.src}.jpg`}
          onClick={toggle}
          onDoubleClick={fullscreen}
          aria-label={`${reel.title}: ${reel.sub}`}
        >
          <source src={`${reel.src}.mp4`} type="video/mp4" media="(min-width: 761px)" />
          <source src={`${reel.src}-720.mp4`} type="video/mp4" />
        </video>

        {/* along the bottom: a hairline that fills as it plays */}
        <div
          className="rv-track"
          ref={track}
          role="slider"
          tabIndex={0}
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={Math.round(dur)}
          aria-valuenow={Math.round(t)}
          aria-valuetext={`${fmt(t)} of ${fmt(dur)}`}
          onPointerDown={scrubDown}
          onPointerMove={scrubMove}
          onPointerLeave={() => setHover(null)}
          style={{ "--p": p, "--b": dur ? buf / dur : 0 }}
        >
          <span className="rv-buf" />
          <span className="rv-fill" />
          {hover && (
            <span className="rv-peek" style={{ left: `${hover.x * 100}%` }}>
              {fmt(hover.t)}
            </span>
          )}
        </div>

        {/* in the corner: round buttons, and + for the rest */}
        <div className="rv-ctrls">
          <button type="button" className="rv-btn" onClick={toggle} aria-label={playing ? "Pause" : "Play"} data-cursor>
            <Icon k={playing ? "pause" : "play"} />
          </button>
          <button type="button" className="rv-btn" onClick={() => setSound(muted)} aria-label={muted ? "Sound on" : "Mute"} data-cursor>
            <Icon k={muted || vol === 0 ? "mute" : "sound"} />
          </button>
          <button type="button" className="rv-btn rv-plus" onClick={() => setTray((o) => !o)} aria-expanded={tray} aria-label={tray ? "Fewer controls" : "More controls"} data-cursor>
            <Icon k="plus" />
          </button>
          <div className="rv-tray" inert={!tray}>
            <button type="button" onClick={() => seek(t - 5)} aria-label="Back 5 seconds" data-cursor>
              <Icon k="back" />
            </button>
            <span className="rv-time">
              {fmt(t)} <i>/</i> {fmt(dur)}
            </span>
            <button type="button" onClick={() => seek(t + 5)} aria-label="Forward 5 seconds" data-cursor>
              <Icon k="fwd" />
            </button>
            <input
              className="rv-vol"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={muted ? 0 : vol}
              aria-label="Volume"
              onChange={(e) => {
                const n = Number(e.target.value);
                v().volume = n;
                setSound(n > 0);
              }}
              style={{ "--vol": muted ? 0 : vol }}
            />
            <button
              type="button"
              className="rv-rate"
              onClick={() => {
                v().playbackRate = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
              }}
              aria-label={`Speed ${rate}x`}
              data-cursor
            >
              {rate}×
            </button>
            {pipOk && (
              <button type="button" className={pip ? "lit" : ""} onClick={togglePip} aria-label="Picture in picture" data-cursor>
                <Icon k="pip" />
              </button>
            )}
            <button type="button" onClick={fullscreen} aria-label={full ? "Exit full screen" : "Full screen"} data-cursor>
              <Icon k={full ? "exit" : "full"} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* The section                                                         */
/* ------------------------------------------------------------------ */
export default function ReelsTV() {
  const root = useRef(null);
  const reels = useRef(new Map());
  // where the section's hold is (0..1, from components/Site.jsx), boiled down to which reel is on
  // and which are on screen. The edge between them crosses the middle at 0.5; each plays while
  // any of it is showing
  const [at, setAt] = useState("0ny");
  const [live, setLive] = useState(false);
  const [wake, setWake] = useState(0);
  const [reduce, setReduce] = useState(false);

  const register = useCallback((id, api) => {
    if (api) reels.current.set(id, api);
    else reels.current.delete(id);
  }, []);

  useEffect(() => {
    setReduce(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const onP = (e) => {
      const p = e.detail;
      setAt(`${p < 0.5 ? 0 : 1}${p < 0.64 ? "y" : "n"}${p > 0.36 ? "y" : "n"}`);
    };
    const onWake = () => setWake((n) => n + 1);
    window.addEventListener("reels:progress", onP);
    window.addEventListener("reels:wake", onWake);
    const io = new IntersectionObserver(([e]) => setLive(e.intersectionRatio >= 0.5), { threshold: [0, 0.5, 1] });
    io.observe(root.current);
    return () => {
      window.removeEventListener("reels:progress", onP);
      window.removeEventListener("reels:wake", onWake);
      io.disconnect();
    };
  }, []);

  const cur = Number(at[0]);
  const show = [at[1] === "y", at[2] === "y"];

  // the sound follows you to the next reel
  const prev = useRef(cur);
  useEffect(() => {
    if (prev.current === cur) return;
    const was = reels.current.get(REELS[prev.current].id);
    prev.current = cur;
    if (was && !was.video.muted) reels.current.get(REELS[cur].id)?.setSound(true);
  }, [cur]);

  const go = (i) => window.dispatchEvent(new CustomEvent("reels:go", { detail: i }));

  return (
    <div className="rv" ref={root} data-on={cur}>
      <Smoke reduce={reduce} />
      <h2 className="sr-only">Toasted TV</h2>

      {REELS.map((r, i) => (
        <Reel key={r.id} reel={r} index={i} on={cur === i} show={show[i]} live={live} wake={wake} reduce={reduce} register={register} />
      ))}

      {/* bottom left: the channel, and which reel of two */}
      <div className="rv-meta">
        <p>
          <i /> Toasted TV
        </p>
        <nav aria-label="Reels">
          {REELS.map((r, i) => (
            <button key={r.id} type="button" className={cur === i ? "on" : ""} onClick={() => go(i)} aria-current={cur === i} data-cursor>
              {r.ch}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
