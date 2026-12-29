"use client";

import { useQuery } from "convex/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, MapPin, ShieldCheck, Star } from "lucide-react";
import Link from "next/link";
import {
  Component, useCallback, useEffect, useId, useLayoutEffect, useRef, useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { wikimediaThumbnail } from "@/lib/media";
import { TrustedSeal } from "./VerifiedBadge";

export type ProfileSource =
  | { kind: "tool"; id: Id<"tools"> }
  | { kind: "comment"; id: Id<"toolComments"> }
  | { kind: "review"; id: Id<"toolReviews"> }
  | { kind: "request"; id: Id<"requests">; person: "lender" | "borrower" };

class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) return <p className="text-xs text-ink-3">This profile is unavailable right now.</p>;
    return this.props.children;
  }
}

export function UserAvatar({ name, url, className = "" }: { name: string; url?: string | null; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((p) => p[0] ?? "").join("").toUpperCase() || "N";
  return (
    <span aria-hidden="true" className={`user-avatar inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-rule bg-panel font-semibold text-ink-2 ${className}`}>
      {url && failed !== url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" decoding="async" onError={() => setFailed(url)} className="h-full w-full object-cover" />
      ) : initials}
    </span>
  );
}

function ProfileContent({ source, onClose }: { source: ProfileSource; onClose: () => void }) {
  const profile = useQuery(api.users.getPublicProfileSummary, { source });
  if (profile === undefined) {
    return (
      <div className="space-y-3" role="status" aria-label="Loading profile">
        <div className="flex items-center gap-3">
          <div className="ll-skeleton h-10 w-10 !rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="ll-skeleton h-3 w-28" />
            <div className="ll-skeleton h-2.5 w-20" />
          </div>
        </div>
        <div className="ll-skeleton h-12 w-full" />
      </div>
    );
  }
  if (!profile) return <p className="text-xs text-ink-3">This profile is unavailable.</p>;

  const since = new Date(profile.memberSince).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <UserAvatar name={profile.name} url={profile.avatarUrl} className="h-10 w-10 text-sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{profile.name}</p>
          {profile.location && (
            <p className="flex items-center gap-1 truncate text-[0.7rem] text-ink-3">
              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />{profile.location}
            </p>
          )}
          <p className="mono text-[0.65rem] text-ink-3">Member since {since}</p>
        </div>
      </div>

      {(profile.trustedLender || profile.kycVerified) && (
        <div className="flex flex-wrap gap-1.5">
          {profile.trustedLender && (
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 text-[0.66rem] font-medium text-ink">
              <TrustedSeal size={13} /> Trusted Lender
            </span>
          )}
          {profile.kycVerified && (
            <span className="inline-flex items-center gap-1 rounded-full border border-good-border bg-good-bg px-2 py-0.5 text-[0.66rem] font-medium text-good">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" /> KYC Verified
            </span>
          )}
        </div>
      )}

      <dl className="grid grid-cols-3 divide-x divide-rule rounded-lg border border-rule bg-panel py-2 text-center">
        <div className="px-1">
          <dt className="text-[0.64rem] text-ink-3">Listings</dt>
          <dd className="mono mt-0.5 text-sm font-semibold tabular-nums text-ink">{profile.listings}</dd>
        </div>
        <div className="px-1">
          <dt className="text-[0.64rem] text-ink-3">Loans</dt>
          <dd className="mono mt-0.5 text-sm font-semibold tabular-nums text-ink">{profile.completedLoans}</dd>
        </div>
        <div className="px-1">
          <dt className="text-[0.64rem] text-ink-3">Rating</dt>
          <dd className="mono mt-0.5 flex items-center justify-center gap-0.5 text-sm font-semibold tabular-nums text-ink">
            {profile.rating !== null ? (
              <>
                <Star className="h-3 w-3 fill-current text-star" aria-hidden="true" />
                {profile.rating.toFixed(1)}
                <span className="ml-0.5 text-[0.62rem] font-normal text-ink-3">({profile.reviewCount})</span>
              </>
            ) : <span className="text-[0.65rem] font-normal leading-5 text-ink-2">New neighbor</span>}
          </dd>
        </div>
      </dl>

      {profile.recentTool && (
        <div className="flex items-center gap-2.5">
          {profile.recentTool.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={wikimediaThumbnail(profile.recentTool.imageUrl, 250)}
              alt=""
              loading="lazy"
              decoding="async"
              width={48}
              height={36}
              className="aspect-[4/3] w-12 shrink-0 rounded-md bg-panel object-cover"
            />
          )}
          <div className="min-w-0">
            <p className="text-[0.64rem] text-ink-3">Most recent listing</p>
            <p className="truncate text-xs font-medium text-ink">{profile.recentTool.name}</p>
          </div>
        </div>
      )}

      {profile.adminUserId && (
        <Link
          href={"/admin/users/" + profile.adminUserId}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="flex items-center justify-between border-t border-rule pt-2.5 text-xs font-medium text-acc hover:underline"
        >
          View in Admin <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

export function UserPreviewCard({
  source,
  name,
  children,
  className = "",
}: {
  source: ProfileSource;
  name: string;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number; width: number; above: boolean; bottomSheet: boolean } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerKind = useRef("");
  const id = useId();
  const reduce = useReducedMotion();

  const clearTimers = useCallback(() => {
    if (openTimer.current) clearTimeout(openTimer.current);
    if (closeTimer.current) clearTimeout(closeTimer.current);
    openTimer.current = null;
    closeTimer.current = null;
  }, []);

  const close = useCallback(() => {
    clearTimers();
    setOpen(false);
  }, [clearTimers]);

  const scheduleClose = useCallback(() => {
    clearTimers();
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  }, [clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  const place = useCallback(() => {
    const el = trigger.current;
    if (!el) return;
    const margin = 10;
    const gap = 8;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const width = Math.min(280, vw - margin * 2);
    const rect = el.getBoundingClientRect();
    const height = card.current?.offsetHeight || 220;
    const bottomSheet = vw < 640 && !window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    if (bottomSheet) {
      setPosition({ left: (vw - width) / 2, top: Math.max(margin, vh - height - 16), width, above: false, bottomSheet: true });
      return;
    }
    const below = vh - rect.bottom - gap - margin;
    const aboveSpace = rect.top - gap - margin;
    const above = below < height && (aboveSpace > below || aboveSpace >= height);
    const desired = above ? rect.top - height - gap : rect.bottom + gap;
    const top = Math.max(margin, Math.min(desired, vh - height - margin));
    const left = Math.max(margin, Math.min(rect.left, vw - width - margin));
    setPosition({ left, top, width, above, bottomSheet: false });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
    if (card.current) observer?.observe(card.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const announce = () => close();
    window.addEventListener("lendloop:profile-open", announce);

    function outside(e: PointerEvent) {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (trigger.current?.contains(target) || card.current?.contains(target)) return;
      close();
    }
    function key(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const restore = card.current?.contains(document.activeElement);
      close();
      if (restore) trigger.current?.focus({ preventScroll: true });
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("lendloop:profile-open", announce);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", key, true);
    };
  }, [open, close]);

  function show() {
    clearTimers();
    window.dispatchEvent(new Event("lendloop:profile-open"));
    place();
    setOpen(true);
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={`Preview profile of ${name}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onPointerDown={(e) => {
          pointerKind.current = e.pointerType;
          e.stopPropagation();
        }}
        onPointerEnter={(e) => {
          if (e.pointerType !== "mouse" || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
          clearTimers();
          if (!open) openTimer.current = setTimeout(show, 180);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") scheduleClose();
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (open && pointerKind.current !== "mouse") close();
          else if (open && e.detail === 0) close();
          else show();
          pointerKind.current = "";
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") pointerKind.current = "";
        }}
        onBlur={(e) => {
          if (e.relatedTarget instanceof Node && card.current?.contains(e.relatedTarget)) return;
          if (open && e.relatedTarget) scheduleClose();
        }}
        className={`inline-flex max-w-full cursor-pointer items-center gap-2 rounded-md text-left align-middle transition-colors hover:text-acc focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acc ${className}`}
      >
        {children}
      </button>
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence onExitComplete={() => setPosition((p) => (open ? p : null))}>
          {open && (
            <div
              key="profile-preview"
              ref={card}
              id={id}
              role="dialog"
              aria-label={`Profile of ${name}`}
              data-user-preview
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") clearTimers();
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === "mouse") scheduleClose();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              className="fixed z-[140] w-[280px] max-w-[calc(100vw-20px)]"
              style={{
                left: position?.left ?? 10,
                top: position?.top ?? 10,
                width: position?.width ?? 280,
                visibility: position ? "visible" : "hidden",
                paddingTop: position && !position.above && !position.bottomSheet ? 0 : undefined,
              }}
            >
              <motion.div
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: position?.above ? -4 : 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: 2 }}
                transition={{ duration: reduce ? 0 : 0.14, ease: "easeOut" }}
                className="user-preview-card max-h-[calc(100dvh-24px)] overflow-y-auto rounded-xl p-3.5 text-left font-sans text-sm font-normal normal-case tracking-normal text-ink"
              >
                <PreviewBoundary>
                  <ProfileContent source={source} onClose={close} />
                </PreviewBoundary>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
