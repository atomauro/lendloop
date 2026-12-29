"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeftRight,
  Hand,
  Inbox,
  LayoutGrid,
  Library,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";
import { Suspense, useCallback, useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";
import { AllTools } from "./AllTools";
import { LoopEmblem } from "./LoopEmblem";
import { IncomingRequests, MyListings, MyLoans, MyRequests } from "./MyViews";
import { BoardSkeleton } from "./Skeletons";
import { VerifiedBadge } from "./VerifiedBadge";
import { sileo } from "sileo";
import { LinkedTool } from "./LinkedTool";
import { BackButton } from "./BackButton";
import { ListingForm } from "./ListingForm";
import { Plus } from "lucide-react";

type Tab = "tools" | "listings" | "requests" | "incoming" | "loans";
const TABS: Tab[] = ["tools", "listings", "requests", "incoming", "loans"];

export function Board() {
  return (
    <Suspense fallback={<BoardSkeleton label="Loading the board…" />}>
      <BoardInner />
    </Suspense>
  );
}

function BoardInner() {
  const { isLoaded, isSignedIn } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  const storeUser = useMutation(api.users.store);
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tabParam = params.get("tab");
  const tab: Tab = (TABS as string[]).includes(tabParam ?? "") ? (tabParam as Tab) : "tools";
  const setTab = (next: Tab) => {
    const q = new URLSearchParams(params.toString());
    q.delete("view");
    q.delete("tool");
    q.delete("review");
    if (next === "tools") q.delete("tab");
    else q.set("tab", next);
    const qs = q.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const [syncError, setSyncError] = useState<string | null>(null);
  const [listingOpen, setListingOpen] = useState(false);
  const [listingSession, setListingSession] = useState(0);
  const reduce = useReducedMotion();

  const tools = useQuery(api.tools.listAll, isAuthenticated ? {} : "skip");
  const listings = useQuery(api.tools.myListings, isAuthenticated ? {} : "skip");
  const requests = useQuery(api.requests.myRequests, isAuthenticated ? {} : "skip");
  const incoming = useQuery(api.requests.incomingRequests, isAuthenticated ? {} : "skip");
  const loans = useQuery(api.loans.myLoans, isAuthenticated ? {} : "skip");

  const toolParam = params.get("tool");
  const closeLinkedTool = useCallback(() => {
    const q = new URLSearchParams(params.toString());
    q.delete("tool");
    const qs = q.toString();
    router.replace(qs ? pathname + "?" + qs : pathname, { scroll: false });
  }, [params, pathname, router]);

  const legacyAdminView = params.get("view") === "admin";
  const isAdminUser = me?.role === "admin";

  useEffect(() => {
    if (legacyAdminView && isAdminUser) router.replace("/admin");
  }, [legacyAdminView, isAdminUser, router]);

  useEffect(() => {
    if (!isAuthenticated) return;
    storeUser({}).catch(() => {
      const message = "Could not load your profile. Refresh to try again.";
      setSyncError(message);
      sileo.error({ title: "Profile unavailable", description: message });
    });
  }, [isAuthenticated, storeUser]);

  if (!isLoaded) return <BoardSkeleton label="Checking your account…" />;

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex md:mb-6"><BackButton fallback="/" label="Back to home" /></div>
      <div data-reveal className="surface grid md:grid-cols-[auto_1fr]">
        <div className="flex items-center justify-center border-b border-rule p-8 md:border-b-0 md:border-r">
          <LoopEmblem className="h-28 w-28 text-ink" strokeWidth={3} />
        </div>
        <div className="p-8 md:p-10">
          <p className="label text-acc">Members only</p>
          <h1 className="font-display mt-3 text-4xl leading-none">Sign in to lend or borrow</h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-2">
            The board, your listings, and requests are only available to signed-in neighbors.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/sign-in"
              className="inline-flex items-center gap-3 rounded-lg border border-acc bg-acc px-6 py-3 text-sm font-bold text-acc-ink transition-colors hover:border-acc-2 hover:bg-acc-2 active:translate-y-px"
            >
              Sign in <span aria-hidden>→</span>
            </Link>
            <Link
              href="/sign-up"
              className="inline-flex items-center rounded-lg border border-rule bg-elev px-6 py-3 text-sm font-semibold text-ink transition-colors hover:border-rule-hi"
            >
              Sign up
            </Link>
          </div>
        </div>
      </div>
      </div>
    );
  }

  if (syncError) return <div className="space-y-4"><BackButton fallback="/" /><p className="text-sm text-bad">{syncError}</p></div>;
  if (!me) return <BoardSkeleton label="Setting up your profile…" />;

  const tabs: { id: Tab; label: string; icon: LucideIcon; count: number }[] = [
    { id: "tools", label: "All tools", icon: LayoutGrid, count: tools?.length ?? 0 },
    { id: "listings", label: "My listings", icon: Library, count: listings?.length ?? 0 },
    { id: "requests", label: "My requests", icon: Hand, count: requests?.length ?? 0 },
    {
      id: "incoming",
      label: "Incoming",
      icon: Inbox,
      count: incoming?.filter((r) => r.status === "pending").length ?? 0,
    },
    { id: "loans", label: "Loans", icon: ArrowLeftRight, count: loans?.filter((l) => l.status === "active").length ?? 0 },
  ];

  const mobileCount = {
    tools: tools?.length,
    listings: listings?.length,
    requests: requests?.length,
    incoming: incoming?.filter((r) => r.status === "pending").length,
    loans: loans?.filter((l) => l.status === "active").length,
  }[tab];

  return (
    <div className="board-page space-y-4 md:space-y-8">
      <div data-reveal className="ll-hero flex items-center justify-between gap-3 md:grid md:grid-cols-[1fr_auto] md:items-end md:gap-4 md:border-b md:border-rule md:pb-6">
        <div>
          <p className="label hidden text-acc md:block">The board</p>
          <h1 className="font-display text-base leading-tight md:mt-2 md:text-[clamp(2.6rem,6vw,4.5rem)] md:leading-[0.95]">
            Hi <span className="hero-accent">{me.name}</span>
          </h1>
        </div>
        <p className="label flex shrink-0 flex-wrap items-center justify-end gap-1.5 text-ink-3 md:gap-2">
          {me.role === "admin" ? "Admin" : "Neighbor"}
          {me.trustedLender ? " · Trusted lender" : ""}
          <VerifiedBadge trusted={me.trustedLender} kycStatus={me.kycStatus} size={16} />
        </p>
      </div>

      {me.banned && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-bad-border bg-bad-bg px-4 py-3 text-sm text-bad">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            Your account is suspended, so listing, borrowing, likes, comments, and reviews are paused.
            {me.banReason ? ` Reason: ${me.banReason}` : ""}
          </p>
        </div>
      )}

      <div data-board-section className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-y border-rule py-3 md:hidden">
        {tab !== "tools" && (
          <div className="flex w-full">
            <BackButton onClick={() => setTab("tools")} label="All tools" ariaLabel="Back to all tools" />
          </div>
        )}
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="font-display truncate text-xl leading-tight text-ink">{tabs.find((t) => t.id === tab)?.label}</h2>
          <span className="shrink-0 rounded-full border border-rule bg-panel px-2 py-0.5 font-mono text-xs font-medium text-ink-2">
            {mobileCount === undefined ? "…" : mobileCount}
            {tab === "incoming" || tab === "loans"
              ? <span className="ml-1">{tab === "incoming" ? "pending" : "active"}</span>
              : <span className="sr-only"> items</span>}
          </span>
        </div>
        <button
          type="button"
          disabled={!!me.banned}
          onClick={() => { setListingSession((n) => n + 1); setListingOpen(true); }}
          aria-label="List a tool"
          className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-acc bg-acc px-3 text-sm font-semibold text-acc-ink transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> List a tool
        </button>
      </div>

      <div data-reveal role="tablist" aria-label="Board sections" className="board-tabs hidden gap-1 overflow-x-auto border-b border-rule md:flex">
        {tabs.map((t) => {
          const active = tab === t.id;
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`relative flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap px-3 pb-3 pt-1.5 font-mono text-[0.72rem] uppercase tracking-[0.12em] transition-colors ${
                active ? "text-acc" : "text-ink-2 hover:text-ink"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{t.label}</span>
              {t.count > 0 && (
                <span className={`tab-count ${active ? "is-active" : ""}`}>{t.count > 99 ? "99+" : t.count}</span>
              )}
              {active && (
                <motion.span
                  layoutId="board-tab"
                  className="absolute inset-x-1 bottom-0 h-[3px] rounded-full bg-acc"
                  transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 480, damping: 38 }}
                />
              )}
            </button>
          );
        })}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tab}
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
        >
          {tab === "tools" && <AllTools />}
          {tab === "listings" && <MyListings />}
          {tab === "requests" && <MyRequests />}
          {tab === "incoming" && <IncomingRequests />}
          {tab === "loans" && <MyLoans />}
        </motion.div>
      </AnimatePresence>
      {listingSession > 0 && (
        <ListingForm key={"mobile-listing-" + listingSession} open={listingOpen} onDone={() => setListingOpen(false)} />
      )}
      {toolParam && <LinkedTool key={toolParam} toolParam={toolParam} onClose={closeLinkedTool} />}
    </div>
  );
}
