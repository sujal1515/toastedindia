"use client";

// Toasted TV: the two reels, in place of the drop, before the footer. Kept quiet and clean:
//   - to the left, the name, a line about it, the two channels (each with a hairline that fills
//     as that reel plays) and one Sound switch with a little level meter
//   - to the right, the two reels side by side, plain 9:16 screens. The one you're on stands
//     forward, the other sits back, smaller and dimmed; each leans a touch after the pointer, and
//     the one playing throws its colours, blown up and blurred, onto the dark behind it
//   - each reel's controls: tap the picture (or the button in the middle) to play or pause; along
//     the bottom a hairline scrub bar (drag it, or the arrow keys), the time, back and forward 5s,
//     sound and volume, speed, picture in picture and full screen. Keys when it's focused: space
//     or k, m, f, the arrows, j and l
//   - on a phone the reels slide side to side, one at a time, and the channels sit under them
// Reels play themselves, muted, when they're well on screen and stop when they leave, unless
// you've paused one yourself. Only one has sound at a time. Nothing plays by itself if you've
// asked for less motion.
import { useCallback, useEffect, useRef, useState } from "react";

export const REELS = [
  {
    id: "reel-1",
    ch: "01",
    title: "Made in Mumbai",
    sub: "From the screen to the street",
    src: "/reels/reel-1",
  },
  {
    id: "reel-2",
    ch: "02",
    title: "Coming soon",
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
      <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  mute: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M15.5 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  full: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  exit: <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  pip: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <rect x="12" y="11.5" width="7" height="5" rx="1" />
    </>
  ),
  back: <path d="M11 7l-5 5 5 5M18 7l-5 5 5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  fwd: <path d="M6 7l5 5-5 5M13 7l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
};
const Icon = ({ k }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
    {I[k]}
  </svg>
);

