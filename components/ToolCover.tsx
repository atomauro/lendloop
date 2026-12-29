"use client";

import { Play } from "lucide-react";
import { useState } from "react";
import { CARD_IMAGE_SIZES } from "@/lib/media";
import { CategoryIcon } from "./CategoryIcon";
import { MediaCarousel, MediaPagination } from "./MediaCarousel";
import { MediaContent } from "./MediaContent";

export type MediaView = { storageId?: string; url: string; kind: "image" | "video"; name?: string };

/** 16:10 catalog cover with swipeable media and a category fallback. */
export function ToolCover({
  media, category, name, className = "", priority = false,
}: {
  media: MediaView[] | undefined;
  category: string;
  name: string;
  className?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const items = (media ?? []).filter((m) => !failed.includes(m.url));
  const count = items.length;
  const safeIndex = Math.min(index, Math.max(0, count - 1));

  return (
    <div className={`tool-cover relative aspect-[16/10] w-full touch-pan-y overflow-hidden ${className}`}>
      {count > 0 ? (
        <MediaCarousel
          count={count}
          index={safeIndex}
          direction={direction}
          onStep={(delta) => {
            setDirection(delta);
            setIndex((i) => (Math.min(i, count - 1) + delta + count) % count);
          }}
          renderSlide={(i, active) => {
            const item = items[i];
            if (!item) return null;
            return (
              <>
                <MediaContent
                  item={item}
                  title={name}
                  priority={priority && active}
                  sizes={CARD_IMAGE_SIZES}
                  hoverZoom
                  onError={() => setFailed((prev) => prev.includes(item.url) ? prev : [...prev, item.url])}
                />
                {item.kind === "video" && (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                      <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
                    </span>
                  </span>
                )}
              </>
            );
          }}
        />
      ) : (
        <div className="tool-cover-placeholder flex h-full w-full items-center justify-center" aria-hidden="true">
          <CategoryIcon category={category} className="h-14 w-14 text-ink-3" strokeWidth={1.4} />
        </div>
      )}
      {count > 1 && (
        <>
          <MediaPagination
            count={count}
            index={safeIndex}
            title={name}
            onJump={(next) => {
              if (next === safeIndex) return;
              setDirection(next > safeIndex ? 1 : -1);
              setIndex(next);
            }}
          />
          <span className="media-chip pointer-events-none absolute bottom-2.5 right-2.5 z-10 tabular-nums">
            {safeIndex + 1} / {count}
          </span>
        </>
      )}
    </div>
  );
}
