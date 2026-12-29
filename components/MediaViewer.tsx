"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Expand,
  ImageOff,
  Play,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

export type ViewerMedia = { url: string; kind: "image" | "video"; name?: string };

const subscribe = () => () => {};

/**
 * Pro media viewer for listing photos and short clips.
 * 16:10 stage, shimmer while loading, graceful fallback, thumbnail strip,
 * arrows, keyboard and swipe navigation, and a fullscreen lightbox with zoom.
 */
export function MediaViewer({
  items,
  title,
  empty,
  className = "",
}: {
  items: ViewerMedia[];
  title: string;
  empty?: ReactNode;
  className?: string;
}) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [lightbox, setLightbox] = useState(false);
  const reduce = useReducedMotion();
  const count = items.length;
  const safeIndex = Math.min(index, Math.max(0, count - 1));
  const current = items[safeIndex];

  const go = useCallback(
    (delta: number) => {
      if (count < 2) return;
      setDirection(delta);
      setIndex((i) => (Math.min(i, count - 1) + delta + count) % count);
    },
    [count],
  );
  const jump = useCallback(
    (next: number) => {
      setDirection(next >= safeIndex ? 1 : -1);
      setIndex(next);
    },
    [safeIndex],
  );

  function onKeyDown(e: ReactKeyboardEvent) {
    if (lightbox) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(1);
    }
  }

  const swipe = useSwipe((delta) => go(delta));

  if (count === 0 || !current) {
    return (
      <div className={`relative aspect-[16/10] overflow-hidden rounded-xl border border-rule bg-panel ${className}`}>
        {empty ?? (
          <p className="flex h-full items-center justify-center text-sm text-ink-3">No photos or videos yet</p>
        )}
      </div>
    );
  }

  return (
    <div
      className={`space-y-2 ${className}`}
      role="region"
      aria-roledescription="carousel"
      aria-label={`Photos and videos of ${title}`}
      onKeyDown={onKeyDown}
    >
      <div
        className="group relative aspect-[16/10] overflow-hidden rounded-xl border border-rule bg-panel"
        {...swipe}
      >
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={current.url}
            custom={direction}
            initial={reduce ? false : { opacity: 0, x: direction * 28, scale: 1.01 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: direction * -28 }}
            transition={{ duration: reduce ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0"
          >
            <StageMedia
              item={current}
              title={title}
              onOpen={current.kind === "image" ? () => setLightbox(true) : undefined}
            />
          </motion.div>
        </AnimatePresence>

        {current.kind === "video" && (
          <span className="media-chip pointer-events-none absolute left-2.5 top-2.5 z-10 !bg-black/60 !text-white">
            <Video className="h-3 w-3" aria-hidden="true" /> Video
          </span>
        )}

        <button
          type="button"
          onClick={() => setLightbox(true)}
          aria-label="Open fullscreen viewer"
          className="absolute right-2.5 top-2.5 z-10 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-white"
        >
          <Expand className="h-4 w-4" aria-hidden="true" />
        </button>

        {count > 1 && (
          <>
            <button type="button" className="gallery-nav left-2 z-10" aria-label="Previous media" onClick={() => go(-1)}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button type="button" className="gallery-nav right-2 z-10" aria-label="Next media" onClick={() => go(1)}>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="media-chip pointer-events-none absolute bottom-2.5 right-2.5 z-10 !bg-black/60 !text-white">
              {safeIndex + 1} / {count}
            </span>
          </>
        )}
      </div>

      {current.name && <p className="truncate px-1 text-xs text-ink-3">{current.name}</p>}

      {count > 1 && (
        <ThumbStrip items={items} index={safeIndex} onSelect={jump} title={title} />
      )}

      <Lightbox
        open={lightbox}
        onClose={() => setLightbox(false)}
        items={items}
        index={safeIndex}
        direction={direction}
        onStep={go}
        onJump={jump}
        title={title}
      />
    </div>
  );
}

function StageMedia({ item, title, onOpen }: { item: ViewerMedia; title: string; onOpen?: () => void }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  if (state === "error") return <MediaFallback kind={item.kind} />;
  if (item.kind === "video") {
    return (
      <>
        {state === "loading" && <div className="ll-skeleton absolute inset-0" aria-hidden="true" />}
        <video
          src={item.url}
          controls
          playsInline
          preload="metadata"
          aria-label={item.name ?? `Video of ${title}`}
          onLoadedMetadata={() => setState("ready")}
          onLoadedData={() => setState("ready")}
          onError={() => setState("error")}
          className="h-full w-full bg-black object-contain"
        />
      </>
    );
  }
  return (
    <>
      {state === "loading" && <div className="ll-skeleton absolute inset-0" aria-hidden="true" />}
      <button
        type="button"
        onClick={onOpen}
        aria-label={`View ${item.name ?? title} fullscreen`}
        className="block h-full w-full cursor-zoom-in"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.url}
          alt={item.name ?? title}
          decoding="async"
          draggable={false}
          onLoad={() => setState("ready")}
          onError={() => setState("error")}
          className={`h-full w-full object-cover transition-opacity duration-300 ${state === "ready" ? "opacity-100" : "opacity-0"}`}
        />
      </button>
    </>
  );
}

