/** Loan dates are inclusive calendar days in UTC, matching the booking calendar. */

export const PICKUP_WINDOWS = [
  "Morning (8am–12pm)",
  "Afternoon (12pm–5pm)",
  "Evening (5pm–8pm)",
  "Flexible",
] as const;
export type PickupWindow = (typeof PICKUP_WINDOWS)[number];

export const REMINDER_COOLDOWN_MS = 12 * 60 * 60 * 1000;
const DAY = 86_400_000;

export type LoanPhase = "upcoming" | "active" | "due_today" | "overdue" | "returned";

export type LoanTimingState = {
  phase: LoanPhase;
  label: string;
  progressPct: number;
  daysRemaining: number;
  daysOverdue: number;
  totalDays: number;
};

const plural = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

function dayNumber(iso: string): number {
  return Math.floor(Date.parse(iso.slice(0, 10) + "T00:00:00Z") / DAY);
}

export function getLoanTimingState(
  startDate: string,
  endDate: string,
  status: string,
  nowDate: Date | number | string = new Date(),
): LoanTimingState {
  const start = dayNumber(startDate);
  const end = dayNumber(endDate);
  const now =
    typeof nowDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(nowDate)
      ? dayNumber(nowDate)
      : Math.floor(new Date(nowDate).getTime() / DAY);
  const totalDays = Math.max(1, end - start + 1);

  if (status === "returned") {
    return { phase: "returned", label: "Returned", progressPct: 100, daysRemaining: 0, daysOverdue: 0, totalDays };
  }
  if (now < start) {
    const days = start - now;
    return {
      phase: "upcoming",
      label: days === 1 ? "Starts tomorrow" : `Starts in ${plural(days)}`,
      progressPct: 0,
      daysRemaining: end - now,
      daysOverdue: 0,
      totalDays,
    };
  }
  if (now > end) {
    const days = now - end;
    return {
      phase: "overdue",
      label: `Overdue by ${plural(days)}`,
      progressPct: 100,
      daysRemaining: 0,
      daysOverdue: days,
      totalDays,
    };
  }
  if (now === end) {
    return {
      phase: "due_today",
      label: "Due today",
      progressPct: 100,
      daysRemaining: 0,
      daysOverdue: 0,
      totalDays,
    };
  }
  const currentDay = now - start + 1;
  const daysRemaining = end - now;
  return {
    phase: "active",
    label: `Day ${currentDay} of ${totalDays} · ${plural(daysRemaining)} left`,
    progressPct: Math.max(0, Math.min(100, Math.round((currentDay / totalDays) * 100))),
    daysRemaining,
    daysOverdue: 0,
    totalDays,
  };
}

export function reminderAvailableAt(lastReminderAt?: number): number {
  return lastReminderAt === undefined ? 0 : lastReminderAt + REMINDER_COOLDOWN_MS;
}
