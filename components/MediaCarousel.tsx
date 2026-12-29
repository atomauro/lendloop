"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type MouseEvent as ReactMouseEvent } from "react";
import { shouldDismiss, swipeDelta } from "@/lib/media";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
const spring = { type: "spring" as const, stiffness: 380, damping: 36, mass: 0.85 };

type Gesture = {
  id: number;
  x: number;
  y: number;
  axis: "pending" | "x" | "y" | "pan" | "none";
  samples: { x: number; y: number; t: number }[];
  baseOffset: number;
};

export type ZoomTransform = { scale: MotionValue<number>; x: MotionValue<number>; y: MotionValue<number> };

/** Finger-tracking gallery with real neighboring slides and spring transitions. */
export function MediaCarousel({
  count,
  index,
  direction,
  onStep,
  renderSlide,
  fullscreen = false,
  zoomed = false,
  zoom,
  onZoomChange,
  onDismiss,
  onMediaClick,
  className = "",
}: {
  count: number;
  index: number;
  direction: number;
  onStep: (delta: -1 | 1) => void;
  renderSlide: (index: number, active: boolean) => ReactNode;
  fullscreen?: boolean;
  zoomed?: boolean;
  zoom?: ZoomTransform;
  onZoomChange?: (zoomed: boolean) => void;
  onDismiss?: () => void;
  onMediaClick?: (e: ReactMouseEvent<HTMLDivElement>) => void;
  className?: string;
}) {
  const reduce = !!useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const dismissOpacity = useTransform(y, (v) => 1 - Math.min(0.55, Math.max(0, v) / 500));
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; scale: number } | null>(null);
  const suppressClick = useRef(false);
  const [interacting, setInteracting] = useState(false);
  const pendingStart = useRef<number | null>(null);
  const previous = useRef(index);
  const [transitioning, setTransitioning] = useState(false);

  const latest = useRef({ count, index, onStep, fullscreen, zoomed, zoom, onZoomChange, onDismiss, reduce });
  useIsoLayoutEffect(() => {
    latest.current = { count, index, onStep, fullscreen, zoomed, zoom, onZoomChange, onDismiss, reduce };
  });

  useIsoLayoutEffect(() => {
    if (previous.current === index) return;
    previous.current = index;
    const width = rootRef.current?.clientWidth || 390;
    const start = pendingStart.current ?? direction * width;
    pendingStart.current = null;
    x.stop();
    y.stop();
    y.set(0);
    if (zoom) {
      zoom.scale.stop();
      zoom.x.stop();
      zoom.y.stop();
      zoom.scale.set(1);
      zoom.x.set(0);
      zoom.y.set(0);
    }
    if (reduce) {
      x.set(0);
      setTransitioning(false);
      setInteracting(false);
      return;
    }
    setTransitioning(true);
    x.set(start);
    const control = animate(x, 0, spring);
    let cancelled = false;
    void control.then(() => {
      if (!cancelled) {
        setTransitioning(false);
        setInteracting(false);
      }
    });
    return () => {
      cancelled = true;
      control.stop();
    };
    // Motion values are stable; only a changed slide starts a transition.
     
  }, [index]);

  useEffect(() => () => {
    x.stop();
    y.stop();
  }, [x, y]);

  function springBack() {
    if (latest.current.reduce) {
      x.set(0);
      y.set(0);
    } else {
      animate(x, 0, spring);
      animate(y, 0, spring);
    }
    setInteracting(false);
  }

  function velocity(g: Gesture) {
    const s = g.samples;
    if (s.length < 2) return { x: 0, y: 0 };
    const last = s[s.length - 1];
    let first = s[0];
    for (const p of s) {
      if (last.t - p.t <= 100) {
        first = p;
        break;
      }
    }
    const dt = last.t - first.t;
    if (dt <= 0 || performance.now() - last.t > 120) return { x: 0, y: 0 };
    return { x: ((last.x - first.x) / dt) * 1000, y: ((last.y - first.y) / dt) * 1000 };
  }

  function clampPan(value: number, horizontal: boolean) {
    const el = rootRef.current;
    const size = horizontal ? el?.clientWidth ?? 0 : el?.clientHeight ?? 0;
    const scale = latest.current.zoom?.scale.get() ?? 1;
    const limit = Math.max(0, (size * (scale - 1)) / 2);
    return Math.max(-limit, Math.min(limit, value));
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest("[data-media-control]")) return;
    const video = target?.closest("video");
    if (video && video.controls) {
      const rect = video.getBoundingClientRect();
      // Leave the native playback controls untouched.
      if (e.clientY > rect.bottom - Math.min(72, rect.height * 0.35) || e.pointerType === "mouse") return;
    }
    e.stopPropagation();

    x.stop();
    if (x.get() !== 0 && !gesture.current && transitioning) {
      // Finish an interrupted navigation animation before accepting another gesture.
      x.set(0);
    }
    setTransitioning(false);
    y.stop();

    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fullscreen && pointers.current.size === 2 && zoom && video === null && !(target && rootRef.current?.querySelector("[data-active-video='true']"))) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), scale: zoom.scale.get() };
      zoom.scale.stop();
      x.set(0);
      y.set(0);
      suppressClick.current = true;
      if (gesture.current) gesture.current.axis = "none";
      return;
    }
    if (pointers.current.size > 1) return;

    suppressClick.current = false;
    gesture.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      axis: "pending",
      samples: [{ x: e.clientX, y: e.clientY, t: performance.now() }],
      baseOffset: 0,
    };
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    if (e.pointerType === "mouse" && e.buttons === 0) {
      finish(e, true);
      return;
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pinch.current && pointers.current.size >= 2 && zoom) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const scale = Math.max(1, Math.min(3, pinch.current.scale * distance / pinch.current.distance));
      zoom.scale.set(scale);
      e.stopPropagation();
      return;
    }

    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    g.samples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (g.samples.length > 12) g.samples.shift();

    if (g.axis === "pending") {
      if (Math.hypot(dx, dy) < 7) return;
      if (zoomed && fullscreen) g.axis = "pan";
      else if (Math.abs(dx) > Math.abs(dy) * 1.15) g.axis = count > 1 ? "x" : "none";
      else if (fullscreen && onDismiss && dy > 0) g.axis = "y";
      else g.axis = "none";
      if (g.axis !== "none") {
        suppressClick.current = true;
        setInteracting(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // The pointer may already have been released.
        }
      }
    }

    if (g.axis === "x") {
      e.stopPropagation();
      x.set(dx);
    } else if (g.axis === "y") {
      e.stopPropagation();
      y.set(Math.max(0, dy));
    } else if (g.axis === "pan" && zoom) {
      const p = g.samples[g.samples.length - 2];
      zoom.x.set(clampPan(zoom.x.get() + e.clientX - (p?.x ?? e.clientX), true));
      zoom.y.set(clampPan(zoom.y.get() + e.clientY - (p?.y ?? e.clientY), false));
    }
  }

  function finish(e: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);

    if (pinch.current && zoom) {
      if (pointers.current.size < 2) {
        const next = zoom.scale.get() >= 1.25;
        pinch.current = null;
        onZoomChange?.(next);
        animateZoom(next);
        if (gesture.current) gesture.current.axis = "none";
      }
      if (pointers.current.size === 0) {
        gesture.current = null;
        setInteracting(false);
      }
      return;
    }

    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    g.samples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    const v = velocity(g);

    if (!cancelled && g.axis === "x") {
      const width = rootRef.current?.clientWidth || 390;
      const delta = swipeDelta(dx, dy, v.x, width);
      if (delta !== 0 && count > 1) {
        pendingStart.current = reduce ? 0 : x.get() + delta * width;
        onStep(delta);
        return;
      }
    } else if (!cancelled && g.axis === "y" && shouldDismiss(dx, dy, v.y)) {
      onDismiss?.();
      springBack();
      return;
    }
    if (g.axis === "x" || g.axis === "y") springBack();
    else {
      // Restore any vertical motion interrupted by this pointer press.
      if (y.get() !== 0 || x.get() !== 0) springBack();
      setInteracting(false);
    }
  }

  function animateZoom(next: boolean) {
    if (!zoom) return;
    const t = reduce ? { duration: 0 } : spring;
    animate(zoom.scale, next ? 1.75 : 1, t);
    animate(zoom.x, 0, t);
    animate(zoom.y, 0, t);
  }

  const showNeighbors = count > 1 && (interacting || transitioning) && !zoomed;
  const prev = (index - 1 + count) % Math.max(1, count);
  const next = (index + 1) % Math.max(1, count);

  return (
    <div
      ref={rootRef}
      data-media-gesture
      onClick={onMediaClick}
      className={`absolute inset-0 touch-pan-y select-none overflow-hidden ${className}`}
      style={{ touchAction: fullscreen ? "none" : "pan-y" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => finish(e, false)}
      onPointerCancel={(e) => finish(e, true)}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse" && !e.currentTarget.hasPointerCapture(e.pointerId)) finish(e, true);
      }}
      onLostPointerCapture={(e) => {
        // Releasing capture after a completed gesture is harmless.
        if (e.target === e.currentTarget && gesture.current?.id === e.pointerId) finish(e, true);
      }}
      onDragStart={(e) => e.preventDefault()}
      onTouchStart={(e) => {
        if (!(e.target instanceof Element && e.target.closest("[data-media-control]"))) e.stopPropagation();
      }}
      onClickCapture={(e) => {
        if (suppressClick.current && e.detail !== 0) {
          e.preventDefault();
          e.stopPropagation();
          suppressClick.current = false;
        }
      }}
    >
      <motion.div className="absolute inset-0 will-change-transform" style={{ x, y, opacity: fullscreen ? dismissOpacity : 1 }}>
        {showNeighbors && (
          <>
            <div className="absolute inset-0" style={{ transform: "translateX(-100%)" }} aria-hidden="true" inert>
              {renderSlide(prev, false)}
            </div>
            <div className="absolute inset-0" style={{ transform: "translateX(100%)" }} aria-hidden="true" inert>
              {renderSlide(next, false)}
            </div>
          </>
        )}
        <div className="absolute inset-0">{renderSlide(index, true)}</div>
      </motion.div>
    </div>
  );
}

export function MediaPagination({
  count,
  index,
  onJump,
  title,
  className = "",
}: {
  count: number;
  index: number;
  onJump: (index: number) => void;
  title: string;
  className?: string;
}) {
  if (count < 2) return null;
  return (
    <div className={`absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center rounded-full bg-black/45 px-1 backdrop-blur-sm ${className}`}>
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          data-media-control
          aria-label={`Show media ${i + 1} of ${count} for ${title}`}
          aria-current={i === index ? "true" : undefined}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onJump(i);
          }}
          className="flex h-6 min-w-4 cursor-pointer items-center justify-center rounded-full px-0.5 focus-visible:outline-2 focus-visible:outline-white"
        >
          <span className={`block h-1.5 rounded-full transition-[width,background-color] duration-200 motion-reduce:transition-none ${i === index ? "w-3.5 bg-white" : "w-1.5 bg-white/55"} `} />
        </button>
      ))}
    </div>
  );
}
