"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { LoopLoader, Spinner } from "./LoopLoader";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`ledger-row p-4 ${className}`}>{children}</div>;
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "warn" | "bad" }) {
  const tones = {
    neutral: "",
    good: "status-good",
    warn: "status-pending",
    bad: "status-bad",
  };
  return (
    <motion.span
      key={String(children)}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 22 }}
      className={`status-badge ${tones[tone]}`}
    >
      {children}
    </motion.span>
  );
}

export function Button({
  children,
  onClick,
  type = "button",
  variant = "primary",
  disabled,
  loading = false,
  autoFocus = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  loading?: boolean;
  autoFocus?: boolean;
}) {
  const reduce = useReducedMotion();
  const inactive = disabled || loading;
  const styles = {
    primary: "border-acc bg-acc text-acc-ink hover:border-acc-2 hover:bg-acc-2",
    secondary: "border-rule bg-elev text-ink hover:border-rule-hi hover:bg-panel",
    danger: "border-bad-border bg-bad-bg text-bad hover:border-bad hover:bg-bad hover:text-acc-ink",
  };
  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={inactive}
      aria-busy={loading || undefined}
      data-autofocus={autoFocus ? "true" : undefined}
      whileTap={reduce || inactive ? undefined : { scale: 0.96, y: 1 }}
      whileHover={reduce || inactive ? undefined : { y: -1 }}
      transition={{ type: "spring", stiffness: 500, damping: 28 }}
      className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]}`}
    >
      {loading && <Spinner />}
      {children}
    </motion.button>
  );
}

export const inputClass = "field mt-1.5";

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-rule-hi bg-panel p-8 text-center text-base text-ink-2">
      {children}
    </p>
  );
}

export function Loading({ children }: { children?: ReactNode }) {
  return <LoopLoader label={children} size="sm" horizontal />;
}

export function SectionTitle({ children, meta, className = "" }: { children: ReactNode; meta?: ReactNode; className?: string }) {
  return (
    <div className={"flex flex-wrap items-baseline justify-between gap-2 border-b border-rule pb-2 " + className}>
      <h2 className="font-display text-3xl leading-[1.15]">{children}</h2>
      {meta && <p className="label text-ink-3">{meta}</p>}
    </div>
  );
}

export function statusTone(status: string): "neutral" | "good" | "warn" | "bad" {
  if (status === "approved" || status === "available") return "good";
  if (status === "pending" || status === "requested" || status === "reserved") return "warn";
  if (status === "declined" || status === "cancelled" || status === "lent out" || status === "out" || status === "active" || status === "overdue") return "bad";
  return "neutral";
}

/** Stable catalog number derived from a record id, e.g. "No. 0417". */
export function catalogNo(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return `No. ${String(h % 10000).padStart(4, "0")}`;
}