function MediaFallback({ kind, dark = false }: { kind: "image" | "video"; dark?: boolean }) {
  return (
    <div
      role="img"
      aria-label={kind === "video" ? "Video unavailable" : "Photo unavailable"}
      className={`flex h-full w-full flex-col items-center justify-center gap-2 ${dark ? "text-white/70" : "bg-panel text-ink-3"}`}
    >
      <ImageOff className="h-8 w-8" strokeWidth={1.5} aria-hidden="true" />
      <p className="text-xs">{kind === "video" ? "This video could not be loaded." : "This photo could not be loaded."}</p>
    </div>
  );
}

function ThumbStrip({
  items,
  index,
  onSelect,
  title,
  dark = false,
}: {
  items: ViewerMedia[];
  index: number;
  onSelect: (i: number) => void;
  title: string;
  dark?: boolean;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-thumb="${index}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [index]);
  return (
    <div ref={listRef} className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label={`Gallery of ${title}`}>
      {items.map((m, i) => {
        const active = i === index;
        return (
          <button
            key={m.url + i}
            data-thumb={i}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={m.name ?? `Media ${i + 1}`}
            onClick={() => onSelect(i)}
            className={`relative h-14 w-20 shrink-0 cursor-pointer overflow-hidden rounded-md border transition ${
              active
                ? "border-acc ring-2 ring-acc/30"
                : dark
                  ? "border-white/20 opacity-70 hover:opacity-100"
                  : "border-rule opacity-80 hover:border-rule-hi hover:opacity-100"
            }`}
          >
            <Thumb item={m} />
          </button>
        );
      })}
    </div>
  );
}

function Thumb({ item }: { item: ViewerMedia }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="flex h-full w-full items-center justify-center bg-panel text-ink-3">
        <ImageOff className="h-4 w-4" aria-hidden="true" />
      </span>
    );
  }
  if (item.kind === "video") {
    return (
      <>
        <video src={item.url} muted playsInline preload="metadata" onError={() => setFailed(true)} className="h-full w-full object-cover" />
        <span className="absolute inset-0 flex items-center justify-center bg-black/25">
          <Play className="h-4 w-4 fill-white text-white" aria-hidden="true" />
        </span>
      </>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={item.url} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} className="h-full w-full object-cover" />
  );
}

