"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { api } from "@/convex/_generated/api";
import { HeaderAuth } from "../HeaderAuth";
import { LoopEmblem } from "../LoopEmblem";
import { LoopLoader } from "../LoopLoader";
import { ThemeToggle } from "../ThemeToggle";
import { EmptyState } from "../EmptyState";
import { NotificationBell } from "../NotificationBell";
import { MobileMenu } from "../MobileMenu";
import { ScrollStrip } from "../ScrollStrip";

const AdminTabsSlot = createContext<HTMLDivElement | null>(null);

function subscribeMobile(cb: () => void) {
  const mq = window.matchMedia("(max-width: 767px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const mobileSnapshot = () => window.matchMedia("(max-width: 767px)").matches;
const serverSnapshot = () => false;

type AdminShellProps = {
  children: ReactNode;
  clerkEnabled: boolean;
  backHref?: string;
  backLabel?: string;
  title?: string;
};

export function AdminShell({ children, clerkEnabled, backHref, backLabel, title }: AdminShellProps) {
  const pathname = usePathname();
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const detail = pathname.startsWith("/admin/users/") ? "user" : pathname.startsWith("/admin/tools/") ? "tool" : null;
  const resolvedBack = backHref ?? (detail ? "/admin?tab=" + (detail === "user" ? "users" : "tools") : "/board");
  const resolvedLabel = backLabel ?? "Back";
  const resolvedTitle = title ?? (detail === "user" ? "User detail" : detail === "tool" ? "Tool detail" : "Admin");

  return (
    <AdminTabsSlot.Provider value={slot}>
    <div className="admin-console -mx-5 -mt-10 md:-mt-14">
      <header className="admin-header">
        <div className="admin-mobile-header mx-auto flex h-14 w-full max-w-7xl flex-nowrap items-center justify-between gap-2 px-4 md:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Link
              href={resolvedBack}
              aria-label={resolvedLabel + (detail ? " to admin" : " to board")}
              className="admin-back inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-rule bg-elev pl-2.5 pr-3 text-sm font-semibold text-ink transition-colors hover:bg-panel active:scale-[0.97]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{resolvedLabel}</span>
            </Link>
            <span className="min-w-0 truncate text-sm font-semibold text-ink">{resolvedTitle}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="ll-header-auth flex items-center justify-center"><HeaderAuth enabled={clerkEnabled} /></div>
            <MobileMenu admin />
          </div>
        </div>
        <div ref={setSlot} className="md:hidden" />
        <div className="hidden md:block">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/admin" className="flex items-center gap-2.5" aria-label="LendLoop admin console">
              <LoopEmblem className="h-8 w-8 text-ink" strokeWidth={7} />
              <span className="font-display text-lg leading-none tracking-[-0.03em]">LendLoop</span>
            </Link>
            <span className="admin-chip">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Admin console
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/board"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rule bg-elev px-3 text-sm font-semibold text-ink-2 transition-colors hover:border-rule-hi hover:text-ink"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to LendLoop</span>
            </Link>
            {clerkEnabled && <NotificationBell />}
            <ThemeToggle />
            <HeaderAuth enabled={clerkEnabled} />
          </div>
        </div>
        </div>
      </header>
      <div className="admin-content mx-auto max-w-7xl px-4 pb-12 pt-4 sm:px-6 md:pt-6">
        <AdminGate>{children}</AdminGate>
      </div>
    </div>
    </AdminTabsSlot.Provider>
  );
}

function AdminGate({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const storeUser = useMutation(api.users.store);
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const [synced, setSynced] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    storeUser({})
      .catch(() => undefined)
      .finally(() => setSynced(true));
  }, [isAuthenticated, storeUser]);

  if (isLoading || (isAuthenticated && (me === undefined || (me === null && !synced)))) {
    return (
      <div className="flex justify-center py-20">
        <LoopLoader label="Opening the admin console…" />
      </div>
    );
  }
  if (!isAuthenticated) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="Sign in to open the admin console"
        description="The admin console is only available to signed-in admins."
        action={{ label: "Sign in", href: "/sign-in" }}
        secondary={{ label: "Back to LendLoop", href: "/board" }}
      />
    );
  }
  if (!me || me.role !== "admin" || me.banned) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="Admins only"
        description="Your account does not have access to the admin console."
        action={{ label: "Back to LendLoop", href: "/board" }}
      />
    );
  }
  return <>{children}</>;
}

export type AdminTab = "overview" | "users" | "tools" | "kyc" | "audit";

export function AdminTabs({
  tab,
  onChange,
  tabs,
}: {
  tab: AdminTab;
  onChange: (t: AdminTab) => void;
  tabs: { id: AdminTab; label: string; icon: ReactNode; count?: number }[];
}) {
  const reduce = useReducedMotion();
  const slot = useContext(AdminTabsSlot);
  const mobile = useSyncExternalStore(subscribeMobile, mobileSnapshot, serverSnapshot);

  const renderTabs = (compact: boolean) => tabs.map((t) => {
    const active = t.id === tab;
    return (
      <button
        key={t.id}
        type="button"
        role="tab"
        aria-selected={active}
        onClick={() => onChange(t.id)}
        className={"relative flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition-colors " +
          (compact ? "min-h-11 touch-manipulation " : "") +
          (active ? "text-acc-ink" : "text-ink-2 hover:text-ink")}
      >
        {active && (
          <motion.span
            layoutId={compact ? "admin-tab-mobile-pill" : "admin-tab-pill"}
            className="absolute inset-0 rounded-lg bg-acc"
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 480, damping: 36 }}
          />
        )}
        <span className="relative z-10 inline-flex items-center gap-2">
          {t.icon}
          {compact && t.id === "kyc" ? "KYC" : t.label}
          {t.count !== undefined && t.count > 0 && (
            <span className={"tab-count " + (active ? "!bg-white/25 !text-acc-ink" : "")}>{t.count}</span>
          )}
        </span>
      </button>
    );
  });

  if (mobile) {
    const bar = (
      <ScrollStrip
        active={tab}
        role="tablist"
        aria-label="Admin sections"
        wrapperClassName="admin-mobile-tabs"
        className="flex gap-1 px-4 py-2"
      >
        {renderTabs(true)}
      </ScrollStrip>
    );
    return slot ? createPortal(bar, slot) : bar;
  }

  return (
    <div role="tablist" aria-label="Admin sections" className="admin-tabs flex gap-1 overflow-x-auto max-md:hidden">
      {renderTabs(false)}
    </div>
  );
}
