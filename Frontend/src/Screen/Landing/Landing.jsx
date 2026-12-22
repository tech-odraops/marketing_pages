import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "./Landing.css";

/** Length of the film in screens of scroll. Kept equal to END in world/index.js. */
const LENGTH = 10.6;
const FONT = '800 SIZE "Archivo", Arial, sans-serif';

/**
 * Each chapter is on screen from `from` to `to`, measured in screens of scroll.
 * "ground" chapters are set in the dark earth under the scene, "sky" ones on the light.
 */
const CHAPTERS = [
  {
    id: "order", from: 1.05, to: 2.2, place: "ground",
    title: ["It starts with", "the material."],
    text: "Add steel, cement and brick to a project with quantity and price, so the cost is on record before anything is built.",
  },
  {
    id: "delivery", from: 2.45, to: 3.5, place: "ground",
    title: ["From the yard", "to your site."],
    text: "Every delivery goes into the project's inventory. Office and site look at the same numbers.",
  },
  {
    id: "stock", from: 3.75, to: 5.05, place: "sky-start",
    title: ["Know before", "you run out."],
    text: "Low stock is flagged, and the usage history shows where each load went.",
  },
  {
    id: "chat", from: 4.3, to: 5.05, place: "sky-end",
    title: ["Site and office,", "one chat."],
    text: "Contractors and site engineers settle questions in real time.",
  },
  {
    id: "people", from: 5.95, to: 6.7, place: "ground",
    title: ["The right people,", "marked present."],
    text: "Assign workers to a project and take attendance digitally, every day.",
  },
  {
    id: "progress", from: 6.85, to: 7.95, place: "ground",
    title: ["Watch every", "floor go up."],
    text: "Site engineers send a daily report of work done and issues, so you see progress without chasing calls.",
  },
  {
    id: "cost", from: 8.15, to: 9.3, place: "ground",
    title: ["Finish knowing", "what it cost."],
    text: "Material purchased, used and remaining is added up for each project.",
  },
];
const FINALE = { from: 9.65, to: Infinity };

/** What happens to the steel, shown on the label that travels with it. */
const STATUS = [[1, "Ordered"], [2.15, "Loading"], [5.35, "On the way"], [6.15, "Delivered"], [Infinity, "In use"]];

/** Rest positions used when the visitor asked for less motion. */
const STILLS = [0.5, 1.6, 2.95, 4.8, 6.4, 7.4, 9, LENGTH];

const clamp = (v) => Math.min(1, Math.max(0, v));

function Lines({ lines }) {
  return lines.map((line, i) => (
    <span className="landing-line" style={{ "--i": i }} key={line}>{line}{i < lines.length - 1 ? " " : ""}</span>
  ));
}

