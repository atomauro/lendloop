"use client";

import { ChevronLeft, ChevronRight, CalendarRange } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import {
  addDays,
  daysInclusive,
  isBooked,
  monthGrid,
  monthLabel,
  orderRange,
  rangeHitsBooked,
  rangeProblem,
  shiftMonth,
  todayIso,
  type BookedRange,
} from "@/lib/calendar";
import { formatDate } from "@/lib/constants";
import { notifyWarning } from "./feedback";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

export type DateSelection = { start: string; end: string } | null;

export function AvailabilityCalendar({
  booked,
  value,
  onChange,
  readOnly = false,
  loading = false,
}: {
  booked: BookedRange[];
  value: DateSelection;
  onChange?: (next: DateSelection) => void;
  readOnly?: boolean;
  loading?: boolean;
}) {
  const today = todayIso();
  const [cursor, setCursor] = useState(() => {
    const base = value?.start ?? today;
    return { year: Number(base.slice(0, 4)), month: Number(base.slice(5, 7)) - 1 };
  });
  // First click of a click-start / click-end selection, waiting for the end day.
  const [anchor, setAnchor] = useState<string | null>(null);
  const [preview, setPreview] = useState<DateSelection>(null);
  const [invalid, setInvalid] = useState(false);
  const drag = useRef<{ start: string; moved: boolean; pointerId: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const months = useMemo(() => [cursor, shiftMonth(cursor.year, cursor.month, 1)], [cursor]);
  const atStart =
    cursor.year < Number(today.slice(0, 4)) ||
    (cursor.year === Number(today.slice(0, 4)) && cursor.month <= Number(today.slice(5, 7)) - 1);

  const shown = preview ?? (anchor ? { start: anchor, end: anchor } : value);

  function blocked(day: string) {
    return day < today || isBooked(day, booked);
  }

  function warn(problem: "past" | "booked" | "too-long") {
    if (problem === "booked") notifyWarning("Those dates are taken", "That range crosses days that are already booked.");
    else if (problem === "past") notifyWarning("That day has passed", "Choose today or a later date.");
    else notifyWarning("Too many days", "Loans can last at most 60 days.");
  }

  function commit(a: string, b: string) {
    const r = orderRange(a, b);
    const problem = rangeProblem(r.start, r.end, booked, today);
    if (problem) {
      warn(problem);
      setInvalid(true);
      window.setTimeout(() => setInvalid(false), 600);
      return false;
    }
    onChange?.({ start: r.start, end: r.end });
    return true;
  }

  function dayFromPoint(x: number, y: number): string | null {
    const el = document.elementFromPoint(x, y);
    const cell = el instanceof Element ? el.closest<HTMLElement>("[data-day]") : null;
    return cell?.dataset.day ?? null;
  }

  function onPointerDown(e: React.PointerEvent, day: string) {
    if (readOnly || e.button !== 0) return;
    if (blocked(day)) {
      if (isBooked(day, booked)) notifyWarning("Already booked", `${formatDate(day)} is booked by another neighbor.`);
      return;
    }
    drag.current = { start: day, moved: false, pointerId: e.pointerId };
    setPreview({ start: day, end: day });
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const day = dayFromPoint(e.clientX, e.clientY);
    if (!day || day === (preview?.end ?? d.start)) {
      if (day && day !== d.start) d.moved = true;
      return;
    }
    if (day !== d.start) d.moved = true;
    const r = orderRange(d.start, day);
    setPreview(r);
    setInvalid(rangeHitsBooked(r.start, r.end, booked) || r.start < today);
  }

  function onPointerUp(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const day = dayFromPoint(e.clientX, e.clientY) ?? preview?.end ?? d.start;
    setPreview(null);
    setInvalid(false);
    if (d.moved && day !== d.start) {
      setAnchor(null);
      commit(d.start, day);
      return;
    }
    // Click selection: first click sets the start, second click sets the end.
    if (anchor === null) {
      setAnchor(d.start);
      onChange?.(null);
      return;
    }
    setAnchor(null);
    commit(anchor, d.start);
  }

  function onKeySelect(day: string) {
    if (readOnly || blocked(day)) return;
    if (anchor === null) {
      setAnchor(day);
      onChange?.(null);
      return;
    }
    setAnchor(null);
    commit(anchor, day);
  }

  const previewInvalid = preview !== null && invalid;

  return (
    <div ref={rootRef} className={`availability-calendar ${previewInvalid ? "is-invalid" : ""}`}>
      <div className="flex items-center justify-between gap-2 px-1 pb-3">
        <p className="label flex items-center gap-2 text-ink-3">
          <CalendarRange className="h-4 w-4 text-acc" aria-hidden="true" />
          {readOnly ? "Availability" : "Pick your dates"}
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="cal-nav"
            aria-label="Previous month"
            disabled={atStart}
            onClick={() => setCursor((c) => shiftMonth(c.year, c.month, -1))}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="cal-nav"
            aria-label="Next month"
            onClick={() => setCursor((c) => shiftMonth(c.year, c.month, 1))}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        className="grid gap-5 sm:grid-cols-2"
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          drag.current = null;
          setPreview(null);
        }}
      >
        {months.map((m, mi) => (
          <div key={`${m.year}-${m.month}`} className={mi === 1 ? "hidden sm:block" : ""}>
            <p className="mb-2 text-center text-sm font-semibold text-ink">{monthLabel(m.year, m.month)}</p>
            <div className="grid grid-cols-7 gap-0.5" aria-hidden="true">
              {WEEKDAYS.map((w) => (
                <span key={w} className="mono py-1 text-center text-[0.62rem] uppercase tracking-[0.1em] text-ink-3">
                  {w}
                </span>
              ))}
            </div>
            <div role="grid" aria-label={monthLabel(m.year, m.month)} className="grid grid-cols-7 gap-0.5">
              {monthGrid(m.year, m.month).map((cell) => {
                if (!cell.inMonth) return <span key={cell.iso} className="cal-day is-outside" aria-hidden="true" />;
                const past = cell.iso < today;
                const bookedDay = isBooked(cell.iso, booked);
                const inRange = shown !== null && cell.iso >= shown.start && cell.iso <= shown.end;
                const isEdge = shown !== null && (cell.iso === shown.start || cell.iso === shown.end);
                const disabled = readOnly || past || bookedDay;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    data-day={cell.iso}
                    tabIndex={readOnly ? -1 : 0}
                    aria-disabled={disabled || undefined}
                    aria-pressed={inRange || undefined}
                    aria-label={`${formatDate(cell.iso)}${bookedDay ? ", booked" : past ? ", past" : ""}`}
                    onPointerDown={(e) => onPointerDown(e, cell.iso)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onKeySelect(cell.iso);
                      }
                      const delta =
                        e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" ? 7 : e.key === "ArrowUp" ? -7 : 0;
                      if (delta) {
                        e.preventDefault();
                        const next = rootRef.current?.querySelector<HTMLElement>(`[data-day="${addDays(cell.iso, delta)}"]`);
                        next?.focus();
                      }
                    }}
                    className={[
                      "cal-day",
                      past ? "is-past" : "",
                      bookedDay ? "is-booked" : "",
                      inRange ? "is-in-range" : "",
                      isEdge ? "is-edge" : "",
                      cell.iso === today ? "is-today" : "",
                      loading ? "opacity-60" : "",
                    ].join(" ")}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-rule pt-3">
        <span className="cal-legend"><span className="cal-swatch is-edge" /> Selected</span>
        <span className="cal-legend"><span className="cal-swatch is-booked" /> Booked</span>
        <span className="cal-legend"><span className="cal-swatch is-today" /> Today</span>
        {!readOnly && (
          <span className="mono ml-auto text-[0.66rem] text-ink-3">
            {anchor ? "Now pick the last day" : "Drag across days, or click start then end"}
          </span>
        )}
      </div>
      {value && !readOnly && (
        <p className="sr-only" aria-live="polite">
          {formatDate(value.start)} to {formatDate(value.end)}, {daysInclusive(value.start, value.end)} days
        </p>
      )}
    </div>
  );
}
