"use client";

import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { ArrowLeft, ChevronLeft, ChevronRight, Expand, Video, X, ZoomIn, ZoomOut } from "lucide-react";
import {
  useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  DETAIL_IMAGE_SIZES, FULLSCREEN_IMAGE_SIZES, THUMB_IMAGE_SIZES,
  adjacentIndices, responsiveImage,
} from "@/lib/media";
import { MediaCarousel, MediaPagination, type ZoomTransform } from "./MediaCarousel";
import { MediaContent, type ContentMedia } from "./MediaContent";

export type ViewerMedia = ContentMedia;

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;
const FULLSCREEN_WIDTHS = [960, 1280, 1920] as const;

/** Responsive listing gallery with touch navigation and a fullscreen lightbox. */
export function MediaViewer({
  items, title, empty, className = "",
}: {
  items: ViewerMedia[];
  title: string;
  empty?: ReactNode;
  className?: string;
}) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [lightbox, setLightbox] = useState(false);
  const count = items.length;
  const safeIndex = Math.min(index, Math.max(0, count - 1));
  const current = items[safeIndex];

  const go = useCallback((delta: number) => {
    if (count < 2) return;
    setDirection(delta);
    setIndex((i) => (Math.min(i, count - 1) + delta + count) % count);
  }, [count]);

  const jump = useCallback((next: number) => {
    if (next === safeIndex) return;
    setDirection(next > safeIndex ? 1 : -1);
    setIndex(next);
  }, [safeIndex]);

  const closeLightbox = useCallback(() => setLightbox(false), []);

  // Match the responsive source so the preloaded image is reused by the visible slide.
  useEffect(() => {
    if (count < 2) return;
    const preloads: HTMLImageElement[] = [];
    for (const i of adjacentIndices(safeIndex, count)) {
      const item = items[i];
      if (!item || item.kind !== "image") continue;
      const source = responsiveImage(item.url, lightbox
        ? { width: 1280, widths: FULLSCREEN_WIDTHS, sizes: FULLSCREEN_IMAGE_SIZES }
        : { sizes: DETAIL_IMAGE_SIZES });
      const image = new Image();
      image.decoding = "async";
      image.fetchPriority = "low";
      if (source.sizes) image.sizes = source.sizes;
      if (source.srcSet) image.srcset = source.srcSet;
      image.src = source.src;
      preloads.push(image);
    }
    return () => {
      for (const image of preloads) {
        image.onload = null;
        image.onerror = null;
      }
    };
  }, [items, safeIndex, count, lightbox]);

  function onKeyDown(e: ReactKeyboardEvent) {
    if (lightbox) return;
    if (e.target instanceof HTMLVideoElement) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(1);
    }
  }

  if (count === 0 || !current) {
    return (
      <div className={`relative aspect-[16/10] overflow-hidden rounded-xl border border-rule bg-panel ${className}`}>
        {empty ?? <p className="flex h-full items-center justify-center text-sm text-ink-3">No photos or videos yet</p>}
      </div>
    );
  }

  return (
    <div className={`space-y-2 ${className}`} role="region" aria-roledescription="carousel"
      aria-label={`Photos and videos of ${title}`} onKeyDown={onKeyDown}>
      <div className="group relative aspect-[16/10] touch-pan-y overflow-hidden rounded-xl border border-rule bg-panel">
        <MediaCarousel
          count={count}
          index={safeIndex}
          direction={direction}
          onStep={go}
          renderSlide={(i, active) => {
            const item = items[i];
            if (!item) return null;
            if (item.kind === "video") {
              return <MediaContent item={item} title={title} priority={active} fit="contain" controls={active} dark
                {...(!active ? { width: 250 } : {})} />;
            }
            return (
              <button type="button" onClick={() => setLightbox(true)}
                aria-label={`View ${item.name ?? title} fullscreen`}
                className="absolute inset-0 block h-full w-full cursor-zoom-in">
                <MediaContent item={item} title={title} priority={active} sizes={DETAIL_IMAGE_SIZES} />
              </button>
            );
          }}
        />

        {current.kind === "video" && (
          <span className="media-chip pointer-events-none absolute left-2.5 top-2.5 z-10 !bg-black/60 !text-white">
            <Video className="h-3 w-3" aria-hidden="true" /> Video
          </span>
        )}

        <button type="button" data-media-control onClick={() => setLightbox(true)} aria-label="Open fullscreen viewer"
          className="absolute right-2.5 top-2.5 z-10 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-white">
          <Expand className="h-4 w-4" aria-hidden="true" />
        </button>

        {count > 1 && (
          <>
            <button type="button" data-media-control className="gallery-nav left-2 z-10 max-sm:hidden" aria-label="Previous media" onClick={() => go(-1)}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button type="button" data-media-control className="gallery-nav right-2 z-10 max-sm:hidden" aria-label="Next media" onClick={() => go(1)}>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <MediaPagination count={count} index={safeIndex} onJump={jump} title={title}
              className={current.kind === "video" ? "bottom-auto top-2.5" : ""} />
            <span className={`media-chip pointer-events-none absolute right-2.5 z-10 tabular-nums !bg-black/60 !text-white ${current.kind === "video" ? "top-11" : "bottom-2.5"}`} aria-live="polite">
              {safeIndex + 1} / {count}
            </span>
          </>
        )}
      </div>

      {current.name && <p className="truncate px-1 text-xs text-ink-3">{current.name}</p>}

      {count > 1 && <ThumbStrip items={items} index={safeIndex} onSelect={jump} title={title} />}

      <Lightbox open={lightbox} onClose={closeLightbox} items={items} index={safeIndex}
        direction={direction} onStep={go} onJump={jump} title={title} />
    </div>
  );
}

