"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeftRight, Home, LayoutGrid, Library } from "lucide-react";
import { Suspense, useId, useState, type ReactNode } from "react";
import { LoopEmblem } from "./LoopEmblem";
import { ThemeToggle } from "./ThemeToggle";
import { MobileMenu } from "./MobileMenu";

const LINKS = [
  { id: "home", label: "Home", href: "/", icon: Home, visibility: "hidden sm:inline-flex" },
  { id: "board", label: "Board", href: "/board", icon: LayoutGrid, visibility: "inline-flex" },
  { id: "listings", label: "My listings", href: "/board?tab=listings", icon: Library, visibility: "hidden lg:inline-flex" },
  { id: "loans", label: "Loans", href: "/board?tab=loans", icon: ArrowLeftRight, visibility: "hidden lg:inline-flex" },
];

function HeaderNavigation() {
  const pathname = usePathname();
  const params = useSearchParams();
  const reduce = useReducedMotion();
  const pillId = useId();
  const [hovered, setHovered] = useState<string | null>(null);
  const tab = params.get("tab");
  const active = pathname === "/" ? "home"
    : pathname === "/board"
      ? tab === "listings" ? "listings"
        : tab === "loans" ? "loans"
          : "board"
      : null;

  return (
    <nav aria-label="Main navigation" className="ml-2 hidden min-w-0 items-center gap-0.5 md:ml-6 md:flex">
      {LINKS.map((link) => {
        const isActive = active === link.id;
        const Icon = link.icon;
        return (
          <Link
            key={link.id}
            href={link.href}
            aria-label={link.label}
            aria-current={isActive ? "page" : undefined}
            onPointerEnter={(e) => { if (e.pointerType === "mouse") setHovered(link.id); }}
            onPointerLeave={() => setHovered(null)}
            onFocus={() => setHovered(link.id)}
            onBlur={() => setHovered(null)}
            className={`ll-header-link ${link.visibility} ${isActive ? "text-ink" : "text-ink-2 hover:text-ink"}`}
          >
            {(hovered ?? active) === link.id && (
              <motion.span
                layoutId={pillId}
                aria-hidden="true"
                className="absolute inset-0 rounded-lg border border-rule bg-elev"
                initial={false}
                transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 26 }}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{link.label}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Global header, hidden on the standalone /admin console which brings its own header. */
export function SiteHeader({ adminButton, auth, notifications, backendReady = false }: { adminButton: ReactNode; auth: ReactNode; notifications?: ReactNode; backendReady?: boolean }) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const [brandHovered, setBrandHovered] = useState(false);
  if (pathname.startsWith("/admin")) return null;
  return (
    <header data-reveal className="ll-header">
      <div className="ll-header-inner mx-auto flex max-w-6xl flex-nowrap items-center justify-between">
        <div className="flex min-w-0 items-center">
          <Link
            href="/"
            className="ll-header-brand flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg"
            aria-label="LendLoop home"
            onPointerEnter={(e) => { if (e.pointerType === "mouse") setBrandHovered(true); }}
            onPointerLeave={() => setBrandHovered(false)}
            onFocus={() => setBrandHovered(true)}
            onBlur={() => setBrandHovered(false)}
          >
            <motion.span
              className="inline-flex"
              animate={{ rotate: !reduce && brandHovered ? 30 : 0 }}
              whileTap={reduce ? undefined : { scale: 0.92 }}
              transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 300, damping: 15 }}
            >
              <LoopEmblem className="h-8 w-8 sm:h-9 sm:w-9 text-ink" strokeWidth={7} />
            </motion.span>
            <span className="font-display whitespace-nowrap text-lg leading-none tracking-[-0.03em] sm:text-xl">LendLoop</span>
          </Link>
          <Suspense fallback={<div className="flex-1" />}>
            <HeaderNavigation />
          </Suspense>
        </div>
        <div className="ml-auto flex shrink-0 flex-nowrap items-center gap-2">
          {notifications}
          <ThemeToggle className="max-md:!hidden" />
          <div className="hidden md:contents">{adminButton}</div>
          <div className="ll-header-auth flex items-center justify-center gap-1 sm:gap-2">{auth}</div>
          <MobileMenu backendReady={backendReady} />
        </div>
      </div>
    </header>
  );
}
