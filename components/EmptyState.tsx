"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { PackageOpen } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function EmptyState({
  icon: Icon = PackageOpen,
  title,
  description,
  action,
  secondary,
  compact = false,
  className = "",
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: { label: string; onClick?: () => void; href?: string; icon?: LucideIcon };
  secondary?: { label: string; onClick?: () => void; href?: string };
  compact?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const ActionIcon = action?.icon;
  const btn = (a: { label: string; onClick?: () => void; href?: string }, primary: boolean) => {
    const cls = primary
      ? "inline-flex items-center gap-2 rounded-lg border border-acc bg-acc px-4 py-2 text-sm font-bold text-acc-ink transition-colors hover:border-acc-2 hover:bg-acc-2"
      : "inline-flex items-center gap-2 rounded-lg border border-rule bg-elev px-4 py-2 text-sm font-semibold text-ink transition-colors hover:border-rule-hi";
    if (a.href) {
      return (
        <Link href={a.href} className={cls}>
          {primary && ActionIcon && <ActionIcon className="h-4 w-4" aria-hidden="true" />}
          {a.label}
        </Link>
      );
    }
    return (
      <motion.button
        type="button"
        onClick={a.onClick}
        whileTap={reduce ? undefined : { scale: 0.97 }}
        className={`cursor-pointer ${cls}`}
      >
        {primary && ActionIcon && <ActionIcon className="h-4 w-4" aria-hidden="true" />}
        {a.label}
      </motion.button>
    );
  };
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 12, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
      className={`empty-state ${compact ? "empty-state-compact" : ""} ${className}`}
    >
      <motion.span
        className="empty-state-icon"
        initial={reduce ? false : { scale: 0.6, rotate: -8 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 18, delay: 0.08 }}
      >
        <Icon className={compact ? "h-5 w-5" : "h-7 w-7"} aria-hidden="true" />
      </motion.span>
      <p className={`font-display leading-[1.2] text-ink ${compact ? "text-lg" : "text-2xl"}`}>{title}</p>
      {description && <p className="max-w-md text-sm leading-relaxed text-ink-2">{description}</p>}
      {(action || secondary) && (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          {action && btn(action, true)}
          {secondary && btn(secondary, false)}
        </div>
      )}
    </motion.div>
  );
}
