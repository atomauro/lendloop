"use client";

import { ImageOff, Play } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  DETAIL_IMAGE_SIZES,
  optimizedVideo,
  responsiveImage,
  videoPoster,
  type MediaKind,
} from "@/lib/media";
import { LoopLoader } from "./LoopLoader";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export type ContentMedia = { url: string; kind: MediaKind; name?: string };

type Props = {
  item: ContentMedia;
  title: string;
  priority?: boolean;
  sizes?: string;
  width?: number;
  widths?: readonly number[];
  fit?: "cover" | "contain";
  controls?: boolean;
  dark?: boolean;
  thumbnail?: boolean;
  hoverZoom?: boolean;
  onError?: () => void;
};

export function MediaLoading({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  return (
    <span className={`media-loading pointer-events-none absolute inset-0 flex items-center justify-center ${dark ? "media-loading-dark" : "ll-skeleton"}`} aria-hidden="true">
      <LoopLoader size="sm" className={`opacity-60 ${compact ? "scale-75" : ""}`} />
    </span>
  );
}

export function MediaContent(props: Props) {
  return <MediaContentInner key={props.item.kind + ":" + props.item.url} {...props} />;
}

function MediaContentInner(props: Props) {
  const { item, title, dark, thumbnail, onError } = props;
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  function fallback() {
    if (attempt === 0) {
      const optimized = item.kind === "image" ? responsiveImage(item.url) : null;
      const changed = item.kind === "image"
        ? !!optimized && (optimized.src !== item.url || !!optimized.srcSet)
        : optimizedVideo(item.url) !== item.url;
      if (changed) {
        setAttempt(1);
        return;
      }
    }
    setFailed(true);
    onError?.();
  }

  if (failed) {
    return (
      <span role="img" aria-label={item.kind === "video" ? "Video unavailable" : "Photo unavailable"}
        className={`absolute inset-0 flex flex-col items-center justify-center gap-2 ${dark ? "text-white/70" : "bg-panel text-ink-3"}`}>
        <ImageOff className={thumbnail ? "h-4 w-4" : "h-8 w-8"} strokeWidth={1.4} aria-hidden="true" />
        {!thumbnail && <span className="text-xs">{item.kind === "video" ? "This video could not be loaded." : "This photo could not be loaded."}</span>}
      </span>
    );
  }
  if (item.kind === "image") return <MediaImage key={attempt} {...props} original={attempt > 0} fail={fallback} />;
  return <MediaVideo key={attempt} {...props} original={attempt > 0} fail={fallback} name={item.name ?? title} />;
}

function fade(state: string) {
  return state === "loading" ? "opacity-0" : "opacity-100";
}

function MediaImage({
  item, title, priority = false, sizes = DETAIL_IMAGE_SIZES, width, widths, fit = "cover",
  dark = false, thumbnail = false, hoverZoom = false, original, fail,
}: Props & { original: boolean; fail: () => void }) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "cached">("loading");
  const source = original ? { src: item.url } : responsiveImage(item.url, { sizes, width, widths });

  useIsoLayoutEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) setState("cached");
  }, [item.url, source.src]);

  return (
    <span className="absolute inset-0 block overflow-hidden">
      {state === "loading" && <MediaLoading dark={dark} compact={thumbnail} />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={source.src}
        srcSet={source.srcSet}
        sizes={source.sizes}
        alt={thumbnail ? "" : item.name ?? title}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        draggable={false}
        onLoad={() => setState((s) => (s === "loading" ? "ready" : s))}
        onError={fail}
        className={`media-asset absolute inset-0 h-full w-full select-none ${fit === "contain" ? "object-contain" : "object-cover"} ${fade(state)} ${state === "cached" ? "media-cached" : ""} ${hoverZoom ? "group-hover:scale-[1.03]" : ""}`}
      />
    </span>
  );
}

function MediaVideo({
  item, title, priority = false, fit = "contain", controls = false, dark = false,
  thumbnail = false, hoverZoom = false, original, fail,
}: Props & { original: boolean; fail: () => void; name?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(priority || controls);
  const [posterFailed, setPosterFailed] = useState(false);
  const [posterReady, setPosterReady] = useState(false);
  const [frameReady, setFrameReady] = useState(false);
  const [ready, setReady] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const poster = posterFailed ? undefined : videoPoster(item.url, thumbnail ? 250 : 500);
  const src = original ? item.url : optimizedVideo(item.url);

  useEffect(() => {
    if (visible) return;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "200px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!poster) return;
    let alive = true;
    const img = new Image();
    img.onload = () => alive && setPosterReady(true);
    img.onerror = () => alive && setPosterFailed(true);
    img.src = poster;
    return () => { alive = false; };
  }, [poster]);

  useIsoLayoutEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.readyState >= 2) setFrameReady(true);
    if (v.readyState >= 3) setReady(true);
  }, [src, visible]);

  // Catalog and thumbnail previews can use a lightweight still instead of fetching video data.
  const stillOnly = !controls && !!poster;
  const showPoster = posterReady && !!poster;
  const visibleFrame = frameReady || showPoster;
  const loading = stillOnly ? !posterReady : ((!ready && !(showPoster && frameReady)) || buffering);

  return (
    <span ref={containerRef} className={`absolute inset-0 block overflow-hidden ${dark ? "bg-black" : ""}`}>
      {!visibleFrame && <MediaLoading dark={dark} compact={thumbnail} />}
      {showPoster && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={poster}
          alt=""
          aria-hidden="true"
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          className={`media-asset absolute inset-0 h-full w-full opacity-100 ${fit === "contain" ? "object-contain" : "object-cover"}`}
        />
      )}
      {!stillOnly && (
        <video
          ref={videoRef}
          src={visible ? src : undefined}
          poster={poster}
          controls={controls}
          muted={!controls}
          playsInline
          preload="metadata"
          aria-label={item.name ?? `Video of ${title}`}
          onLoadedMetadata={() => {
            // Metadata gives the player its dimensions; reveal native controls so playback can start.
            if (controls) setFrameReady(true);
          }}
          onLoadedData={() => setFrameReady(true)}
          onCanPlay={() => {
            setFrameReady(true);
            setReady(true);
            setBuffering(false);
          }}
          onPlaying={() => {
            setFrameReady(true);
            setReady(true);
            setBuffering(false);
          }}
          onWaiting={() => setBuffering(true)}
          onSuspend={(e) => {
            // With metadata-only preloading, browsers stop fetching until the viewer presses play.
            const v = e.currentTarget;
            if (v.paused && v.readyState >= 1) {
              setFrameReady(true);
              setReady(true);
              setBuffering(false);
            }
          }}
          onError={fail}
          className={`media-asset absolute inset-0 h-full w-full ${fit === "contain" ? "object-contain" : "object-cover"} ${controls ? "bg-black" : ""} ${frameReady ? "opacity-100" : "opacity-0"} ${hoverZoom ? "group-hover:scale-[1.03]" : ""}`}
        />
      )}
      {visibleFrame && loading && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
            <span className="loop-spinner h-5 w-5 rounded-full border-2 border-white/30 border-t-white" />
          </span>
        </span>
      )}
      {!controls && thumbnail && visibleFrame && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
          <Play className="h-4 w-4 fill-white text-white" aria-hidden="true" />
        </span>
      )}
    </span>
  );
}
