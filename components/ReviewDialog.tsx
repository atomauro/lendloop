"use client";

import { useMutation } from "convex/react";
import { motion, useReducedMotion } from "framer-motion";
import { Star } from "lucide-react";
import { useRef, useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/constants";
import { Dialog } from "./Dialog";
import { notifyPromise, notifyWarning } from "./feedback";
import { Button, inputClass } from "./ui";

const LABELS = ["", "Not great", "It was okay", "Good", "Really good", "Excellent"];

export function ReviewDialog({
  open,
  requestId,
  toolName,
  onDone,
}: {
  open: boolean;
  requestId: Id<"requests">;
  toolName: string;
  onDone: () => void;
}) {
  const submit = useMutation(api.social.submitReview);
  const reduce = useReducedMotion();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const shown = hover || rating;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    if (rating < 1) {
      notifyWarning("Pick a rating", "Tap a star from 1 to 5.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await notifyPromise(() => submit({ requestId, rating, comment }), {
        loading: "Sending review",
        success: "Thanks for the review",
        error: "Could not send review",
        successDescription: `Your ${rating}-star review of ${toolName} is now public.`,
      });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog
      mobileBack
      open={open}
      onClose={onDone}
      busy={busy}
      size="sm"
      title={`Rate ${toolName}`}
      description="Only borrowers who returned the tool can leave a review."
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="flex flex-col items-center gap-2 rounded-xl border border-rule bg-panel py-5">
          <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <motion.button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n === 1 ? "" : "s"}`}
                onMouseEnter={() => setHover(n)}
                onMouseLeave={() => setHover(0)}
                onFocus={() => setHover(n)}
                onBlur={() => setHover(0)}
                onClick={() => setRating(n)}
                whileHover={reduce ? undefined : { scale: 1.15, rotate: -6 }}
                whileTap={reduce ? undefined : { scale: 0.9 }}
                transition={{ type: "spring", stiffness: 500, damping: 18 }}
                className="cursor-pointer rounded-md p-1 text-star focus-visible:outline-2"
                data-autofocus={n === 1 ? "true" : undefined}
              >
                <Star className={`h-8 w-8 ${n <= shown ? "fill-current" : "opacity-30"}`} aria-hidden="true" />
              </motion.button>
            ))}
          </div>
          <p className="mono h-4 text-[0.7rem] uppercase tracking-[0.12em] text-ink-3">{LABELS[shown]}</p>
        </div>
        <label className="label block text-ink-3">
          Review (optional)
          <textarea
            rows={3}
            maxLength={600}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="How did it work for your project?"
            className={inputClass}
          />
        </label>
        {error && (
          <p role="alert" className="rounded-lg border border-bad-border bg-bad-bg px-3 py-2 text-sm text-bad">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-rule pt-4">
          <Button variant="secondary" onClick={onDone} disabled={busy}>
            Not now
          </Button>
          <Button type="submit" loading={busy}>
            Send review
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
