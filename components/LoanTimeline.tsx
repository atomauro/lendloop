"use client";

import { useMutation } from "convex/react";
import { motion, useReducedMotion } from "framer-motion";
import { AlarmClock, BellRing, CalendarClock, Check, CircleCheck, Clock, Sun, Sunrise, Sunset } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { formatDate } from "@/lib/constants";
import { getLoanTimingState, PICKUP_WINDOWS, reminderAvailableAt, type PickupWindow } from "@/lib/loanTiming";
import { notifyPromise } from "./feedback";
import { Button } from "./ui";

// A shared clock keeps countdowns current while a page stays open.
let snapshot = typeof window === "undefined" ? 0 : Date.now();
const listeners = new Set<() => void>();
let timer: number | undefined;
function refreshClock() {
  snapshot = Date.now();
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (timer === undefined) {
    timer = window.setInterval(refreshClock, 30_000);
    window.addEventListener("focus", refreshClock);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== undefined) {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshClock);
      timer = undefined;
    }
  };
}
function getSnapshot() {
  if (snapshot === 0) snapshot = Date.now();
  return snapshot;
}

const WINDOW_ICONS = {
  "Morning (8am–12pm)": Sunrise,
  "Afternoon (12pm–5pm)": Sun,
  "Evening (5pm–8pm)": Sunset,
  Flexible: CalendarClock,
} satisfies Record<PickupWindow, typeof Clock>;

export function PickupWindowPill({ value, showFallback = true }: { value?: PickupWindow; showFallback?: boolean }) {
  if (!value && !showFallback) return null;
  const windowValue = value ?? "Flexible";
  const Icon = WINDOW_ICONS[windowValue];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-panel px-2.5 py-1 text-xs font-medium text-ink-2">
      <Icon className="h-3.5 w-3.5 shrink-0 text-acc" aria-hidden="true" />
      Pickup: {windowValue}
    </span>
  );
}

