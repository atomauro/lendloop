import type { ReactNode } from "react";
import { LoopEmblem } from "./LoopEmblem";

export function LoopLoader({
  label,
  size = "md",
  horizontal = false,
  className = "",
}: {
  label?: ReactNode;
  size?: "sm" | "md" | "lg";
  horizontal?: boolean;
  className?: string;
}) {
  const sizes = { sm: "h-6 w-6", md: "h-12 w-12", lg: "h-20 w-20" };
  return (
    <div
      role="status"
      aria-live="polite"
      className={`loop-loader flex items-center justify-center gap-3 ${horizontal ? "flex-row" : "flex-col"} ${className}`}
    >
      <LoopEmblem className={`${sizes[size]} shrink-0 text-ink`} strokeWidth={size === "sm" ? 9 : 5} />
      {label ? <span className="label text-ink-3">{label}</span> : <span className="sr-only">Loading</span>}
    </div>
  );
}

export function Spinner() {
  return (
    <svg className="loop-spinner h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
