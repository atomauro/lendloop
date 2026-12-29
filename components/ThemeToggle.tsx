"use client";

import { sileo } from "sileo";
import { motion, useReducedMotion } from "framer-motion";
import { useTheme } from "./ThemeProvider";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const reduce = useReducedMotion();
  const label = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";

  return (
    <motion.button
      type="button"
      initial="rest"
      animate="rest"
      whileHover={reduce ? undefined : "hover"}
      whileFocus={reduce ? undefined : "hover"}
      whileTap={reduce ? undefined : { scale: 0.93 }}
      variants={{ rest: { rotate: 0 }, hover: { rotate: 28 } }}
      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 350, damping: 20 }}
      onClick={() => {
        const next = theme === "dark" ? "light" : "dark";
        toggleTheme();
        sileo.info({ title: next === "dark" ? "Dark theme on" : "Light theme on", duration: 1800 });
      }}
      aria-label={label}
      title={label}
      className={"theme-toggle inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-rule bg-elev text-ink-2 transition-colors hover:border-rule-hi hover:text-ink active:translate-y-px " + className}
    >
      <svg className="theme-icon-sun h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42M17.66 6.34l1.42-1.42" />
      </svg>
      <svg className="theme-icon-moon h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20.9 13.1A9 9 0 0 1 10.9 3.1a9 9 0 1 0 10 10Z" />
      </svg>
    </motion.button>
  );
}