export default function Landing() {
  const film = useRef(null);
  const canvas = useRef(null);
  const tag = useRef(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  // App.css makes body its own scroller, which would stop the scene from sticking
  useLayoutEffect(() => {
    const { classList } = document.documentElement;
    classList.add("has-landing");
    return () => classList.remove("has-landing");
  }, []);

  useEffect(() => {
    if (failed) return undefined;
    const root = film.current;
    const stage = root.querySelector(".landing-stage");
    const parts = [...root.querySelectorAll("[data-from]")].map((el) => ({
      el, from: Number(el.dataset.from), to: Number(el.dataset.to),
    }));
    const status = tag.current.querySelector("strong");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let world;
    let frame = 0;
    let last = 0;
    let shown = -1;
    let dirty = true;
    let stopped = false;

    const goal = () => {
      const scrolled = -root.getBoundingClientRect().top / stage.clientHeight;
      const t = Math.min(LENGTH, Math.max(0, scrolled));
      if (!reduced.matches) return t;
      return STILLS.reduce((best, s) => (Math.abs(s - t) < Math.abs(best - t) ? s : best));
    };

    const paint = (t) => {
      const load = world.render(t);
      parts.forEach(({ el, from, to }) => {
        const enter = from < 0 ? 1 : clamp((t - from) / 0.4);
        const leave = clamp((t - to + 0.2) / 0.2);
        el.style.setProperty("--in", enter.toFixed(3));
        el.style.setProperty("--out", leave.toFixed(3));
        el.classList.toggle("is-live", enter > 0 && leave < 1);
      });
      const text = STATUS.find(([until]) => t < until)[1];
      if (status.textContent !== text) status.textContent = text;
      // The label would cover the text in the overhead view, so it rests there
      const show = load.visible && t < 6.6 && !(t > 3.45 && t < 5.3);
      tag.current.classList.toggle("is-live", show);
      tag.current.style.transform = `translate3d(${load.x.toFixed(1)}px, ${load.y.toFixed(1)}px, 0)`;
      stage.classList.toggle("is-night", t > 9.82);
      stage.style.setProperty("--plate", load.sky);
    };

    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      const g = goal();
      const next = shown < 0 || reduced.matches ? g : shown + (g - shown) * (1 - Math.exp(-dt * 8));
      const t = Math.abs(g - next) < 0.0006 ? g : next;
      if (t !== shown || dirty) {
        shown = t;
        dirty = false;
        paint(t);
      }
      frame = shown === g ? 0 : requestAnimationFrame(tick);
    };
    const wake = () => {
      if (!frame && world && !stopped) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };
    const resize = () => {
      if (!world) return;
      world.resize(stage.clientWidth, stage.clientHeight);
      dirty = true;
      wake();
    };
    const lost = (e) => {
      e.preventDefault();
      setFailed(true);
    };

    const node = canvas.current;
    const observer = new ResizeObserver(resize);
    const fontReady = Promise.race([
      document.fonts.load('800 100px "Archivo"').catch(() => {}),
      new Promise((done) => setTimeout(done, 1500)),
    ]);
    Promise.all([import("./world/index.js"), fontReady]).then(([{ createWorld }]) => {
      if (stopped) return;
      world = createWorld(node, { font: FONT, still: reduced.matches });
      observer.observe(stage);
      resize();
      setReady(true);
    }).catch((error) => {
      console.error("The 3D scene could not start", error);
      if (!stopped) setFailed(true);
    });

    window.addEventListener("scroll", wake, { passive: true });
    reduced.addEventListener("change", wake);
    node.addEventListener("webglcontextlost", lost);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", wake);
      reduced.removeEventListener("change", wake);
      node.removeEventListener("webglcontextlost", lost);
      world?.dispose();
    };
  }, [failed]);

  // A keyboard user who tabs to the last button is taken to where it is visible
  const revealEnd = () => {
    if (failed) return;
    const root = film.current;
    window.scrollTo(0, root.offsetTop + root.offsetHeight);
  };

  return (
    <div className={`landing${failed ? " is-plain" : ""}${ready ? " is-ready" : ""}`}>
      <main ref={film} className="landing-film" style={{ "--length": LENGTH }}>
        <div className="landing-stage">
          {!failed && <canvas ref={canvas} className="landing-canvas" aria-hidden="true" />}

          <header className="landing-bar">
            <span className="landing-brand">ODRA<b>OPS</b></span>
            <Link className="landing-join" to="/waitlist">Join the waitlist</Link>
          </header>

          <div ref={tag} className="landing-tag" aria-hidden="true">
            <span>Steel beams<strong>Ordered</strong></span>
          </div>

          <section className="landing-chapter is-ground is-hero is-live" data-from="-1" data-to="0.95">
            <h1><Lines lines={["Build smarter.", "Manage better."]} /></h1>
            <div className="landing-side">
              <p>One construction ERP, from the first delivery to the finished building.</p>
              <Link className="landing-button" to="/waitlist">Join the waitlist</Link>
            </div>
          </section>

          {CHAPTERS.map(({ id, from, to, place, title, text }) => (
            <section className={`landing-chapter is-${place}`} data-from={from} data-to={to} key={id}>
              <h2><Lines lines={title} /></h2>
              <div className="landing-side"><p>{text}</p></div>
            </section>
          ))}

          <section className="landing-chapter is-ground is-finale" data-from={FINALE.from} data-to={FINALE.to}>
            <h2><Lines lines={["Your next site", "starts here."]} /></h2>
            <div className="landing-side">
              <p>Leave your company details and our team will contact you.</p>
              <Link className="landing-button" to="/waitlist" onFocus={revealEnd}>Join the waitlist</Link>
            </div>
          </section>
        </div>
      </main>

      <footer className="landing-footer">
        <span className="landing-brand">ODRA<b>OPS</b></span>
        <a href="mailto:odraops@gmail.com">odraops@gmail.com</a>
        <a href="tel:+916370627088">+91 6370627088</a>
        <span>Bhubaneswar, India</span>
      </footer>
    </div>
  );
}