function ThumbStrip({ items, index, onSelect, title, dark = false }: {
  items: ViewerMedia[];
  index: number;
  onSelect: (i: number) => void;
  title: string;
  dark?: boolean;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const list = listRef.current;
    const el = list?.querySelector<HTMLElement>(`[data-thumb="${index}"]`);
    if (!list || !el) return;
    // Scroll only the thumbnail strip, never the surrounding page.
    const left = el.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft || left + el.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollTo({ left: left - (list.clientWidth - el.offsetWidth) / 2, behavior: reduce ? "auto" : "smooth" });
    }
  }, [index, reduce]);

  return (
    <div ref={listRef} className="relative flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label={`Gallery of ${title}`}>
      {items.map((m, i) => {
        const active = i === index;
        return (
          <button key={m.url + i} data-thumb={i} type="button" role="tab" aria-selected={active}
            aria-label={m.name ?? `Media ${i + 1}`} onClick={() => onSelect(i)}
            className={`relative aspect-[4/3] w-20 shrink-0 cursor-pointer overflow-hidden rounded-md border transition ${
              active ? "border-acc ring-2 ring-acc/30" : dark ? "border-white/20 opacity-70 hover:opacity-100" : "border-rule opacity-80 hover:border-rule-hi hover:opacity-100"
            }`}>
            <MediaContent item={m} title={title} thumbnail sizes={THUMB_IMAGE_SIZES} width={250} widths={[250]} dark={dark} />
          </button>
        );
      })}
    </div>
  );
}

type LightboxProps = {
  open: boolean;
  onClose: () => void;
  items: ViewerMedia[];
  index: number;
  direction: number;
  onStep: (delta: number) => void;
  onJump: (i: number) => void;
  title: string;
};

