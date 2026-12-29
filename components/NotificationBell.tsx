"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlarmClock, BadgeCheck, Bell, BellRing, CheckCheck, CircleCheck, CircleX,
  Clock, Inbox, MessageCircle, PackageCheck, PackagePlus, ShieldCheck, X,
  type LucideIcon,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { Component, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { sileo } from "sileo";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { errorMessage, timeAgo } from "@/lib/constants";
import { Dialog } from "./Dialog";
import { EmptyState } from "./EmptyState";

type NotificationType = Doc<"notifications">["type"];

const ICONS: Record<NotificationType, { icon: LucideIcon; tone: string }> = {
  tool_published: { icon: PackagePlus, tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  comment_added: { icon: MessageCircle, tone: "bg-panel text-acc" },
  request_received: { icon: Inbox, tone: "bg-panel text-acc" },
  request_approved: { icon: CircleCheck, tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  request_declined: { icon: CircleX, tone: "bg-panel text-ink-3" },
  loan_due_soon: { icon: Clock, tone: "bg-panel text-amber-500" },
  loan_overdue: { icon: AlarmClock, tone: "bg-bad-bg text-bad" },
  loan_returned: { icon: PackageCheck, tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  loan_reminder: { icon: BellRing, tone: "bg-panel text-amber-500" },
  kyc_updated: { icon: ShieldCheck, tone: "bg-panel text-acc" },
  trusted_granted: { icon: BadgeCheck, tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
};

function subscribeMobile(cb: () => void) {
  const mq = window.matchMedia("(max-width: 767px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const mobileSnapshot = () => window.matchMedia("(max-width: 767px)").matches;
const serverSnapshot = () => false;

class BellBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function NotificationBell() {
  return (
    <BellBoundary>
      <AuthenticatedBell />
    </BellBoundary>
  );
}

function AuthenticatedBell() {
  const { isAuthenticated } = useConvexAuth();
  if (!isAuthenticated) return null;
  return <BellMenu />;
}

function safeHref(href: string): string {
  return href.startsWith("/") && !href.startsWith("//") && !/[\\\u0000-\u0020]/.test(href) ? href : "/board";
}

function BellMenu() {
  const data = useQuery(api.notifications.listMine, {});
  const markRead = useMutation(api.notifications.markRead);
  const markAllRead = useMutation(api.notifications.markAllRead);
  const router = useRouter();
  const pathname = usePathname();
  const mobile = useSyncExternalStore(subscribeMobile, mobileSnapshot, serverSnapshot);
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [bellHovered, setBellHovered] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [marking, setMarking] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!open || mobile) return;
    function onPointer(e: PointerEvent) {
      if (wrapper.current && !wrapper.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    function onFocus(e: FocusEvent) {
      if (wrapper.current && e.target instanceof Node && !wrapper.current.contains(e.target)) {
        if (e.target instanceof Element && e.target.closest("[data-sileo-viewport]")) return;
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("focusin", onFocus);
    };
  }, [open, mobile]);

  const unreadCount = data?.unreadCount ?? 0;
  const all = data?.notifications ?? [];
  const items = unreadOnly ? all.filter((n) => n.readAt === undefined) : all;

  async function readAll() {
    if (marking || unreadCount === 0) return;
    setMarking(true);
    try {
      await markAllRead({});
    } catch (err) {
      sileo.error({ title: "Could not update notifications", description: errorMessage(err) });
    } finally {
      setMarking(false);
    }
  }

  function openNotification(n: Doc<"notifications">) {
    setOpen(false);
    if (n.readAt === undefined) {
      markRead({ notificationId: n._id }).catch((err) => {
        sileo.error({ title: "Could not update notification", description: errorMessage(err) });
      });
    }
    const href = safeHref(n.href);
    router.push(href);
  }

  const actions = (
    <button
      type="button"
      onClick={readAll}
      disabled={marking || unreadCount === 0}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-semibold text-acc transition-colors hover:bg-panel disabled:cursor-default disabled:text-ink-3 disabled:hover:bg-transparent"
    >
      <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
      Mark all read
    </button>
  );

  const list = (
    <>
      <div className={"flex items-center justify-between gap-2 " + (mobile ? "mb-3" : "border-b border-rule px-3 py-2.5")}>
        <div className="flex items-center gap-1" role="group" aria-label="Filter notifications">
          {[false, true].map((only) => (
            <button
              key={String(only)}
              type="button"
              aria-pressed={unreadOnly === only}
              onClick={() => setUnreadOnly(only)}
              className={"relative cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors " +
                (unreadOnly === only ? "text-acc-ink" : "text-ink-2 hover:text-ink")}
            >
              {unreadOnly === only && (
                <motion.span
                  layoutId={panelId + "-filter"}
                  className="absolute inset-0 rounded-full bg-acc"
                  transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 480, damping: 36 }}
                />
              )}
              <span className="relative">{only ? "Unread" : "All"}</span>
            </button>
          ))}
        </div>
        {actions}
      </div>
      <div className={mobile ? "max-h-[65dvh] overflow-y-auto overscroll-contain" : "max-h-[min(440px,65dvh)] overflow-y-auto overscroll-contain"}>
        {data === undefined ? (
          <div className="space-y-3 p-4" role="status" aria-label="Loading notifications">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex animate-pulse gap-3">
                <div className="h-9 w-9 shrink-0 rounded-full bg-panel" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-3 w-2/3 rounded bg-panel" />
                  <div className="h-3 w-full rounded bg-panel" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={Bell}
            title={unreadOnly ? "You're all caught up" : "No notifications yet"}
            description={
              unreadOnly
                ? "New updates about your tools and loans will appear here."
                : "Updates about requests, comments, loans, and verification will show up here."
            }
            action={
              unreadOnly
                ? { label: "Show all notifications", onClick: () => setUnreadOnly(false) }
                : pathname === "/board"
                  ? { label: "Got it", onClick: () => setOpen(false) }
                  : { label: "Go to the board", onClick: () => { setOpen(false); router.push("/board"); } }
            }
          />
        ) : (
          <ul className={"divide-y divide-rule " + (mobile ? "overflow-hidden rounded-xl border border-rule" : "")}>
            {items.map((n, i) => {
              const visual = ICONS[n.type];
              const Icon = visual.icon;
              const unread = n.readAt === undefined;
              return (
                <motion.li
                  key={n._id}
                  initial={reduce ? false : { opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: reduce ? 0 : Math.min(i, 6) * 0.025 }}
                >
                  <button
                    type="button"
                    onClick={() => openNotification(n)}
                    className={"flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-panel focus-visible:bg-panel focus-visible:outline-none " +
                      (unread ? "bg-acc/[0.045]" : "bg-elev")}
                  >
                    <span className={"mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-rule " + visual.tone}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={"block break-words text-sm leading-snug text-ink " + (unread ? "font-semibold" : "font-medium")}>
                        {n.title}
                      </span>
                      <span className="mt-1 line-clamp-3 block break-words text-xs leading-relaxed text-ink-2">{n.body}</span>
                      <time
                        dateTime={new Date(n.createdAt).toISOString()}
                        title={new Date(n.createdAt).toISOString()}
                        className="mono mt-1.5 block text-[0.64rem] text-ink-3"
                      >
                        {timeAgo(n.createdAt, Math.max(now, n.createdAt))}
                      </time>
                    </span>
                    {unread && (
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-acc">
                        <span className="sr-only">Unread</span>
                      </span>
                    )}
                  </button>
                </motion.li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );

  return (
    <div ref={wrapper} className="relative inline-flex shrink-0 items-center">
      <motion.button
        ref={trigger}
        type="button"
        aria-label={unreadCount > 0 ? "Notifications, " + unreadCount + " unread" : "Notifications"}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open && !mobile ? panelId : undefined}
        onClick={() => {
          setNow(Date.now());
          setOpen((v) => !v);
        }}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") setBellHovered(true); }}
        onPointerLeave={() => setBellHovered(false)}
        onFocus={() => setBellHovered(true)}
        onBlur={() => setBellHovered(false)}
        whileTap={reduce ? undefined : { scale: 0.93 }}
        className={"ll-notification-trigger relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border transition-colors " +
          (open ? "border-acc bg-panel text-acc" : "border-rule bg-elev text-ink-2 hover:border-rule-hi hover:text-ink")}
      >
        <motion.span
          key={unreadCount}
          initial={reduce || unreadCount === 0 ? false : { rotate: -14 }}
          animate={{ rotate: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 10 }}
          className="inline-flex"
        >
          <motion.span
            className="inline-flex"
            style={{ originY: 0.1 }}
            animate={{ rotate: bellHovered && !reduce ? -16 : 0 }}
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 400, damping: 12 }}
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
          </motion.span>
        </motion.span>
        <AnimatePresence initial={false}>
          {unreadCount > 0 && (
            <motion.span
              key="badge"
              initial={reduce ? false : { scale: 0 }}
              animate={{ scale: 1 }}
              exit={reduce ? { opacity: 0 } : { scale: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 24 }}
              className="absolute -right-1.5 -top-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-bg"
              aria-hidden="true"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
      <span className="sr-only" aria-live="polite">
        {unreadCount > 0 ? unreadCount + " unread notifications" : ""}
      </span>

      {mobile ? (
        <Dialog
          mobileBack
          open={open}
          onClose={() => setOpen(false)}
          title="Notifications"
          description={unreadCount > 0 ? unreadCount + (unreadCount === 1 ? " unread update" : " unread updates") : undefined}
        >
          {list}
        </Dialog>
      ) : (
        <AnimatePresence>
          {open && (
            <motion.div
              id={panelId}
              role="dialog"
              aria-label="Notifications"
              initial={reduce ? false : { opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: reduce ? 0 : 0.16, ease: "easeOut" }}
              className="absolute right-0 top-full z-[70] mt-3 w-[390px] max-w-[calc(100vw-2rem)] origin-top-right overflow-hidden rounded-2xl border border-rule bg-elev shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-rule px-4 py-3">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-lg leading-none text-ink">Notifications</h2>
                  {unreadCount > 0 && (
                    <span className="rounded-full bg-emerald-600/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Close notifications"
                  onClick={() => { setOpen(false); trigger.current?.focus(); }}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-3 hover:bg-panel hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {list}
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
