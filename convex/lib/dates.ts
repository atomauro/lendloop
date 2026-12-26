import { ConvexError } from "convex/values";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LOAN_DAYS = 60;

export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function parse(date: string): number {
  if (!DATE_RE.test(date)) throw new ConvexError("Dates must use the YYYY-MM-DD format.");
  const ms = Date.parse(date + "T00:00:00Z");
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== date) {
    throw new ConvexError("That date is not valid.");
  }
  return ms;
}

export function validateRange(startDate: string, endDate: string): void {
  const start = parse(startDate);
  const end = parse(endDate);
  if (end < start) throw new ConvexError("The end date must be on or after the start date.");
  if (startDate < todayUtc()) throw new ConvexError("The start date cannot be in the past.");
  const days = (end - start) / 86_400_000 + 1;
  if (days > MAX_LOAN_DAYS) throw new ConvexError(`Loans can last at most ${MAX_LOAN_DAYS} days.`);
}

/** Inclusive ranges overlap when each starts on or before the other ends. */
export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function isOverdue(endDate: string, today = todayUtc()): boolean {
  return endDate < today;
}