function Lightbox({
  open,
  onClose,
  items,
  index,
  direction,
  onStep,
  onJump,
  title,
}: {
  open: boolean;
  onClose: () => void;
  items: ViewerMedia[];
  index: number;
  direction: number;
  onStep: (delta: number) => void;
  onJump: (i: number) => void;
  title: string;
}) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const reduce = useReducedMotion();
  const labelId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [zoom, setZoom] = useState(false);
  const current = items[index];
  const count = items.length;
  const swipe = useSwipe((delta) => onStep(delta));

  // Reset zoom whenever the visible item changes.
  const [zoomFor, setZoomFor] = useState(index);
  if (zoomFor !== index) {
    setZoomFor(index);
    setZoom(false);
  }

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus({ preventScroll: true });
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopPropagation();
        onStep(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        e.stopPropagation();
        onStep(1);
      } else if (e.key === "Tab") {
        // Keep focus inside the lightbox.
        const root = closeRef.current?.closest<HTMLElement>("[data-media-lightbox]");
        if (!root) return;
        const items = Array.from(root.querySelectorAll<HTMLElement>("button, video, a[href]")).filter(
          (el) => el.getClientRects().length > 0,
        );
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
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
    // Capture phase so a parent dialog does not also react to Escape or arrows.
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      setZoom(false);
      if (previous && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open, onClose, onStep]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && current && (
        <motion.div
          key="media-lightbox"
          data-media-lightbox
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelId}
          className="fixed inset-0 z-[130] flex flex-col bg-black/92 text-white backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.22 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p id={labelId} className="truncate text-sm font-semibold">{title}</p>
              <p className="truncate text-xs text-white/60">{current.name ?? (current.kind === "video" ? "Video" : "Photo")}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="mono rounded-full bg-white/10 px-2.5 py-1 text-xs tabular-nums" aria-live="polite">
                {index + 1} / {count}
              </span>
              {current.kind === "image" && (
                <button
                  type="button"
                  onClick={() => setZoom((z) => !z)}
                  aria-pressed={zoom}
                  aria-label={zoom ? "Zoom out to 1x" : "Zoom in to 1.75x"}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-xs font-semibold transition hover:bg-white/20"
                >
                  {zoom ? <ZoomOut className="h-4 w-4" aria-hidden="true" /> : <ZoomIn className="h-4 w-4" aria-hidden="true" />}
                  {zoom ? "1.75x" : "1x"}
                </button>
              )}
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Close fullscreen viewer"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-white/10 transition hover:bg-white/20"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-2 sm:px-14"
            {...swipe}
            onClick={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={current.url}
                initial={reduce ? false : { opacity: 0, x: direction * 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, x: direction * -40 }}
                transition={{ duration: reduce ? 0 : 0.25, ease: [0.22, 1, 0.36, 1] }}
                className="flex h-full w-full items-center justify-center overflow-auto"
              >
                <LightboxMedia item={current} title={title} zoom={zoom} onToggleZoom={() => setZoom((z) => !z)} />
              </motion.div>
            </AnimatePresence>
            {count > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous media"
                  onClick={() => onStep(-1)}
                  className="absolute left-2 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 sm:left-4"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Next media"
                  onClick={() => onStep(1)}
                  className="absolute right-2 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 sm:right-4"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </>
            )}
          </div>

          {count > 1 && (
            <div className="flex justify-center px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
              <ThumbStrip items={items} index={index} onSelect={onJump} title={title} dark />
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function LightboxMedia({
  item,
  title,
  zoom,
  onToggleZoom,
}: {
  item: ViewerMedia;
  title: string;
  zoom: boolean;
  onToggleZoom: () => void;
}) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const reduce = useReducedMotion();
  if (state === "error") return <MediaFallback kind={item.kind} dark />;
  if (item.kind === "video") {
    return (
      <video
        src={item.url}
        controls
        playsInline
        preload="metadata"
        aria-label={item.name ?? `Video of ${title}`}
        onLoadedMetadata={() => setState("ready")}
        onError={() => setState("error")}
        className="max-h-full max-w-full rounded-lg bg-black"
      />
    );
  }
  return (
    <>
      {state === "loading" && <div className="ll-skeleton absolute inset-8 rounded-lg opacity-40" aria-hidden="true" />}
      <motion.img
        src={item.url}
        alt={item.name ?? title}
        draggable={false}
        onLoad={() => setState("ready")}
        onError={() => setState("error")}
        onClick={onToggleZoom}
        animate={{ scale: zoom ? 1.75 : 1 }}
        transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 30 }}
        className={`max-h-full max-w-full select-none rounded-lg object-contain ${zoom ? "cursor-zoom-out" : "cursor-zoom-in"} ${
          state === "ready" ? "opacity-100" : "opacity-0"
        }`}
      />
    </>
  );
}

/** Horizontal swipe detection that ignores gestures starting on native video controls. */
function useSwipe(onSwipe: (delta: 1 | -1) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.pointerType === "mouse") return;
      if (e.target instanceof Element && e.target.closest("video")) {
        start.current = null;
        return;
      }
      start.current = { x: e.clientX, y: e.clientY };
      // Keep a parent bottom-sheet drag from hijacking the swipe.
      e.stopPropagation();
    },
    onPointerUp: (e: ReactPointerEvent) => {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) onSwipe(dx < 0 ? 1 : -1);
    },
    onPointerCancel: () => {
      start.current = null;
    },
    style: { touchAction: "pan-y" as const },
  };
}
