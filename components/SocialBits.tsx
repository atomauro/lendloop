"use client";

import { useMutation } from "convex/react";
import { motion, useReducedMotion } from "framer-motion";
import { Heart, Star } from "lucide-react";
import { useState } from "react";
import { sileo } from "sileo";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/constants";

export function LikeButton({
  toolId,
  toolName,
  liked,
  count,
  floating = false,
}: {
  toolId: Id<"tools">;
  toolName: string;
  liked: boolean;
  count: number;
  floating?: boolean;
}) {
  const toggle = useMutation(api.social.toggleLike);
  const reduce = useReducedMotion();
  const [busy, setBusy] = useState(false);

  async function onClick(e: React.MouseEvent) {
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    try {
      const res = await toggle({ toolId });
      if (res.liked) sileo.success({ title: "Saved", description: `${toolName} is in your saved tools.`, duration: 2200 });
      else sileo.info({ title: "Removed from saved", description: toolName, duration: 2200 });
    } catch (err) {
      sileo.error({ title: "Could not update saved tools", description: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-pressed={liked}
      aria-label={liked ? `Remove ${toolName} from saved` : `Save ${toolName}`}
      whileTap={reduce ? undefined : { scale: 0.88 }}
      className={`like-button ${floating ? "like-button-floating" : ""} ${liked ? "is-liked" : ""}`}
    >
      <motion.span
        key={liked ? "on" : "off"}
        initial={reduce ? false : { scale: 0.6 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 600, damping: 18 }}
        className="inline-flex"
      >
        <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} aria-hidden="true" />
      </motion.span>
      <span className="mono text-[0.72rem] tabular-nums">{count}</span>
    </motion.button>
  );
}

export function RatingBadge({ avg, count, className = "" }: { avg: number | null; count: number; className?: string }) {
  if (!count || avg === null) return null;
  return (
    <span className={`rating-badge ${className}`} aria-label={`Rated ${avg.toFixed(1)} out of 5 from ${count} review${count === 1 ? "" : "s"}`}>
      <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
      <span className="tabular-nums">{avg.toFixed(1)}</span>
      <span className="text-ink-3">({count})</span>
    </span>
  );
}

export function Stars({ value, className = "h-4 w-4" }: { value: number; className?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-star" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`${className} ${n <= Math.round(value) ? "fill-current" : "opacity-30"}`} aria-hidden="true" />
      ))}
    </span>
  );
}
