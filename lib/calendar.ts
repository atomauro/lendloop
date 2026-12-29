/** Date helpers for the availability calendar. All dates are YYYY-MM-DD in UTC, matching the backend. */

export const MAX_LOAN_DAYS = 60;

export type BookedRange = { startDate: string; endDate: string; status?: string };

const DAY = 86_400_000;

export function todayIso(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function toMs(iso: string): number {
  return Date.parse(iso + "T00:00:00Z");
}

export function fromMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  return fromMs(toMs(iso) + days * DAY);
}

/** Inclusive day count between two dates. */
export function daysInclusive(start: string, end: string): number {
  return Math.round((toMs(end) - toMs(start)) / DAY) + 1;
}

export function orderRange(a: string, b: string): { start: string; end: string } {
  return a <= b ? { start: a, end: b } : { start: b, end: a };
}

/** Inclusive ranges overlap when each starts on or before the other ends. */
export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function isBooked(day: string, booked: BookedRange[]): boolean {
  return booked.some((r) => day >= r.startDate && day <= r.endDate);
}

export function rangeHitsBooked(start: string, end: string, booked: BookedRange[]): boolean {
  const r = orderRange(start, end);
  return booked.some((b) => rangesOverlap(r.start, r.end, b.startDate, b.endDate));
}

export type RangeProblem = "past" | "booked" | "too-long" | null;

/** Why a chosen range cannot be requested, or null when it is fine. */
export function rangeProblem(start: string, end: string, booked: BookedRange[], today = todayIso()): RangeProblem {
  const r = orderRange(start, end);
  if (r.start < today) return "past";
  if (rangeHitsBooked(r.start, r.end, booked)) return "booked";
  if (daysInclusive(r.start, r.end) > MAX_LOAN_DAYS) return "too-long";
  return null;
}

export type MonthCell = { iso: string; day: number; inMonth: boolean };

/** Month grid starting on Monday. Leading/trailing days belong to adjacent months. */
export function monthGrid(year: number, month: number): MonthCell[] {
  const first = Date.UTC(year, month, 1);
  const weekday = (new Date(first).getUTCDay() + 6) % 7; // Monday = 0
  const start = first - weekday * DAY;
  const cells: MonthCell[] = [];
  for (let i = 0; i < 42; i++) {
    const ms = start + i * DAY;
    const d = new Date(ms);
    cells.push({ iso: fromMs(ms), day: d.getUTCDate(), inMonth: d.getUTCMonth() === month });
  }
  // Drop a trailing week that is entirely outside the month.
  return cells.slice(35).every((c) => !c.inMonth) ? cells.slice(0, 35) : cells;
}

export function monthLabel(year: number, month: number): string {
  return new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(Date.UTC(year, month + delta, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
}
