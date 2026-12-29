"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useConvexAuth, useQuery } from "convex/react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeftRight, Hand, Inbox, LayoutGrid, Library, type LucideIcon } from "lucide-react";
import { Suspense } from "react";
import { api } from "@/convex/_generated/api";

type Item = { id: string; label: string; icon: LucideIcon; href: string; count?: number; countLabel?: string };
const TABS = ["tools", "listings", "requests", "incoming", "loans"];

/** Fixed thumb navigation for the lending board on phones and small tablets. */
export function MobileBottomNav() {
  return (
    <Suspense fallback={null}>
      <MobileBottomNavInner />
    </Suspense>
  );
}

function MobileBottomNavInner() {
  const { isAuthenticated } = useConvexAuth();
  const pathname = usePathname();
  const params = useSearchParams();
  const reduce = useReducedMotion();
  const onBoard = pathname === "/board";
  const enabled = isAuthenticated && onBoard;
  const me = useQuery(api.users.me, enabled ? {} : "skip");
  const incoming = useQuery(api.requests.incomingRequests, enabled ? {} : "skip");
  const loans = useQuery(api.loans.myLoans, enabled ? {} : "skip");

  if (!onBoard || !isAuthenticated || !me) return null;

  const requested = params.get("tab") ?? "tools";
  const tab = TABS.includes(requested) ? requested : "tools";
  const items: Item[] = [
    { id: "tools", label: "Browse", icon: LayoutGrid, href: "/board" },
    { id: "listings", label: "Listings", icon: Library, href: "/board?tab=listings" },
    { id: "requests", label: "Requests", icon: Hand, href: "/board?tab=requests" },
    { id: "incoming", label: "Incoming", icon: Inbox, href: "/board?tab=incoming",
      count: incoming?.filter((r) => r.status === "pending").length, countLabel: "pending" },
    { id: "loans", label: "Loans", icon: ArrowLeftRight, href: "/board?tab=loans",
      count: loans?.filter((l) => l.status === "active").length, countLabel: "active" },
  ];

  return (
    <nav className="mobile-bottom-nav z-40 md:hidden" aria-label="Board navigation">
      <ul className="mx-auto grid max-w-lg grid-cols-5 px-1.5">
        {items.map((item) => {
          const active = tab === item.id;
          const Icon = item.icon;
          const count = item.count ?? 0;
          return (
            <li key={item.id} className="min-w-0">
              <Link
                href={item.href}
                replace
                scroll={false}
                aria-current={active ? "page" : undefined}
                aria-label={count > 0 ? item.label + ", " + count + " " + item.countLabel : item.label}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  const header = document.querySelector(".ll-header");
                  const section = document.querySelector<HTMLElement>("[data-board-section]");
                  if (!section) return;
                  const top = header?.getBoundingClientRect().height ?? 56;
                  if (section.getBoundingClientRect().top < top) {
                    window.scrollTo({
                      top: window.scrollY + section.getBoundingClientRect().top - top - 8,
                      behavior: reduce ? "auto" : "smooth",
                    });
                  }
                }}
                className={"relative flex min-h-[60px] w-full touch-manipulation select-none flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-[11px] leading-none transition-colors max-[359px]:text-[10px] " +
                  (active ? "font-bold text-acc" : "font-medium text-ink-3 active:text-ink")}
              >
                <motion.span
                  className="relative inline-flex h-7 w-12 items-center justify-center"
                  whileTap={reduce ? undefined : { scale: 0.9 }}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-nav-pill"
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-acc/10"
                      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 480, damping: 36 }}
                    />
                  )}
                  <span className="relative inline-flex">
                    <Icon className="h-5 w-5" strokeWidth={active ? 2.3 : 1.8} aria-hidden="true" />
                    {count > 0 && (
                      <span className="mobile-nav-badge" aria-hidden="true">{count > 99 ? "99+" : count}</span>
                    )}
                  </span>
                </motion.span>
                <span className="relative max-w-full truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
