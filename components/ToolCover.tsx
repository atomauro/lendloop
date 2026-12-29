"use client";

import { Play, Images } from "lucide-react";
import { useState } from "react";
import { CategoryIcon } from "./CategoryIcon";

export type MediaView = { storageId?: string; url: string; kind: "image" | "video"; name?: string };

/** 16:10 catalog cover: first photo, a muted video preview, or a themed category placeholder. */
export function ToolCover({
  media,
  category,
  name,
  className = "",
}: {
  media: MediaView[] | undefined;
  category: string;
  name: string;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const cover = media?.find((m) => m.url !== failed) ?? null;
  const extra = (media?.length ?? 0) - 1;
  const hasVideo = media?.some((m) => m.kind === "video") ?? false;

  return (
    <div className={`tool-cover relative aspect-[16/10] w-full overflow-hidden ${className}`}>
      {cover ? (
        cover.kind === "video" ? (
          <video
            src={cover.url}
            muted
            playsInline
            preload="metadata"
            aria-label={cover.name ?? `Video of ${name}`}
            onError={() => setFailed(cover.url)}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cover.url}
            alt={cover.name ?? name}
            loading="lazy"
            decoding="async"
            onError={() => setFailed(cover.url)}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        )
      ) : (
        <div className="tool-cover-placeholder flex h-full w-full items-center justify-center" aria-hidden="true">
          <CategoryIcon category={category} className="h-14 w-14 text-ink-3" strokeWidth={1.4} />
        </div>
      )}
      {cover?.kind === "video" && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
            <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
          </span>
        </span>
      )}
      {(extra > 0 || hasVideo) && (
        <span className="pointer-events-none absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
          {hasVideo && cover?.kind !== "video" && (
            <span className="media-chip">
              <Play className="h-3 w-3 fill-current" aria-hidden="true" /> Video
            </span>
          )}
          {extra > 0 && (
            <span className="media-chip">
              <Images className="h-3 w-3" aria-hidden="true" /> {media!.length}
            </span>
          )}
        </span>
      )}
    </div>
  );
}