function Lightbox(props: LightboxProps) {
  const { open, onClose, items, index, onStep } = props;
  const mounted = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const reduce = useReducedMotion();
  const labelId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const mobileBack = closeRef.current
      ?.closest<HTMLElement>("[data-media-lightbox]")
      ?.querySelector<HTMLButtonElement>("[data-media-back]");
    const target = mobileBack && mobileBack.getClientRects().length > 0 ? mobileBack : closeRef.current;
    target?.focus({ preventScroll: true });
    return () => {
      if (previous && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        if (e.target instanceof HTMLVideoElement) return;
        e.preventDefault();
        e.stopPropagation();
        onStep(e.key === "ArrowLeft" ? -1 : 1);
      } else if (e.key === "Tab") {
        const root = closeRef.current?.closest<HTMLElement>("[data-media-lightbox]");
        if (!root) return;
        const focusable = Array.from(root.querySelectorAll<HTMLElement>("button, video, a[href]")).filter(
          (el) => el.getClientRects().length > 0 && !el.closest("[inert]"),
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
        e.stopPropagation();
      }
    }
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, onClose, onStep]);

  if (!mounted || !items[index]) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="media-lightbox"
          data-media-lightbox
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelId}
          className="fixed inset-0 z-[130] flex flex-col overscroll-contain bg-black/92 text-white backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.22 }}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <LightboxBody {...props} labelId={labelId} closeRef={closeRef} />
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function LightboxBody({
  onClose, items, index, direction, onStep, onJump, title, labelId, closeRef,
}: LightboxProps & {
  labelId: string;
  closeRef: RefObject<HTMLButtonElement | null>;
}) {
  const reduce = useReducedMotion();
  const [zoom, setZoom] = useState(false);
  const [zoomFor, setZoomFor] = useState(index);
  const scale = useMotionValue(1);
  const panX = useMotionValue(0);
  const panY = useMotionValue(0);
  const transform = useMemo<ZoomTransform>(() => ({ scale, x: panX, y: panY }), [scale, panX, panY]);
  const lastTap = useRef(0);
  const lastPointer = useRef("mouse");
  const current = items[index];
  const count = items.length;

  if (zoomFor !== index) {
    setZoomFor(index);
    setZoom(false);
  }

  const changeZoom = useCallback((next: boolean) => {
    setZoom(next);
    const transition = reduce ? { duration: 0 } : { type: "spring" as const, stiffness: 300, damping: 32 };
    animate(scale, next ? 1.75 : 1, transition);
    animate(panX, 0, transition);
    animate(panY, 0, transition);
  }, [reduce, scale, panX, panY]);

  if (!current) return null;

  return (
    <>
      <div className="relative z-10 flex items-center justify-between gap-3 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
        <button type="button" data-media-back onClick={onClose} aria-label="Back from fullscreen viewer"
          className="inline-flex min-h-[40px] shrink-0 cursor-pointer touch-manipulation items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 text-sm font-semibold text-white transition hover:bg-white/20 active:scale-[0.97] motion-reduce:active:scale-100 md:hidden">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
        </button>
        <div className="min-w-0 flex-1">
          <p id={labelId} className="truncate text-sm font-semibold">{title}</p>
          <p className="truncate text-xs text-white/60">{current.name ?? (current.kind === "video" ? "Video" : "Photo")}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="mono rounded-full bg-white/10 px-2.5 py-1 text-xs tabular-nums" aria-live="polite">{index + 1} / {count}</span>
          {current.kind === "image" && (
            <button type="button" onClick={() => changeZoom(!zoom)} aria-pressed={zoom}
              aria-label={zoom ? "Zoom out to 1x" : "Zoom in to 1.75x"}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-xs font-semibold transition hover:bg-white/20">
              {zoom ? <ZoomOut className="h-4 w-4" aria-hidden="true" /> : <ZoomIn className="h-4 w-4" aria-hidden="true" />}
              {zoom ? "1.75x" : "1x"}
            </button>
          )}
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close fullscreen viewer"
            className="hidden md:inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-white/10 transition hover:bg-white/20">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden sm:px-14">
        <div className="absolute inset-0 sm:inset-x-14">
          <MediaCarousel
            count={count}
            index={index}
            direction={direction}
            onStep={onStep}
            fullscreen
            zoomed={zoom}
            zoom={transform}
            onZoomChange={changeZoom}
            onDismiss={onClose}
            onMediaClick={(e) => {
              if (current.kind !== "image") return;
              const native = e.nativeEvent as PointerEvent;
              if (!native.pointerType || native.pointerType === "mouse") {
                if (!lastPointer.current || lastPointer.current === "mouse") {
                  changeZoom(!zoom);
                  return;
                }
              }
              const now = performance.now();
              if (now - lastTap.current < 320) {
                lastTap.current = 0;
                changeZoom(!zoom);
              } else {
                lastTap.current = now;
              }
            }}
            renderSlide={(i, active) => {
              const item = items[i];
              if (!item) return null;
              if (item.kind === "video") {
                return (
                  <div className="absolute inset-0 flex items-center justify-center [container-type:size]" data-active-video={active ? "true" : undefined}>
                    <div className="relative aspect-[16/10] w-[min(100cqw,calc(100cqh*1.6))] overflow-hidden">
                      <MediaContent item={item} title={title} fit="contain" controls={active} dark priority={active} />
                    </div>
                  </div>
                );
              }
              return (
                <motion.div
                  className={`absolute inset-0 flex items-center justify-center [container-type:size] ${active && zoom ? "cursor-zoom-out" : "cursor-zoom-in"}`}
                  style={active ? { scale, x: panX, y: panY } : undefined}
                  onPointerDown={(e) => { lastPointer.current = e.pointerType; }}
                >
                  <div className="relative h-full w-full overflow-hidden">
                    <MediaContent item={item} title={title} fit="contain" dark priority={active}
                      sizes={FULLSCREEN_IMAGE_SIZES} width={1280} widths={FULLSCREEN_WIDTHS} />
                  </div>
                </motion.div>
              );
            }}
          />
        </div>

        {count > 1 && (
          <>
            <button type="button" aria-label="Previous media" onClick={() => onStep(-1)}
              className="absolute left-2 top-1/2 z-10 inline-flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25 sm:left-4">
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button type="button" aria-label="Next media" onClick={() => onStep(1)}
              className="absolute right-2 top-1/2 z-10 inline-flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25 sm:right-4">
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {count > 1 && (
        <div className="relative z-10 flex flex-col items-center gap-3 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          <div className="relative h-6 w-full">
            <MediaPagination count={count} index={index} onJump={onJump} title={title} className="!bottom-0" />
          </div>
          <ThumbStrip items={items} index={index} onSelect={onJump} title={title} dark />
        </div>
      )}
      {count === 1 && <div className="h-[max(0.75rem,env(safe-area-inset-bottom))]" />}
    </>
  );
}
