"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Cookie } from "lucide-react";
import { useSyncExternalStore } from "react";

const KEY = "lendloop-cookie-consent";
const EVENT = "lendloop-cookie-consent-change";

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function snapshot(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "essential";
  }
}

/** Subtle consent notice for strictly necessary cookies and local preferences. */
export function CookieBanner() {
  const consent = useSyncExternalStore(subscribe, snapshot, () => "ssr");
  const reduce = useReducedMotion();
  const visible = consent === "";

  function accept() {
    try {
      localStorage.setItem(KEY, "essential");
    } catch {
      // Storage unavailable; hide for this session only.
    }
    window.dispatchEvent(new Event(EVENT));
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="region"
          aria-label="Cookie notice"
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
          transition={{ duration: reduce ? 0 : 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[70] mx-auto flex max-w-xl flex-col gap-3 rounded-xl border border-rule bg-elev p-4 shadow-lg sm:flex-row sm:items-center md:bottom-4"
        >
          <Cookie className="hidden h-5 w-5 shrink-0 text-acc sm:block" aria-hidden="true" />
          <p className="flex-1 text-sm leading-relaxed text-ink-2">
            LendLoop only uses essential cookies for sign-in and security, plus local storage for your theme. No ad
            tracking.{" "}
            <Link href="/cookies" className="font-semibold text-ink underline underline-offset-2 hover:text-acc">
              Cookie Policy
            </Link>
          </p>
          <button
            type="button"
            onClick={accept}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-acc bg-acc px-3.5 py-2 text-sm font-bold text-acc-ink transition-colors hover:border-acc-2 hover:bg-acc-2"
          >
            Accept essential
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
