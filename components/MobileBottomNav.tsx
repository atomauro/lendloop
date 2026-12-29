"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useConvexAuth, useQuery } from "convex/react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeftRight, Hand, LayoutGrid, Library, ShieldCheck, type LucideIcon } from "lucide-react";
import { Suspense } from "react";
import { api } from "@/convex/_generated/api";

type Item = { id: string; label: string; icon: LucideIcon; href: string; count?: number };

/** Fixed thumb navigation for phones and small tablets. */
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
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const listings = useQuery(api.tools.myListings, isAuthenticated ? {} : "skip");
  const incoming = useQuery(api.requests.incomingRequests, isAuthenticated ? {} : "skip");
  const requests = useQuery(api.requests.myRequests, isAuthenticated ? {} : "skip");
  const loans = useQuery(api.loans.myLoans, isAuthenticated ? {} : "skip");

  const onBoard = pathname === "/board";
  const onAdmin = pathname.startsWith("/admin");
  if (!onBoard && !onAdmin) return null;
  if (!isAuthenticated || !me) return null;

  const tab = params.get("tab") ?? "tools";
  const pendingIncoming = incoming?.filter((r) => r.status === "pending").length ?? 0;
  const items: Item[] = [
    { id: "tools", label: "Catalog", icon: LayoutGrid, href: "/board?tab=tools" },
    { id: "listings", label: "Listings", icon: Library, href: "/board?tab=listings", count: listings?.length },
    {
      id: "requests",
      label: "Requests",
      icon: Hand,
      href: "/board?tab=requests",
      count: pendingIncoming || requests?.filter((r) => r.status === "pending").length,
    },
    { id: "loans", label: "Loans", icon: ArrowLeftRight, href: "/board?tab=loans", count: loans?.filter((l) => l.status === "active").length },
  ];
  if (me.role === "admin") items.push({ id: "admin", label: "Admin", icon: ShieldCheck, href: "/admin" });

  return (
    <nav className="mobile-bottom-nav md:hidden" aria-label="Quick navigation">
      <ul className="mx-auto flex max-w-lg items-stretch justify-around px-2 pt-1.5">
        {items.map((item) => {
          const active = item.id === "admin" ? onAdmin : onBoard && tab === item.id;
          const Icon = item.icon;
          return (
            <li key={item.id} className="flex-1">
              <Link
                href={item.href}
                scroll={false}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[0.62rem] font-semibold transition-colors ${
                  active ? "text-acc" : "text-ink-3"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-pill"
                    className="absolute inset-x-2 inset-y-0.5 rounded-xl bg-acc/10"
                    transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 480, damping: 36 }}
                  />
                )}
                <motion.span
                  className="relative"
                  animate={reduce ? undefined : { y: active ? -1 : 0, scale: active ? 1.08 : 1 }}
                  transition={{ type: "spring", stiffness: 500, damping: 26 }}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {!!item.count && item.count > 0 && (
                    <span className="mobile-nav-badge">{item.count > 99 ? "99+" : item.count}</span>
                  )}
                </motion.span>
                <span className="relative">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
