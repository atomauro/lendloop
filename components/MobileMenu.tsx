"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useConvexAuth, useQuery } from "convex/react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft, ArrowLeftRight, ChevronRight, FileText, Hand, History, Home, Inbox,
  LayoutDashboard, LayoutGrid, Library, Lock, LogIn, Menu, ScanFace, Shield,
  ShieldCheck, UserPlus, Users, Wrench, type LucideIcon,
} from "lucide-react";
import { Suspense, useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { Dialog } from "./Dialog";
import { ThemeToggle } from "./ThemeToggle";
import { useTheme } from "./ThemeProvider";

type MenuLink = { href: string; label: string; icon: LucideIcon; active?: boolean; badge?: ReactNode };

function readLink(href: string) {
  const [path, query = ""] = href.split("?");
  return { path, params: new URLSearchParams(query) };
}

export function MobileMenu({ admin = false, backendReady = true }: { admin?: boolean; backendReady?: boolean }) {
  return (
    <Suspense fallback={<span className="inline-block h-10 w-10 md:hidden" aria-hidden="true" />}>
      {backendReady ? <ConnectedMenu admin={admin} /> : <MenuDrawer admin={admin} me={null} />}
    </Suspense>
  );
}

function ConnectedMenu({ admin }: { admin: boolean }) {
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  return <MenuDrawer admin={admin} me={me ?? null} loading={!me && isAuthenticated} />;
}

function MenuDrawer({ admin, me, loading = false }: { admin: boolean; me: FunctionReturnType<typeof api.users.me>; loading?: boolean }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const reduce = useReducedMotion();
  const id = useId();
  const route = pathname + "?" + params.toString();
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = openedAt === route;
  const close = useCallback(() => setOpenedAt(null), []);

  if (openedAt !== null && openedAt !== route) setOpenedAt(null);

  useEffect(() => {
    if (!open) return;
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = () => { if (mq.matches) close(); };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [open, close]);

  const isAdmin = me?.role === "admin" && !me.banned;
  const boardTab = params.get("tab");
  const adminTab = params.get("tab") ?? "overview";

  function isCurrent(href: string) {
    const target = readLink(href);
    if (target.path !== pathname) return false;
    if (pathname === "/board") {
      const current = ["listings", "requests", "incoming", "loans"].includes(boardTab ?? "") ? boardTab : "tools";
      return current === (target.params.get("tab") ?? "tools");
    }
    if (pathname === "/admin") return adminTab === (target.params.get("tab") ?? "overview");
    return true;
  }

  const link = (href: string, label: string, icon: LucideIcon, badge?: ReactNode): MenuLink => ({
    href, label, icon, badge, active: isCurrent(href),
  });

  const themeRow = (
    <section className="border-t border-rule pt-4">
      <h3 className="ll-menu-heading">Appearance</h3>
      <ThemeRow />
    </section>
  );

  const legal = (
    <nav aria-label="Legal" className="flex flex-wrap items-center gap-x-4 border-t border-rule pt-2">
      {[
        { href: "/safety", label: "Safety", icon: Shield },
        { href: "/terms", label: "Terms", icon: FileText },
        { href: "/privacy", label: "Privacy", icon: Lock },
      ].map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} onClick={close} className="inline-flex min-h-10 items-center gap-1.5 text-xs font-medium text-ink-2 hover:text-ink">
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />{label}
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="shrink-0 md:hidden">
      <motion.button
        type="button"
        aria-label={admin ? "Admin menu" : "Menu"}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpenedAt(route)}
        whileTap={reduce ? undefined : { scale: 0.92 }}
        className="ll-menu-button inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-rule bg-elev text-ink transition-colors hover:border-rule-hi hover:bg-panel"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </motion.button>
      <Dialog id={id} variant="drawer" open={open} onClose={close} title={admin ? "Admin menu" : "Menu"}>
        <div className="space-y-4">
          {admin ? (
            <>
              <div className="flex min-h-11 items-center gap-2 text-sm font-medium text-ink-2">
                <ShieldCheck className="h-4 w-4 text-acc" aria-hidden="true" />
                Admin console
              </div>
              {isAdmin && (
                <nav aria-label="Admin menu sections">
                  <MenuList grid close={close} items={[
                    link("/admin", "Overview", LayoutDashboard),
                    link("/admin?tab=users", "Users", Users),
                    link("/admin?tab=tools", "Tools & Loans", Wrench),
                    link("/admin?tab=kyc", "KYC", ScanFace),
                    link("/admin?tab=audit", "Audit Log", History),
                  ]} />
                </nav>
              )}
              <nav aria-label="Leave admin console" className="border-t border-rule pt-4">
                <MenuList grid close={close} items={[
                  link("/board", "Back to Board", ArrowLeft),
                  link("/", "Home", Home),
                ]} />
              </nav>
              {themeRow}
            </>
          ) : (
            <>
              <nav aria-label="Quick navigation">
                <h3 className="ll-menu-heading">Explore</h3>
                <MenuList close={close} items={[
                  link("/", "Home", Home),
                  { ...link("/board", "Lending Board", LayoutGrid), active: pathname === "/board" },
                  ...(isAdmin ? [link("/admin", "Admin Console", ShieldCheck,
                    <span className="rounded-full bg-acc/10 px-2 py-0.5 text-[0.65rem] font-bold text-acc">Admin</span>)] : []),
                ]} />
              </nav>
              <nav aria-label="Board shortcuts" className="border-t border-rule pt-4">
                <h3 className="ll-menu-heading">Your board</h3>
                <MenuList grid close={close} items={[
                  link("/board", "All tools", LayoutGrid),
                  link("/board?tab=listings", "My listings", Library),
                  link("/board?tab=requests", "My requests", Hand),
                  link("/board?tab=incoming", "Incoming", Inbox),
                  link("/board?tab=loans", "Loans", ArrowLeftRight),
                ]} />
              </nav>
              {themeRow}
              <section className="border-t border-rule pt-4">
                <h3 className="ll-menu-heading">Account</h3>
                {me ? (
                  <div className="flex min-h-11 items-center gap-3 rounded-xl bg-panel px-3 py-2">
                    <span aria-hidden="true" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-acc/10 text-sm font-bold text-acc">
                      {me.name.trim().charAt(0).toUpperCase() || "N"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{me.name}</p>
                      <p className="truncate text-xs text-ink-3">{isAdmin ? "Administrator" : me.trustedLender ? "Trusted lender" : "Neighbor"}</p>
                    </div>
                  </div>
                ) : loading ? (
                  <p className="py-2 text-sm text-ink-3">Loading your account…</p>
                ) : (
                  <MenuList grid close={close} items={[
                    link("/sign-in", "Sign in", LogIn),
                    link("/sign-up", "Create account", UserPlus),
                  ]} />
                )}
              </section>
              {legal}
            </>
          )}
        </div>
      </Dialog>
    </div>
  );
}

function MenuList({ items, close, grid = false }: { items: MenuLink[]; close: () => void; grid?: boolean }) {
  return (
    <ul className={grid ? "grid grid-cols-2 gap-1.5" : "grid gap-1"}>
      {items.map(({ href, label, icon: Icon, active, badge }) => (
        <li key={href} className="min-w-0">
          <Link
            href={href}
            onClick={close}
            aria-current={active ? "page" : undefined}
            className={"flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors active:scale-[0.98] motion-reduce:active:scale-100 " +
              (active ? "bg-acc/10 text-acc" : grid ? "border border-rule bg-panel text-ink hover:bg-elev" : "text-ink hover:bg-panel")}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{label}</span>
            {badge}
            {!grid && <ChevronRight className="h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ThemeRow() {
  const { theme } = useTheme();
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-rule bg-panel px-3 py-1.5">
      <span className="text-sm font-medium text-ink">
        {theme === "dark" ? "Dark" : "Light"} theme
      </span>
      <ThemeToggle />
    </div>
  );
}
