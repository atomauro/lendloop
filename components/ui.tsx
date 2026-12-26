"use client";

import type { ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-ink/10 bg-white p-4 ${className}`}>{children}</div>;
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "warn" | "bad" }) {
  const tones = {
    neutral: "bg-ink/5 text-ink/70",
    good: "bg-moss/10 text-moss-dark",
    warn: "bg-amber-100 text-amber-800",
    bad: "bg-clay/10 text-clay",
  };
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

export function Button({
  children,
  onClick,
  type = "button",
  variant = "primary",
  disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
}) {
  const styles = {
    primary: "bg-moss text-white hover:bg-moss-dark",
    secondary: "border border-ink/15 bg-white text-ink hover:bg-ink/5",
    danger: "border border-clay/40 bg-white text-clay hover:bg-clay/5",
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`rounded-full px-3.5 py-1.5 text-sm font-medium disabled:opacity-50 ${styles[variant]}`}
    >
      {children}
    </button>
  );
}

export const inputClass =
  "w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-moss";

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-ink/15 p-6 text-center text-sm text-ink/60">{children}</p>;
}

export function statusTone(status: string): "neutral" | "good" | "warn" | "bad" {
  if (status === "approved" || status === "returned" || status === "available") return "good";
  if (status === "pending" || status === "reserved") return "warn";
  if (status === "declined" || status === "cancelled") return "bad";
  return "neutral";
}
