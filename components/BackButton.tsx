"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { previousPages } from "@/lib/navigation";

export const backPillClassName =
  "inline-flex min-h-[40px] shrink-0 cursor-pointer touch-manipulation items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-rule bg-elev px-3 text-sm font-semibold text-ink transition-[background-color,border-color,transform] hover:border-rule-hi hover:bg-panel active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:cursor-not-allowed disabled:opacity-50";

function parse(url: string) {
  return new URL(url, window.location.origin);
}

const isAuth = (pathname: string) => /^\/sign-(in|up)(\/|$)/.test(pathname);

let lastNavigation = 0;

type BackButtonProps = {
  fallback?: string;
  label?: string;
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
};

export function BackButton({
  fallback = "/",
  label = "Back",
  className = "",
  onClick,
  disabled = false,
  ariaLabel,
}: BackButtonProps) {
  const router = useRouter();
  const content = (
    <>
      <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </>
  );
  const classes = `${backPillClassName} ${className}`;

  if (onClick) {
    return (
      <button type="button" onClick={onClick} disabled={disabled} aria-label={ariaLabel} className={classes}>
        {content}
      </button>
    );
  }

  return (
    <Link
      href={fallback}
      replace
      aria-label={ariaLabel}
      className={classes}
      onClick={(event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const now = Date.now();
        if (now - lastNavigation < 500) return;
        lastNavigation = now;

        const current = new URL(window.location.href);
        const previous = previousPages();
        for (let i = 0; i < previous.length; i++) {
          const entry = previous[i];
          if (!entry) break;
          const url = parse(entry);
          if (url.origin !== window.location.origin) break;
          // Skip completed sign-in steps and anchors within the current page.
          if (isAuth(url.pathname)) continue;
          if (url.pathname === current.pathname && url.search === current.search) continue;
          if (i === 0) router.back();
          else window.history.go(-(i + 1));
          return;
        }
        router.replace(fallback);
      }}
    >
      {content}
    </Link>
  );
}