/* ------------------------------------------------------------------ */
/* A reel                                                              */
/* ------------------------------------------------------------------ */
function Reel({ reel, index, on, onFocus, register, reduce, onInfo }) {
  const screen = useRef(null);
  const video = useRef(null);
  const glow = useRef(null);
  const tilt = useRef(null);
  const track = useRef(null);
  const userPaused = useRef(false);
  const hideT = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [vol, setVol] = useState(0.8);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [buf, setBuf] = useState(0);
  const [rate, setRate] = useState(1);
  const [ui, setUi] = useState(true);
  const [full, setFull] = useState(false);
  const [hover, setHover] = useState(null); // { x: 0..1, t } over the scrub bar
  const [pip, setPip] = useState(false);

  const v = () => video.current;
  const poke = useCallback(() => {
    setUi(true);
    clearTimeout(hideT.current);
    hideT.current = setTimeout(() => setUi(false), 2600);
  }, []);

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
    poke();
  };
  const setSound = useCallback((on) => {
    const el = v();
    el.muted = !on;
    if (on && el.volume === 0) el.volume = 0.8;
    setMuted(!on);
    // only one reel talks at a time
    if (on) window.dispatchEvent(new CustomEvent("reel:sound", { detail: reel.id }));
  }, [reel.id]);
  const seek = (s) => {
    const el = v();
    if (!el.duration) return;
    el.currentTime = Math.min(el.duration - 0.05, Math.max(0, s));
    setT(el.currentTime);
  };
  const fullscreen = () => {
    const el = screen.current;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    else v().webkitEnterFullscreen?.(); // iPhone: the video itself
  };
  const togglePip = async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v().requestPictureInPicture();
    } catch {}
  };

  // to the rest of the section: its video, and how it plays
  useEffect(() => {
    register(reel.id, { video: video.current, play, pause, setSound, wrap: tilt.current });
    return () => register(reel.id, null);
  }, [reel.id, register, play, pause, setSound]);

  // the video's own events
  useEffect(() => {
    const el = v();
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => {
      setT(el.currentTime);
      if (el.duration) onInfo?.(reel.id, el.currentTime / el.duration, el.duration);
    };
    const onMeta = () => {
      setDur(el.duration);
      if (el.duration) onInfo?.(reel.id, el.currentTime / el.duration, el.duration);
    };
    const onProg = () => {
      try {
        const b = el.buffered;
        setBuf(b.length ? b.end(b.length - 1) : 0);
      } catch {}
    };
    const onVol = () => {
      setMuted(el.muted);
      setVol(el.volume);
    };
    const onRate = () => setRate(el.playbackRate);
    const onPipIn = () => setPip(true);
    const onPipOut = () => setPip(false);
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("loadedmetadata", onMeta);
    el.addEventListener("durationchange", onMeta);
    el.addEventListener("progress", onProg);
    el.addEventListener("volumechange", onVol);
    el.addEventListener("ratechange", onRate);
    el.addEventListener("enterpictureinpicture", onPipIn);
    el.addEventListener("leavepictureinpicture", onPipOut);
    if (el.readyState > 0) onMeta();
    const other = (e) => {
      if (e.detail !== reel.id && !el.muted) {
        el.muted = true;
        setMuted(true);
      }
    };
    window.addEventListener("reel:sound", other);
    const fs = () => setFull(document.fullscreenElement === screen.current);
    document.addEventListener("fullscreenchange", fs);
    return () => {
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("loadedmetadata", onMeta);
      el.removeEventListener("durationchange", onMeta);
      el.removeEventListener("progress", onProg);
      el.removeEventListener("volumechange", onVol);
      el.removeEventListener("ratechange", onRate);
      el.removeEventListener("enterpictureinpicture", onPipIn);
      el.removeEventListener("leavepictureinpicture", onPipOut);
      window.removeEventListener("reel:sound", other);
      document.removeEventListener("fullscreenchange", fs);
    };
  }, [reel.id, onInfo]);

  // plays itself (muted) when it's well on screen, stops when it goes, unless paused by hand
  useEffect(() => {
    const el = v();
    let seen = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        seen = e.intersectionRatio;
        if (e.intersectionRatio >= 0.55) {
          if (!userPaused.current && !reduce && el.paused) play(false);
        } else if (e.intersectionRatio < 0.2 && !el.paused && !document.pictureInPictureElement) pause(false);
      },
      { threshold: [0, 0.2, 0.55, 0.8] },
    );
    io.observe(screen.current);
    // back out of the smoke at the end of the section: on again if it's still in view
    const wake = () => seen >= 0.55 && !userPaused.current && !reduce && el.paused && play(false);
    window.addEventListener("reels:wake", wake);
    return () => {
      io.disconnect();
      window.removeEventListener("reels:wake", wake);
    };
  }, [play, pause, reduce]);

  // while it plays, its colours fall on the dark behind it (a tiny copy of the frame, a few
  // times a second, blown up and blurred by CSS)
  useEffect(() => {
    if (!playing) return;
    const el = v();
    const c = glow.current;
    const ctx = c?.getContext("2d", { willReadFrequently: false });
    let raf = 0;
    let last = 0;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (ctx && now - last > 90 && el.readyState >= 2) {
        last = now;
        try {
          ctx.drawImage(el, 0, 0, c.width, c.height);
        } catch {}
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  // keys, when the reel has focus
  const onKey = (e) => {
    const el = v();
    const k = e.key.toLowerCase();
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
    poke();
  };

  // the scrub bar: press and drag anywhere along it
  const scrubAt = (e) => {
    const r = track.current.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  };
  const scrubDown = (e) => {
    e.stopPropagation();
    track.current.setPointerCapture(e.pointerId);
    seek(scrubAt(e) * (dur || 0));
    poke();
  };
  const scrubMove = (e) => {
    const x = scrubAt(e);
    setHover({ x, t: x * (dur || 0) });
    if (track.current.hasPointerCapture?.(e.pointerId)) seek(x * (dur || 0));
  };

  // leaning a touch after the pointer
  const lean = (e) => {
    if (e.pointerType !== "mouse" || full) return;
    const r = tilt.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    tilt.current.style.setProperty("--rx", `${(-y * 5).toFixed(2)}deg`);
    tilt.current.style.setProperty("--ry", `${(x * 6).toFixed(2)}deg`);
    poke();
  };
  const unlean = () => {
    tilt.current.style.setProperty("--rx", "0deg");
    tilt.current.style.setProperty("--ry", "0deg");
  };

  const p = dur ? t / dur : 0;
  const pipOk = typeof document !== "undefined" && document.pictureInPictureEnabled;
  return (
    <figure className={`reel reel-${index + 1}${on ? " on" : ""}${playing ? " playing" : ""}`} data-reel={reel.id} onPointerDown={() => onFocus?.(reel.id)}>
      <canvas className="reel-glow" ref={glow} width="18" height="32" aria-hidden="true" />
      <div className="reel-in">
        <div className="reel-tilt" ref={tilt} onPointerMove={lean} onPointerLeave={unlean}>
          <div
            className={`reel-screen${ui || !playing ? " ui" : ""}${full ? " full" : ""}`}
            ref={screen}
            tabIndex={0}
            role="group"
            aria-label={`Reel ${reel.ch}: ${reel.title}. Video player`}
            onKeyDown={onKey}
            onPointerMove={poke}
            onFocus={() => {
              poke();
              onFocus?.(reel.id);
            }}
          >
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

            <div className="reel-top" aria-hidden="true">
              <span>{reel.ch}</span>
              <span className="reel-live">
                <i /> {playing ? "Live" : "Paused"}
              </span>
            </div>

            <button type="button" className="reel-big" onClick={toggle} aria-label={playing ? "Pause" : "Play"} data-cursor>
              <Icon k={playing ? "pause" : "play"} />
            </button>

            {/* the controls */}
            <div className="reel-bar" onClick={(e) => e.stopPropagation()}>
              <div
                className="reel-track"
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
                <span className="reel-buf" />
                <span className="reel-fill" />
                <span className="reel-knob" />
                {hover && (
                  <span className="reel-peek" style={{ left: `${hover.x * 100}%` }}>
                    {fmt(hover.t)}
                  </span>
                )}
              </div>
              <div className="reel-row">
                <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"} data-cursor>
                  <Icon k={playing ? "pause" : "play"} />
                </button>
                <button type="button" className="hide-s" onClick={() => seek(t - 5)} aria-label="Back 5 seconds" data-cursor>
                  <Icon k="back" />
                </button>
                <button type="button" className="hide-s" onClick={() => seek(t + 5)} aria-label="Forward 5 seconds" data-cursor>
                  <Icon k="fwd" />
                </button>
                <span className="reel-time">
                  {fmt(t)} <i>/</i> {fmt(dur)}
                </span>
                <span className="reel-gap" />
                <div className="reel-vol">
                  <button type="button" onClick={() => setSound(muted)} aria-label={muted ? "Sound on" : "Mute"} data-cursor>
                    <Icon k={muted || vol === 0 ? "mute" : "sound"} />
                  </button>
                  <input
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
                </div>
                <button
                  type="button"
                  className="reel-rate"
                  onClick={() => {
                    v().playbackRate = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
                    poke();
                  }}
                  aria-label={`Speed ${rate}x`}
                  data-cursor
                >
                  {rate}×
                </button>
                {pipOk && (
                  <button type="button" className={`hide-s${pip ? " lit" : ""}`} onClick={togglePip} aria-label="Picture in picture" data-cursor>
                    <Icon k="pip" />
                  </button>
                )}
                <button type="button" onClick={fullscreen} aria-label={full ? "Exit full screen" : "Full screen"} data-cursor>
                  <Icon k={full ? "exit" : "full"} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <figcaption>
        <span>{reel.ch}</span>
        <b>{reel.title}</b>
        <i>{reel.sub}</i>
      </figcaption>
    </figure>
  );
}

/* ------------------------------------------------------------------ */
/* The section                                                         */
/* ------------------------------------------------------------------ */
export default function ReelsTV() {
  const reels = useRef(new Map());
  const row = useRef(null);
  const lines = useRef(new Map()); // each channel's hairline, filled as its reel plays
  const [focus, setFocus] = useState(REELS[0].id);
  const [loud, setLoud] = useState(false);
  const [reduce, setReduce] = useState(false);
  const [durs, setDurs] = useState({});

  useEffect(() => {
    setReduce(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const on = (e) => setLoud(!!e.detail);
    window.addEventListener("reel:sound", on);
    // a reel muted from its own button: is anything still loud?
    const check = () => setLoud([...reels.current.values()].some((r) => r && !r.video.muted && !r.video.paused));
    const iv = setInterval(check, 600);
    return () => {
      window.removeEventListener("reel:sound", on);
      clearInterval(iv);
    };
  }, []);

  const register = useCallback((id, api) => {
    if (api) reels.current.set(id, api);
    else reels.current.delete(id);
  }, []);

  const onInfo = useCallback((id, p, d) => {
    lines.current.get(id)?.style.setProperty("--p", p.toFixed(4));
    setDurs((o) => (o[id] === d ? o : { ...o, [id]: d }));
  }, []);

  // a channel: bring it forward and switch it on (on a phone, slide the carousel to it)
  const tune = (id) => {
    setFocus(id);
    const r = reels.current.get(id);
    if (!r) return;
    const sc = row.current;
    if (sc && sc.scrollWidth > sc.clientWidth + 4) {
      const fig = sc.querySelector(`[data-reel="${id}"]`);
      sc.scrollTo({ left: fig.offsetLeft - (sc.clientWidth - fig.offsetWidth) / 2, behavior: "smooth" });
    }
    r.play(true);
  };

  // Sound: the reel you're on gets it (or it all goes quiet)
  const sound = () => {
    const list = [...reels.current.entries()].filter(([, r]) => r);
    if (loud) {
      list.forEach(([, r]) => r.setSound(false));
      setLoud(false);
      return;
    }
    let best = null;
    let bestScore = -1;
    for (const [id, r] of list) {
      const b = r.wrap.getBoundingClientRect();
      const vis = Math.max(0, Math.min(b.right, window.innerWidth) - Math.max(b.left, 0)) * Math.max(0, Math.min(b.bottom, window.innerHeight) - Math.max(b.top, 0));
      const score = vis + (id === focus ? 1e7 : 0) + (r.video.paused ? 0 : 1e6);
      if (score > bestScore) {
        bestScore = score;
        best = [id, r];
      }
    }
    if (!best) return;
    best[1].play(true);
    best[1].setSound(true);
    setFocus(best[0]);
  };

  // which reel the carousel is showing, on a phone
  const onRowScroll = () => {
    const sc = row.current;
    if (!sc || sc.scrollWidth <= sc.clientWidth + 4) return;
    const mid = sc.scrollLeft + sc.clientWidth / 2;
    let best = null;
    let d = Infinity;
    sc.querySelectorAll("[data-reel]").forEach((f) => {
      const dd = Math.abs(f.offsetLeft + f.offsetWidth / 2 - mid);
      if (dd < d) {
        d = dd;
        best = f.dataset.reel;
      }
    });
    if (best && best !== focus) setFocus(best);
  };

  return (
    <div className="tv" data-focus={focus}>
      <header className="tv-side">
        <p className="tv-eyebrow">
          <i /> Toasted TV <span>/ 0{REELS.length} reels</span>
        </p>
        <h2 className="tv-title">
          <span className="tv-line">
            <span>Toasted</span>
          </span>
          <span className="tv-line">
            <span>TV.</span>
          </span>
        </h2>
        <p className="tv-sub">Two reels, straight off the press and out of the sesh. Turn it up.</p>

        <ol className="tv-list" aria-label="Channels">
          {REELS.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className={`tv-ch${focus === r.id ? " on" : ""}`}
                onClick={() => tune(r.id)}
                aria-pressed={focus === r.id}
                ref={(el) => (el ? lines.current.set(r.id, el) : lines.current.delete(r.id))}
                data-cursor
              >
                <span className="tv-ch-n">{r.ch}</span>
                <span className="tv-ch-t">{r.title}</span>
                <span className="tv-ch-d">{durs[r.id] ? fmt(durs[r.id]) : "—"}</span>
                <span className="tv-ch-p" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ol>

        <button type="button" className={`tv-sound${loud ? " loud" : ""}`} onClick={sound} aria-pressed={loud} data-cursor>
          <span className="tv-eq" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          Sound {loud ? "on" : "off"}
        </button>
      </header>

      <div className="tv-row" ref={row} onScroll={onRowScroll}>
        {REELS.map((r, i) => (
          <Reel key={r.id} reel={r} index={i} on={focus === r.id} onFocus={setFocus} register={register} reduce={reduce} onInfo={onInfo} />
        ))}
      </div>

      <p className="tv-keys" aria-hidden="true">
        <kbd>Space</kbd> play <kbd>←</kbd>
        <kbd>→</kbd> seek <kbd>M</kbd> sound <kbd>F</kbd> full screen
      </p>
    </div>
  );
}
