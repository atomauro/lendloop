"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { LoopEmblem } from "./LoopEmblem";

export const REPLAY_EVENT = "lendloop:replay-intro";

function setIntro(state: "pending" | "reveal" | "done") {
  document.documentElement.dataset.intro = state;
}

/**
 * Preloader + intro curtain.
 * The markup is server-rendered visible, and an inline script in the layout marks
 * <html data-intro="pending"> before first paint, so there is no flash of content.
 */
export function Preloader() {
  const root = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const [run, setRun] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const onReplay = () => {
      setVisible(true);
      setRun((r) => r + 1);
    };
    window.addEventListener(REPLAY_EVENT, onReplay);
    return () => window.removeEventListener(REPLAY_EVENT, onReplay);
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!visible || !el) return;

    setIntro("pending");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    let finished = false;
    let skipping = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      document.body.style.overflow = prevOverflow;
      setIntro("done");
      setVisible(false);
    };

    const revealSite = () => {
      setIntro("reveal");
      document.body.style.overflow = prevOverflow;
      const items = gsap.utils.toArray<HTMLElement>("[data-reveal]");
      if (!reduce && items.length) {
        gsap.fromTo(
          items,
          { opacity: 0, y: 26 },
          {
            opacity: 1,
            y: 0,
            duration: 0.75,
            ease: "power3.out",
            stagger: 0.07,
            clearProps: "transform,opacity",
          },
        );
      } else {
        gsap.set(items, { clearProps: "all" });
      }
    };

    const fallback = window.setTimeout(() => {
      if (!finished) {
        revealSite();
        finish();
      }
    }, 6000);

    const ctx = gsap.context(() => {
      const draws = gsap.utils.toArray<SVGGeometryElement>(".ll-draw");
      draws.forEach((p) => {
        const len = p.getTotalLength();
        gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
      });

      const tl = gsap.timeline({ onComplete: finish });

      if (reduce) {
        gsap.set(draws, { strokeDashoffset: 0 });
        if (counter.current) counter.current.textContent = "100";
        tl.to(el, { opacity: 0, duration: 0.3, delay: 0.4, onStart: revealSite });
        return;
      }

      const count = { v: 0 };
      tl.from(".ll-panel", { scaleY: 0, transformOrigin: "50% 0%", duration: 0.45, ease: "power3.inOut", stagger: 0.05 }, 0)
        .from(".ll-seam", { scaleY: 0, duration: 0.5, ease: "power3.inOut" }, 0.1)
        .to(".ll-draw", { strokeDashoffset: 0, duration: 0.95, ease: "power2.inOut", stagger: 0.08 }, 0.2)
        .from(".ll-ticks", { rotate: -48, opacity: 0, duration: 1.1, ease: "power3.out" }, 0.15)
        .from(".ll-core", { scale: 0, transformOrigin: "50% 50%", duration: 0.4, ease: "back.out(3)" }, 0.9)
        .to(
          count,
          {
            v: 100,
            duration: 1.15,
            ease: "power1.inOut",
            onUpdate: () => {
              if (counter.current) counter.current.textContent = String(Math.round(count.v)).padStart(3, "0");
            },
          },
          0.15,
        )
        .from(".ll-meta", { opacity: 0, y: 8, duration: 0.4, stagger: 0.06, ease: "power2.out" }, 0.25)
        .from(".ll-line > span", { yPercent: 115, rotate: 2, duration: 0.7, ease: "power4.out", stagger: 0.09 }, 0.75)
        .to(".ll-ticks", { rotate: 30, duration: 0.6, ease: "power2.inOut" }, 1.2)
        // Hold a beat, then the curtain: content lifts away, seam splits, panels wipe apart.
        .to(".ll-stage", { yPercent: -8, opacity: 0, duration: 0.35, ease: "power2.in" }, 1.75)
        .to(".ll-seam", { scaleY: 0, transformOrigin: "50% 0%", duration: 0.3, ease: "power2.in" }, 1.8)
        .add(revealSite, 1.95)
        .to(".ll-panel-l", { xPercent: -101, duration: 0.75, ease: "expo.inOut" }, 1.95)
        .to(".ll-panel-r", { xPercent: 101, duration: 0.75, ease: "expo.inOut" }, 1.95);
    }, el);

    const skip = () => {
      if (skipping || finished) return;
      skipping = true;
      // Jump to the curtain so skipping still feels intentional, just quicker.
      ctx.kill();
      revealSite();
      gsap.to(el.querySelectorAll(".ll-stage"), { opacity: 0, duration: 0.15 });
      gsap.to(el.querySelectorAll(".ll-seam"), { opacity: 0, duration: 0.15 });
      gsap
        .timeline({ onComplete: finish })
        .to(el.querySelector(".ll-panel-l"), { xPercent: -101, duration: 0.5, ease: "expo.inOut" }, 0)
        .to(el.querySelector(".ll-panel-r"), { xPercent: 101, duration: 0.5, ease: "expo.inOut" }, 0);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") skip();
    };
    el.addEventListener("click", skip);
    window.addEventListener("keydown", onKey);

    return () => {
      el.removeEventListener("click", skip);
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(fallback);
      ctx.revert();
      document.body.style.overflow = prevOverflow;
    };
  }, [run, visible]);

  if (!visible) return null;

  return (
    <div ref={root} className="ll-preloader" role="presentation" aria-hidden="true">
      <div className="ll-panel ll-panel-l" />
      <div className="ll-panel ll-panel-r" />
      <div className="ll-seam" />
      <div className="ll-stage">
        <div className="flex items-start justify-between">
          <p className="ll-meta label text-ink-3">Neighborhood tool library</p>
          <p className="ll-meta label text-ink-3">Est. on the block</p>
        </div>

        <div className="flex flex-col items-center justify-center gap-6">
          <LoopEmblem animated className="h-[min(46vw,260px)] w-[min(46vw,260px)] text-ink" strokeWidth={3.2} />
          <div className="text-center">
            <div className="ll-line overflow-hidden pb-1">
              <span className="font-display block text-[clamp(3.2rem,9vw,6.5rem)] leading-[1.08] font-bold tracking-[-0.03em] text-ink">
                LendLoop
              </span>
            </div>
            <div className="ll-line overflow-hidden">
              <span className="block font-sans text-[clamp(1rem,2.4vw,1.4rem)] leading-[1.2] font-medium tracking-[-0.02em] text-ink-2">
                Borrow what you need. Lend what you don&apos;t.
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-end justify-between">
          <p className="ll-meta label text-ink-3">Click or press Esc to skip</p>
          <p className="ll-meta mono text-[clamp(2rem,5vw,3.5rem)] leading-none">
            <span ref={counter}>000</span>
            <span className="text-acc">%</span>
          </p>
        </div>
      </div>
    </div>
  );
}

export function ReplayIntroButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(REPLAY_EVENT))}
      className={`label inline-flex items-center gap-1.5 text-ink-3 transition-colors hover:text-acc ${className}`}
    >
      <span aria-hidden>↺</span> Replay intro
    </button>
  );
}