export function PickupWindowPicker({
  value,
  onChange,
}: {
  value: PickupWindow;
  onChange: (value: PickupWindow) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="label mb-2 flex items-center gap-2 text-ink-3">
        <Clock className="h-3.5 w-3.5 text-acc" aria-hidden="true" /> Preferred pickup time
      </legend>
      <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
        {PICKUP_WINDOWS.map((option) => {
          const Icon = WINDOW_ICONS[option];
          const selected = option === value;
          const [name, hours] = option.split(" (");
          return (
            <label
              key={option}
              className={"flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 transition-colors focus-within:ring-2 focus-within:ring-acc " +
                (selected ? "border-acc bg-acc/10 text-ink" : "border-rule bg-elev text-ink-2 hover:border-rule-hi")}
            >
              <input
                type="radio"
                name="pickup-window"
                value={option}
                checked={selected}
                onChange={() => onChange(option)}
                className="sr-only"
              />
              <Icon className={"h-4 w-4 shrink-0 " + (selected ? "text-acc" : "text-ink-3")} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{name}</span>
                <span className="block text-xs text-ink-3">{hours ? hours.slice(0, -1) : "Arrange with the owner"}</span>
              </span>
              {selected && <Check className="h-4 w-4 shrink-0 text-acc" aria-hidden="true" />}
            </label>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-ink-3">Pickup times refer to local neighborhood time. Please arrange the exact meeting point with the owner.</p>
    </fieldset>
  );
}

export function LoanTimeline({
  loan,
  canRemind = false,
  borrowerName,
}: {
  loan: {
    _id: Id<"loans">;
    startDate: string;
    endDate: string;
    status: "active" | "returned";
    pickupWindow?: PickupWindow;
    lastReminderAt?: number;
  };
  canRemind?: boolean;
  borrowerName?: string;
}) {
  const now = useSyncExternalStore(subscribe, getSnapshot, () => 0);
  const reduce = useReducedMotion();
  const sendReminder = useMutation(api.notifications.sendLoanReminder);
  const [sending, setSending] = useState(false);
  const [localSentAt, setLocalSentAt] = useState<number>();
  const [clock, setClock] = useState(0);

  useEffect(() => {
    const last = Math.max(loan.lastReminderAt ?? 0, localSentAt ?? 0);
    if (!last) return;
    const delay = reminderAvailableAt(last) - Date.now();
    if (delay <= 0) return;
    const t = window.setTimeout(() => setClock(Date.now()), Math.min(delay + 50, 2_147_000_000));
    return () => window.clearTimeout(t);
  }, [loan.lastReminderAt, localSentAt]);

  const effectiveNow = Math.max(now, clock) || Date.parse(loan.startDate + "T00:00:00Z");
  const timing = getLoanTimingState(loan.startDate, loan.endDate, loan.status, effectiveNow);
  const lastReminder = Math.max(loan.lastReminderAt ?? 0, localSentAt ?? 0) || undefined;
  const availableAt = reminderAvailableAt(lastReminder);
  const coolingDown = availableAt > effectiveNow;
  const hoursLeft = Math.max(1, Math.ceil((availableAt - effectiveNow) / 3_600_000));

  const visual = {
    upcoming: { icon: CalendarClock, badge: "border-rule bg-panel text-ink-2", bar: "bg-ink-3" },
    active: { icon: Clock, badge: "border-acc/30 bg-acc/10 text-acc", bar: "bg-acc" },
    due_today: { icon: Clock, badge: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400", bar: "bg-amber-500" },
    overdue: { icon: AlarmClock, badge: "border-bad-border bg-bad-bg text-bad", bar: "bg-bad" },
    returned: { icon: CircleCheck, badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400", bar: "bg-emerald-500" },
  }[timing.phase];
  const Icon = visual.icon;
  const showReminder = canRemind && loan.status === "active" && (timing.phase === "due_today" || timing.phase === "overdue");

  async function remind() {
    if (sending || coolingDown) return;
    setSending(true);
    try {
      const result = await notifyPromise(() => sendReminder({ loanId: loan._id }), {
        loading: "Sending reminder",
        success: "Reminder sent",
        error: "Could not send reminder",
        successDescription: borrowerName
          ? borrowerName + " received a friendly return reminder."
          : "The borrower received a friendly return reminder.",
      });
      setLocalSentAt(result.sentAt);
      setClock(Date.now());
    } catch {
      // The toast displays the error.
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mt-3 rounded-xl border border-rule bg-panel/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={"inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold " + visual.badge}>
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {timing.label}
          </span>
          <PickupWindowPill value={loan.pickupWindow} />
        </div>
        {showReminder && (
          <div className="flex flex-wrap items-center gap-2">
            {coolingDown && (
              <span className="text-xs text-ink-3">
                Next reminder available in {hoursLeft}h
              </span>
            )}
            <Button variant="secondary" onClick={remind} loading={sending} disabled={coolingDown}>
              {coolingDown ? <Check className="h-4 w-4" aria-hidden="true" /> : <BellRing className="h-4 w-4" aria-hidden="true" />}
              {coolingDown ? "Reminder sent" : "Send reminder"}
            </Button>
          </div>
        )}
      </div>
      <div
        role="progressbar"
        aria-label="Loan progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={timing.progressPct}
        aria-valuetext={timing.label}
        className="mt-3 h-2 w-full overflow-hidden rounded-full bg-rule"
      >
        <motion.div
          className={"h-full rounded-full " + visual.bar}
          initial={reduce ? false : { width: 0 }}
          animate={{ width: timing.progressPct + "%" }}
          transition={{ duration: reduce ? 0 : 0.6, ease: [0.2, 0.8, 0.2, 1] }}
        />
      </div>
      <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-[0.7rem] text-ink-3">
        <span>{timing.phase === "upcoming" ? "Pickup" : "Started"} · {formatDate(loan.startDate)}</span>
        <span>{timing.phase === "returned" ? "Return date" : timing.phase === "overdue" ? "Was due" : "Return by end of"} · {formatDate(loan.endDate)} (UTC)</span>
      </div>
    </div>
  );
}
