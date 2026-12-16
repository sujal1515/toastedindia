"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { scroll, burn, cursor } from "@/lib/store";
import { DESK, LAYOUT, deskState, activeIndex } from "@/lib/desk";
import { products } from "@/lib/products";
import { CALLOUTS, CHAPTERS } from "@/lib/callouts";
import Gate from "./Gate";
import { PackBuy, OrderSheet, useBagCount } from "./Order";
import PaperMenu from "./PaperMenu";
import Footer from "./Footer";
import BurnSmoke from "./BurnSmoke";
import HeroTicket from "./HeroTicket";
import SpeechBubble from "./SpeechBubble";
import ReelsTV from "./ReelsTV";
import { STORY, STORY_RED } from "./story/storyCopy";
import WallBurn from "./story/WallBurn";
import { cart, useCart } from "@/lib/cart";
import { packPrice } from "@/lib/products";
import { PHONE } from "@/lib/device";

// Toasted TV's scroll length, in screen heights x 100: it holds on the two reels while you watch
// (components/ReelsTV.jsx; the first, then the edge sweeping up to the second, then the second),
// then while it burns away
const REELS_WATCH = 220;
const REELS_BURN = 160;
const REELS_HOLD = REELS_WATCH + REELS_BURN;
// the story of Toasted: the poster scrolls up behind the glass joint over this many screens
const STORY_LEN = 320;

const NAV_LINKS = [
  { label: "Ritual", sel: "#story" },
  { label: "Dive in", sel: "#dive" },
  { label: "Toasted TV", sel: "#reels" },
];

const Scene = dynamic(() => import("./scene/Scene"), { ssr: false });
const StoryGlass = dynamic(() => import("./story/StoryGlass"), { ssr: false });

const Letters = ({ text }) =>
  text.split("").map((ch, i) => (
    <span className="ch" key={i}>
      <span>{ch === " " ? " " : ch}</span>
    </span>
  ));

export default function Site() {
  const root = useRef(null);
  const lenisRef = useRef(null);
  const storyRef = useRef(null);
  const [gate, setGate] = useState("up"); // up (age gate / loader showing) | done
  const [active, setActive] = useState(-1);
  // chosen pack size per product (on the lounge cards)
  const [sizes, setSizes] = useState({});
  const sizeOf = (slug) => sizes[slug] ?? 1;
  const pickSize = (slug) => (n) => setSizes((s) => ({ ...s, [slug]: n }));
  const bagCount = useBagCount();
  const { open: sheetOpen } = useCart();

  // the page holds still while the order sheet is open
  const sheetWasOpen = useRef(false);
  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    if (sheetOpen) lenis.stop();
    else if (sheetWasOpen.current && gate === "done") lenis.start();
    sheetWasOpen.current = sheetOpen;
  }, [sheetOpen, gate]);

  /* ---------- smooth scroll + scroll-driven state ---------- */
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    // phones resize the viewport as the address bar slides; don't recalculate everything for that
    ScrollTrigger.config({ ignoreMobileResize: true });
    const lenis = new Lenis({ lerp: 0.09 });
    lenisRef.current = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t) => lenis.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // feature callouts follow the points the 3D scene projects for them
    const labels = gsap.utils.toArray(".callout");
    // each label's width, measured once: reading it every frame right after moving the labels
    // made the browser redo the page layout on every frame of the scroll
    const widths = new Map();
    const resetWidths = () => widths.clear();
    window.addEventListener("resize", resetWidths);
    const place = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      labels.forEach((el, i) => {
        const c = scroll.callouts[i];
        el.style.opacity = c.o;
        if (c.o <= 0) return;
        const x = c.x * w;
        el.style.transform = `translate3d(${x}px, ${c.y * h}px, 0)`;
        // keep the label on screen: on narrow phones the 3D point can sit near an edge,
        // so slide the label box (not the dot) back inside an 8px margin
        const box = el.lastElementChild;
        let bw = widths.get(box);
        if (!bw) widths.set(box, (bw = box.offsetWidth));
        const left = el.classList.contains("callout-left") ? x - 48 - bw : x + 48;
        const shift = Math.max(0, 8 - left) + Math.min(0, w - 8 - (left + bw));
        box.style.translate = shift ? `${shift}px 0` : "";
      });
    };
    gsap.ticker.add(place);

    const tip = document.querySelector(".desk-tip");
    const tipName = tip.querySelector("b");
    const tipHint = tip.querySelector("span");
    const follow = () => {
      const i = deskState.hover;
      const show = deskState.active && i >= 0;
      tip.style.opacity = show ? 1 : 0;
      if (!show) return;
      tipName.textContent = `${products[i].name} ${products[i].name2}`;
      const focused = i === deskState.focus;
      const pack = LAYOUT[i].type === "pack";
      tipHint.textContent = !focused
        ? "Click to take a closer look"
        : LAYOUT[i].fold
          ? "Drag to spin · click to fold or unfold"
          : pack
            ? "Drag to spin · click to open or close"
            : "Drag to spin";
      tip.style.transform = `translate3d(${deskState.pointer.x + 18}px, ${deskState.pointer.y + 18}px, 0)`;
    };
    gsap.ticker.add(follow);

    // the scene asks for a product: scroll the camera to its stop
    const onFocus = (e) => focusProduct(e.detail);
    window.addEventListener("desk:focus", onFocus);
    lenis.stop();

    const onMove = (e) => {
      scroll.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      scroll.mouse.y = -((e.clientY / window.innerHeight) * 2 - 1);
      deskState.pointer.x = e.clientX;
      deskState.pointer.y = e.clientY;
      if (e.pointerType === "mouse" || e.pointerType === "pen") {
        cursor.x = e.clientX;
        cursor.y = e.clientY;
        cursor.t = performance.now();
      }
      // the header logo turns to face the pointer
      const logo = document.querySelector(".logo3d-inner");
      document.documentElement.style.setProperty("--px", scroll.mouse.x.toFixed(3));
      document.documentElement.style.setProperty("--py", scroll.mouse.y.toFixed(3));
      if (logo) {
        logo.style.setProperty("--mx", scroll.mouse.x.toFixed(3));
        logo.style.setProperty("--my", scroll.mouse.y.toFixed(3));
      }
    };
    window.addEventListener("pointermove", onMove);

    const ctx = gsap.context(() => {
      // hero drifts away
      gsap.to(".hero-inner", {
        yPercent: -18,
        opacity: 0,
        ease: "none",
        scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom 35%", scrub: true },
      });
      ScrollTrigger.create({
        trigger: ".hero",
        start: "top top",
        end: "bottom top",
        onUpdate: (self) => {
          scroll.heroLeave = self.progress;
        },
      });


      // story chapters
      const chapters = gsap.utils.toArray(".chapter");
      ScrollTrigger.create({
        trigger: ".story",
        start: "top top",
        end: "bottom bottom",
        scrub: true,
        onUpdate: (self) => {
          const p = self.progress;
          scroll.story = p;
          chapters.forEach((el, i) => {
            const c = CHAPTERS[i];
            const fadeIn = i === 0 ? 1 : gsap.utils.clamp(0, 1, (p - c.from) / 0.025);
            const fadeOut = gsap.utils.clamp(0, 1, (c.to - p) / 0.025);
            const mid = (c.from + c.to) / 2;
            el.style.opacity = Math.min(fadeIn, fadeOut);
            el.style.transform = `translate3d(0, ${(p - mid) * -160}px, 0)`;
          });
          gsap.set(".story-bar i", { scaleY: p });
        },
      });

      // dive into the smoke, then the lounge
      let last = -1;
      const fadeWin = (p, a, b, edge = 0.02) => Math.min(gsap.utils.clamp(0, 1, (p - a) / edge), gsap.utils.clamp(0, 1, (b - p) / edge));
      const show = (sel, o) => {
        const el = document.querySelector(sel);
        el.style.opacity = o;
        el.style.pointerEvents = o > 0.5 ? "auto" : "none";
        el.style.visibility = o > 0.001 ? "visible" : "hidden";
      };
      ScrollTrigger.create({
        trigger: ".dive",
        start: "top top",
        end: "bottom bottom",
        scrub: true,
        onToggle: (self) => (deskState.inSection = self.isActive),
        onUpdate: (self) => {
          const p = self.progress;
          scroll.dive = p;
          deskState.inSection = self.isActive;
          const a = activeIndex(p);
          if (a !== last) {
            last = a;
            setActive(a);
          }
          document.querySelector(".desk-vignette").style.opacity = p > DESK.enter + 0.02 ? 1 : 0;
          show(".desk-ui", fadeWin(p, DESK.enter + 0.07, DESK.finale - 0.01));
          // phones skip the closing line over the lounge and go straight on to the story
          show(".desk-finale", PHONE ? 0 : fadeWin(p, DESK.finale, 1.2, 0.03));
        },
      });

      // Toasted TV comes on: as it rises, the first reel fills its column from the bottom up. While
      // it holds, one edge sweeps up between the two: the first is cut away from below as the
      // second comes up under it. Where it is gets passed to the reels (which is on, which plays)
      const tv = document.querySelector(".reels");
      const tvTop = () => tv.getBoundingClientRect().top + window.scrollY;
      const held = () => tv.offsetHeight - window.innerHeight;
      const watchLen = () => held() * REELS_WATCH / REELS_HOLD;
      const tvIn = { trigger: ".reels", start: "top bottom", end: "top top", scrub: 0.6 };
      gsap.timeline({ scrollTrigger: tvIn })
        .fromTo(".rv-1 .rv-media", { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", ease: "power2.out", duration: PHONE ? 0.5 : 0.6 }, PHONE ? 0.15 : 0.4)
        .fromTo(".rv-meta", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.3 }, PHONE ? 0.45 : 0.7);
      const tvAt = (self) => window.dispatchEvent(new CustomEvent("reels:progress", { detail: self.progress }));
      gsap.timeline({
        scrollTrigger: { start: () => tvTop(), end: () => tvTop() + watchLen(), scrub: PHONE ? 0.7 : 0.5, onUpdate: tvAt, onRefresh: tvAt },
      })
        .fromTo(".rv-1 .rv-media", { clipPath: "inset(0% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 100% 0%)", ease: "sine.inOut", duration: 0.28, immediateRender: false }, 0.36)
        .fromTo(".rv-2 .rv-media", { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", ease: "sine.inOut", duration: 0.28 }, 0.36)
        .set({}, {}, 1);
      // then the burn, while it still holds; then it scrolls away and the footer comes up through
      // the smoke (once it has burnt, what's behind the smoke is left dark, and the reels stop)
      const setBurn = (b, o) => {
        burn.b = b;
        burn.o = o;
        tv.classList.toggle("burnt", o > 0);
        // stopped as it burns; scroll back up out of the smoke and they pick up again
        const gone = b > 0.85;
        if (gone !== (tv.dataset.gone === "1")) {
          tv.dataset.gone = gone ? "1" : "0";
          if (gone) tv.querySelectorAll("video").forEach((v) => !v.paused && v.pause());
          else window.dispatchEvent(new Event("reels:wake"));
        }
      };
      ScrollTrigger.create({
        start: () => tvTop() + watchLen(),
        end: () => tvTop() + held(),
        onUpdate: (self) => setBurn(self.progress, burn.o),
        onRefresh: (self) => setBurn(self.progress, burn.o),
      });
      ScrollTrigger.create({
        start: () => tvTop() + held(),
        end: () => Math.min(ScrollTrigger.maxScroll(window), tvTop() + tv.offsetHeight),
        onUpdate: (self) => setBurn(burn.b, self.progress),
        onRefresh: (self) => setBurn(burn.b, self.progress),
      });

      // global progress bar
      gsap.to(".bar-burn i", { left: "100%", ease: "none", scrollTrigger: { start: 0, end: "max", scrub: true } });
      gsap.to(".bar-burn b", {
        scaleX: 1,
        ease: "none",
        scrollTrigger: { start: 0, end: "max", scrub: true },
      });

      // the red wall of the story comes up over the lounge, its top edge burning: the lounge
      // drops back and darkens under it, and the last words there drift up and go
      // (phones ease after the finger, so the lounge sinks back in one glide)
      const over = { trigger: ".tstory", start: "top bottom", end: "top top", scrub: PHONE ? 0.6 : true };
      gsap.fromTo(".webgl", { yPercent: 0 }, { yPercent: -9, ease: "none", scrollTrigger: over });
      gsap.fromTo(".webgl-dim", { opacity: 0 }, { opacity: 0.8, ease: "sine.in", scrollTrigger: over });
      gsap.fromTo(".desk-finale h2, .desk-finale .btn", { yPercent: 0 }, { yPercent: -60, ease: "power1.in", stagger: 0.05, scrollTrigger: over });

      // hide the canvas, and stop drawing it, once the opaque story and Toasted TV cover it.
      // Phones stop drawing it as soon as the red wall starts up: the lounge holds still on its
      // last frame while it drops back and darkens, so the phone only has the glass to draw
      ScrollTrigger.create({
        trigger: ".tstory",
        start: PHONE ? "top 96%" : "top top",
        onEnter: () => {
          if (!PHONE) gsap.set(".webgl", { visibility: "hidden" });
          window.dispatchEvent(new Event("scene:pause"));
        },
        onLeaveBack: () => {
          gsap.set(".webgl", { visibility: "visible" });
          window.dispatchEvent(new Event("scene:resume"));
        },
      });
      if (PHONE)
        ScrollTrigger.create({
          trigger: ".tstory",
          start: "top top",
          onEnter: () => gsap.set(".webgl", { visibility: "hidden" }),
          onLeaveBack: () => gsap.set(".webgl", { visibility: "visible" }),
        });
    }, root);


    return () => {
      ctx.revert();
      gsap.ticker.remove(tick);
      gsap.ticker.remove(place);
      gsap.ticker.remove(follow);
      window.removeEventListener("desk:focus", onFocus);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", resetWidths);
      lenis.destroy();
    };
  }, []);

  /* ---------- entering the site ---------- */
  useEffect(() => {
    if (gate !== "done") return;
    const tl = gsap.timeline({
      onComplete: () => {
        lenisRef.current?.start();
        // the hero has settled: the scene may start building the lounge now
        window.__siteIn = true;
        window.dispatchEvent(new Event("site:in"));
      },
    });
    tl.to(scroll, { intro: 1, duration: 1.8, ease: "power3.out" }, 0);
    tl.fromTo(".hb-bubble", { scale: 0, rotate: -14 }, { scale: 1, rotate: 0, duration: 0.9, ease: "back.out(2.2)" }, 1.1);
    // the ticket floats in from off the screen like a loose sheet of card and lies down in its
    // place; then it's ringed, signed, and stamped (components/HeroTicket.jsx)
    tl.call(() => {
      if (window.__heroTicket) return; // already sent off by the gate as it cleared
      window.__heroTicket = true;
      window.dispatchEvent(new Event("hero:ticket"));
    }, null, 0.4);
    tl.fromTo(".hero .ch > span", { y: 0, yPercent: 115, rotate: 8 }, { y: 0, yPercent: 0, rotate: 0, duration: 1, stagger: 0.03, ease: "power4.out" }, 0.55)
      .fromTo(".hero .fade", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.8, stagger: 0.08, ease: "power3.out" }, "-=0.6")
      .fromTo(".nav", { y: 0, yPercent: -120 }, { y: 0, yPercent: 0, duration: 0.8, ease: "power3.out" }, "-=0.9");
    return () => tl.kill();
  }, [gate]);

  // Scroll the dive section so the camera parks on product i.
  const focusProduct = (i) => {
    if (i < 0 || i >= products.length) return;
    const el = document.querySelector(".dive");
    const top = el.offsetTop + (el.offsetHeight - window.innerHeight) * DESK.centers[i];
    lenisRef.current?.scrollTo(top, { duration: 1.6 });
  };



  // the 01 / 02 under Toasted TV: scroll to that reel (components/ReelsTV.jsx)
  useEffect(() => {
    const go = (e) => {
      const tv = document.querySelector(".reels");
      if (!tv) return;
      const top = tv.getBoundingClientRect().top + window.scrollY;
      const watch = ((tv.offsetHeight - window.innerHeight) * REELS_WATCH) / REELS_HOLD;
      lenisRef.current?.scrollTo(top + watch * (e.detail ? 0.82 : 0.12), { duration: 1.6 });
    };
    window.addEventListener("reels:go", go);
    return () => window.removeEventListener("reels:go", go);
  }, []);

  const jump = (sel) => (e) => {
    e.preventDefault();
    lenisRef.current?.scrollTo(sel, { duration: 2.2 });
  };


  return (
    <div ref={root} id="site-root">

      {/* ---------- 18+ gate, which is also the loader ---------- */}
      {gate !== "done" && <Gate onDone={() => setGate("done")} />}

      {/* ---------- Phone menu: a burning sheet of paper that slides open ---------- */}
      <PaperMenu links={NAV_LINKS} onJump={(sel) => lenisRef.current?.scrollTo(sel, { duration: 2.2 })} />

      {/* ---------- Bag, delivery details, confirmation ---------- */}
      <OrderSheet />

      {/* ---------- WebGL ---------- */}
      <div className="webgl" aria-hidden="true"><Scene /><div className="webgl-dim" /></div>

      {/* Header: a free-standing 3D logo on the left, a square link box in the middle,
          a square order box on the right. The boxes are styled like printed packaging:
          crop marks at the corners, a gum strip on top, and a burn line for scroll progress. */}
      <header className="nav">
        <a href="#top" onClick={jump("#top")} className="logo3d" data-cursor aria-label="Toasted — back to top">
          <span className="logo3d-sway">
            <span className="logo3d-inner">
              <i className="l-shadow" />
              <i className="l-swoosh" />
              {Array.from({ length: 14 }, (_, i) => (
                <i className="l-layer" key={i} style={{ "--i": 14 - i }} />
              ))}
              <i className="l-face" />
            </span>
          </span>
        </a>

        <nav className="navbox nav-links" aria-label="Sections">
          <a href="#story" onClick={jump("#story")} data-cursor><span>Ritual</span></a>
          <a href="#dive" onClick={jump("#dive")} data-cursor><span>Dive in</span></a>
          <a href="#reels" onClick={jump("#reels")} data-cursor><span>Toasted TV</span></a>
          <span className="bar-burn" aria-hidden="true"><b /><i /></span>
        </nav>

        <button type="button" className="navbox nav-cta" onClick={() => cart.open()} data-cursor aria-label={bagCount ? `Your bag, ${bagCount} items` : "Order — open your bag"}>
          {/* a tiny rolled paper, lit at the end, where a status dot would be */}
          <svg className="nav-joint" viewBox="0 0 46 24" aria-hidden="true">
            <path className="nj-smoke" d="M40 10c-3-3 3-5 0-8" />
            <path className="nj-paper" d="M8 13.6 34 11.6v6.8L8 16.4Z" />
            <rect className="nj-tip" x="1.5" y="13.3" width="7.5" height="3.4" rx="0.8" />
            <path className="nj-ash" d="M34 11.6l4-.5v8.3l-4-.5Z" />
            <ellipse className="nj-ember" cx="38.6" cy="15.3" rx="1.7" ry="3.9" />
          </svg>
          <span>Order</span>
          {bagCount > 0 ? <b className="nav-count" aria-hidden="true">{bagCount}</b> : <b aria-hidden="true">↗</b>}
        </button>
      </header>

      <main>
        {/* ---------- Hero ---------- */}
        {/* Hero: the 3D heat-map David on the left with his speech bubble, the violet smoke
            behind, and on the right a ticket for the drop. */}
        <section className="hero" id="top">
          <h1 className="sr-only">Toasted: rolling papers with a whole personality</h1>
          {/* David is drawn by the scene (components/scene/HeroParticles.jsx). His bubble lives here. */}
          <SpeechBubble />
          <div className="hero-inner">
            {/* right of David: a ticket for the drop, on cotton paper, with a round postage
                stamp in the corner (components/HeroTicket.jsx) */}
            <HeroTicket onShop={() => focusProduct(0)} />
            <a className="hero-scroll fade" href="#story" onClick={jump("#story")} aria-label="Scroll down">
              <span>Scroll</span>
              <i aria-hidden="true" />
            </a>
          </div>
        </section>

        <BurnSmoke />

        {/* ---------- Scroll story ---------- */}
        <section className="story" id="story">
          <div className="sticky">
            <div className="story-bar"><i /></div>
            {CALLOUTS.map((c) => (
              <div className={`callout callout-${c.side}`} key={c.id} aria-hidden="true">
                <i />
                <div>
                  <b>{c.title}</b>
                  <span>{c.note}</span>
                </div>
              </div>
            ))}
            {CHAPTERS.map((c, i) => (
              <article className={`chapter ${i % 2 ? "right" : "left"}`} key={c.n}>
                <span className="chapter-n">{c.n}</span>
                <h2>{c.title}</h2>
                <p>{c.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ---------- Dive: through the smoke and into the lounge ---------- */}
        <section className="dive" id="dive">
          <div className="sticky">
            <div className="desk-vignette" aria-hidden="true" />
            <div className="desk-ui">
              {products.map((p, i) => (
                <article className={`desk-card ${active === i ? "on" : ""}`} key={p.slug} aria-hidden={active !== i}>
                  <span className="desk-card-n">{String(i + 1).padStart(2, "0")} / 05 — {p.kind}</span>
                  <h3>{p.name} <span className="outline">{p.name2}</span></h3>
                  <p className="desk-card-inc">{p.includes}</p>
                  {/* the pack on the table shows its outside, then opens to show its inside */}
                  {LAYOUT[i].fold && (
                    <p className="desk-card-view" aria-hidden="true">
                      <span data-v="out">Outside</span>
                      <i />
                      <span data-v="in">Inside</span>
                    </p>
                  )}
                  <p className="desk-card-q">{p.quality}</p>
                  <PackBuy product={p} size={sizeOf(p.slug)} onSize={pickSize(p.slug)} tabIndex={active === i ? 0 : -1} />
                  <p className="desk-card-hint">
                    {LAYOUT[i].fold
                      ? "Drag to spin · click the pack to fold it shut or open it up"
                      : LAYOUT[i].type === "pack"
                        ? "Drag to spin · click the pack to open or close it"
                        : "Drag to spin it"}
                  </p>
                  <div className="desk-card-nav">
                    <button onClick={() => focusProduct(i - 1)} disabled={i === 0} data-cursor tabIndex={active === i ? 0 : -1}>← Prev</button>
                    <button onClick={() => focusProduct(i + 1)} disabled={i === products.length - 1} data-cursor tabIndex={active === i ? 0 : -1}>Next →</button>
                  </div>
                </article>
              ))}

              <nav className="desk-rail" aria-label="Products on the table">
                {products.map((p, i) => (
                  <button key={p.slug} className={active === i ? "on" : ""} onClick={() => focusProduct(i)} data-cursor>
                    <i>{String(i + 1).padStart(2, "0")}</i>
                    <span>{p.name} {p.name2}</span>
                  </button>
                ))}
              </nav>

            </div>

            <div className="desk-finale">
              <p className="eyebrow">That&apos;s the setup</p>
              <h2>Your sesh is<br /><span className="outline">missing something.</span></h2>
              <a className="btn btn-hot" href="#reels" onClick={jump("#reels")} data-cursor>Watch Toasted TV</a>
            </div>
          </div>
        </section>

        <div className="desk-tip" aria-hidden="true"><b /><span /></div>

        {/* ---------- The story of Toasted: a paper poster scrolls up behind a glass joint, and a
            glass hand reaches in for it (components/story/StoryGlass.jsx) ---------- */}
        <section className="tstory" id="story-of-toasted" ref={storyRef} style={{ height: `${100 + STORY_LEN}vh` }}>
          <WallBurn color={STORY_RED} />
          <div className="sticky">
            <StoryGlass section={storyRef} />
            <div className="sr-only">
              <h2>The story of Toasted</h2>
              <p>{STORY.big.join(" ")}</p>
              {STORY.beats.map(([t, b]) => (
                <p key={t}><b>{t}.</b> {b}</p>
              ))}
              <p>{STORY.tag}!</p>
            </div>
          </div>
        </section>

        {/* ---------- Toasted TV: the two reels (components/ReelsTV.jsx) ---------- */}
        <section className="reels" id="reels" style={{ height: `${100 + REELS_HOLD}vh` }}>
          <div className="sticky">
            <ReelsTV />
          </div>
        </section>

        {/* ---------- Footer ---------- */}
        <Footer
          links={NAV_LINKS}
          onJump={(sel) => lenisRef.current?.scrollTo(sel, { duration: 2.2 })}
        />
      </main>
    </div>
  );
}
