"use client";

import { useQuery } from "convex/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight, ArrowUpRight, Bell, CalendarCheck, ChevronLeft, ChevronRight,
  Heart, Search, ShieldCheck, X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import { CATEGORIES } from "@/lib/constants";
import { CategoryIcon } from "./CategoryIcon";
import { ScrollStrip } from "./ScrollStrip";
import { ToolCover } from "./ToolCover";
import { ToolCardsSkeleton } from "./Skeletons";
import { EmptyState } from "./EmptyState";
import { TrustedSeal, VerifiedBadge } from "./VerifiedBadge";
import { UserAvatar, UserPreviewCard } from "./UserPreviewCard";
import { RatingBadge } from "./SocialBits";
import { SetupNotice } from "@/components/SetupNotice";

export function HomeContent({ backendReady, clerkEnabled }: { backendReady: boolean; clerkEnabled: boolean }) {
  return backendReady ? <LiveHome clerkEnabled={clerkEnabled} /> : (
    <>
      <Hero clerkEnabled={clerkEnabled} />
      <section id="shelf" className="scroll-mt-24"><SetupNotice /></section>
      <HowItWorks clerkEnabled={clerkEnabled} />
    </>
  );
}

type PublicTool = NonNullable<ReturnType<typeof usePublicTools>>[number];
function usePublicTools() {
  return useQuery(api.tools.listPublicAvailable, {});
}

function Hero({ clerkEnabled, children }: { clerkEnabled: boolean; children?: ReactNode }) {
  return (
    <section className="ll-hero grid min-w-0 items-center gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-14 lg:py-4">
      <div className="min-w-0">
        <p data-reveal className="label inline-flex items-center gap-2 text-acc">
          <span className="h-1.5 w-1.5 rounded-full bg-acc" aria-hidden="true" />
          The neighborhood lending board
        </p>
        <h1 data-reveal className="font-display mt-5 text-[clamp(2.65rem,5.4vw,4.8rem)] text-balance leading-[1.04] font-bold tracking-[-0.035em]">
          Borrow what you need.
          <br />
          <span className="hero-accent">Lend what you don&apos;t.</span>
        </h1>
        <div data-reveal className="mt-7 flex flex-col gap-6 border-t border-rule pt-6">
          <p className="max-w-xl text-base leading-relaxed text-ink-2">
            The tools you need are already on your street. Borrow a drill, a mixer, or a tent from a neighbor,
            and share the things sitting in your own garage. No buying a ladder for one afternoon.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <a href="#shelf" className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-acc bg-acc px-5 py-3 text-sm font-semibold text-acc-ink transition hover:bg-acc-2">
              Explore the shelf <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <PublicCta clerkEnabled={clerkEnabled} />
          </div>
          <p className="mono flex flex-wrap gap-x-4 gap-y-1 text-[0.68rem] text-ink-3">
            <span>No borrowing fees</span><span aria-hidden="true">·</span><span>Owners approve every loan</span>
          </p>
        </div>
      </div>
      {children}
    </section>
  );
}

function availabilityLabel(a: PublicTool["availability"]) {
  return a === "available" ? "Available" : a === "reserved" ? "Booked on some dates" : "Currently on loan";
}

function LiveHome({ clerkEnabled }: { clerkEnabled: boolean }) {
  const tools = usePublicTools();
  const stats = useQuery(api.tools.getPublicStats, {});
  const reduce = useReducedMotion();
  const [category, setCategory] = useState<string>("");
  const [search, setSearch] = useState("");
  const [featuredIndex, setFeaturedIndex] = useState(0);

  const featured = useMemo(() => {
    if (!tools) return [];
    return [...tools]
      .filter((t) => t.mediaUrls.some((m) => m.kind === "image"))
      .sort((a, b) =>
        Number(b.ownerTrusted) - Number(a.ownerTrusted) ||
        (b.avgRating ?? 0) - (a.avgRating ?? 0) ||
        b.reviewCount - a.reviewCount ||
        a.name.localeCompare(b.name),
      )
      .slice(0, 4);
  }, [tools]);
  const spot = featured.length ? featured[featuredIndex % featured.length] : undefined;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (tools ?? []).filter((t) =>
      (!category || t.category === category) &&
      (!q || [t.name, t.category, t.ownerName].some((v) => v.toLowerCase().includes(q))),
    );
  }, [tools, category, search]);

  const [limit, setLimit] = useState(9);

  function changeCategory(next: string) {
    setCategory(next);
    setLimit(9);
  }

  return (
    <>
      <Hero clerkEnabled={clerkEnabled}>
        {tools === undefined ? (
          <div className="surface overflow-hidden p-3" aria-label="Loading featured listing">
            <div className="ll-skeleton aspect-[16/10] w-full" />
            <div className="ll-skeleton mt-4 h-6 w-2/3" />
            <div className="ll-skeleton mt-3 h-4 w-1/2" />
          </div>
        ) : spot ? (
          <motion.aside
            aria-label="Featured shelf spotlight"
            initial={reduce ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="home-spotlight relative min-w-0"
          >
            <div className="surface relative overflow-hidden !rounded-2xl">
              <div className="flex items-center justify-between gap-3 border-b border-rule px-4 py-3">
                <span className="label flex items-center gap-2 text-ink-2">
                  <span className="relative flex h-2 w-2" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-good opacity-50 motion-safe:animate-ping" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-good" />
                  </span>
                  Featured on the shelf
                </span>
                {featured.length > 1 && (
                  <div className="flex items-center gap-1">
                    <span className="mono mr-1 text-[0.68rem] tabular-nums text-ink-3">{(featuredIndex % featured.length) + 1} / {featured.length}</span>
                    <button type="button" aria-label="Previous featured tool"
                      onClick={() => setFeaturedIndex((i) => (i - 1 + featured.length) % featured.length)}
                      className="home-icon-button"><ChevronLeft className="h-4 w-4" /></button>
                    <button type="button" aria-label="Next featured tool"
                      onClick={() => setFeaturedIndex((i) => (i + 1) % featured.length)}
                      className="home-icon-button"><ChevronRight className="h-4 w-4" /></button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:grid-cols-1">
                <div className="relative min-w-0 md:!h-auto">
                  <div className="absolute inset-0 md:static md:inset-auto [&>div]:!h-full">
                    <ToolCover key={spot._id} media={spot.mediaUrls} category={spot.category} name={spot.name} priority
                      className="home-spotlight-cover" />
                  </div>
                </div>
                <div className="min-w-0 space-y-3 p-3.5 md:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="label category-tag inline-flex items-center gap-1.5 capitalize">
                      <CategoryIcon category={spot.category} className="h-3.5 w-3.5" />{spot.category}
                    </span>
                    <RatingBadge avg={spot.avgRating} count={spot.reviewCount} />
                  </div>
                  <h2 className="font-display break-words text-lg leading-tight font-semibold tracking-tight md:text-2xl">
                    <Link href={"/board?tool=" + spot._id} className="hover:text-acc">{spot.name}</Link>
                  </h2>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <UserPreviewCard source={{ kind: "tool", id: spot._id }} name={spot.ownerName} className="text-xs text-ink-2">
                      <UserAvatar name={spot.ownerName} className="h-7 w-7 text-[0.65rem]" />
                      <span className="truncate">{spot.ownerName}</span>
                      <VerifiedBadge trusted={spot.ownerTrusted} kycStatus={spot.ownerKycStatus} size={15} compactKyc />
                    </UserPreviewCard>
                    <Link href={"/board?tool=" + spot._id}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rule-hi bg-panel px-3 py-2 text-xs font-semibold text-ink transition hover:border-acc hover:text-acc">
                      View listing <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </motion.aside>
        ) : (
          <div className="surface p-8 text-center">
            <p className="font-display text-2xl">Your shelf could start here</p>
            <Link href="/board?tab=listings" className="mt-3 inline-flex text-sm text-acc">List a tool</Link>
          </div>
        )}
      </Hero>

      <section aria-label="LendLoop at a glance" className="surface overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { value: stats ? String(stats.tools) : null, label: "Live tools on the shelf", detail: "Current listings" },
            { value: stats ? String(stats.verifiedNeighbors) : null, label: "Verified & trusted neighbors", detail: "Identity or lender verified" },
            { value: stats ? String(stats.completedLoans) : null, label: "Completed loans",
              detail: stats?.avgRating != null ? `${stats.avgRating.toFixed(1)} ★ average · ${stats.reviewCount} reviews` : "Returned to their owners" },
            { value: "60", label: "Days maximum loan", detail: "Choose dates that work" },
            { value: "$0", label: "Borrowing fees", detail: "Shared between neighbors" },
          ].map((item, i) => (
            <div key={item.label} className={`home-stat min-w-0 p-4 md:p-5 ${i === 4 ? "col-span-2 sm:col-span-1" : ""}`}>
              {item.value === null ? <div className="ll-skeleton h-9 w-12" /> :
                <p className="font-display text-3xl leading-none font-semibold tracking-tight tabular-nums md:text-4xl">{item.value}</p>}
              <p className="mt-2 text-xs font-medium text-ink">{item.label}</p>
              <p className="mono mt-1 text-[0.65rem] text-ink-3">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="shelf" data-reveal className="min-w-0 scroll-mt-24 space-y-5">
        <div className="flex flex-col gap-4 border-b border-rule pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="label mb-2 text-acc">The neighborhood shelf</p>
            <h2 className="font-display text-3xl leading-[1.15] tracking-tight sm:text-4xl">On the shelf today</h2>
          </div>
          <Link href="/board" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-acc">
            Open the full board <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="relative w-full sm:max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <label htmlFor="home-search" className="sr-only">Search the shelf</label>
            <input id="home-search" type="search" value={search}
              onChange={(e) => { setSearch(e.target.value); setLimit(9); }}
              placeholder="What do you need to borrow?"
              className="h-11 w-full rounded-lg border border-rule bg-elev pl-10 pr-10 text-base text-ink outline-none transition focus:border-acc focus:ring-2 focus:ring-acc/20 sm:text-sm [&::-webkit-search-cancel-button]:hidden" />
            {search && (
              <button type="button" onClick={() => setSearch("")} aria-label="Clear search"
                className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-ink-3 hover:text-ink">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <ScrollStrip active={category} className="flex max-w-full gap-2 px-1 pb-1 lg:flex-wrap" wrapperClassName="-mx-1" role="group" aria-label="Filter by category">
            {["", ...CATEGORIES].map((c) => {
              const active = category === c;
              const count = tools ? (c ? tools.filter((t) => t.category === c).length : tools.length) : undefined;
              return (
                <button key={c || "all"} type="button" aria-pressed={active} onClick={() => changeCategory(c)}
                  className={`relative inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full md:min-h-9 border px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                    active ? "border-acc text-acc-ink" : "border-rule bg-elev text-ink-2 hover:border-rule-hi hover:text-ink"
                  }`}>
                  {active && <motion.span layoutId="home-category" className="absolute -inset-px rounded-full bg-acc"
                    transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 450, damping: 36 }} />}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {c && <CategoryIcon category={c} className="h-3.5 w-3.5" />}
                    {c || "All tools"}
                    <span className="mono text-[0.65rem] opacity-75">{count ?? "–"}</span>
                  </span>
                </button>
              );
            })}
          </ScrollStrip>
        </div>

        <p className="mono text-[0.68rem] text-ink-3" aria-live="polite">
          {tools ? `${filtered.length} tool${filtered.length === 1 ? "" : "s"}${category || search ? " found" : " on the shelf"}` : "Checking the shelves…"}
        </p>

        {tools === undefined ? (
          <ToolCardsSkeleton variant="public" label="Checking the shelves…" />
        ) : filtered.length === 0 ? (
          tools.length === 0 ? (
            <EmptyState title="Nothing on the shelf right now"
              description="There are no active listings at the moment. Sign in to share something with your neighbors."
              action={{ label: "Sign in to lend a tool", href: "/sign-in" }} />
          ) : (
            <div className="surface flex flex-col items-center gap-3 px-5 py-12 text-center">
              <Search className="h-6 w-6 text-ink-3" aria-hidden="true" />
              <p className="font-display text-xl">No matching tools</p>
              <p className="text-sm text-ink-2">Try another search or choose a different category.</p>
              <button type="button" onClick={() => { setSearch(""); setCategory(""); setLimit(9); }}
                className="cursor-pointer rounded-lg border border-rule px-4 py-2 text-sm font-medium hover:border-rule-hi">Clear filters</button>
            </div>
          )
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
              <AnimatePresence initial={false}>
                {filtered.slice(0, limit).map((tool) => (
                  <motion.li key={tool._id} layout={!reduce}
                    initial={reduce ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduce ? undefined : { opacity: 0, scale: 0.98 }}
                    transition={{ duration: reduce ? 0 : 0.25 }}
                    whileHover={reduce ? undefined : { y: -3 }}
                    className="tool-card group flex min-w-0 flex-col overflow-hidden">
                    <div className="relative">
                      <ToolCover media={tool.mediaUrls} category={tool.category} name={tool.name} />
                      <span className="label category-tag pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 !bg-elev/90 backdrop-blur-sm">
                        <CategoryIcon category={tool.category} className="h-3.5 w-3.5" />{tool.category}
                      </span>
                      <span className="media-chip pointer-events-none absolute right-2.5 top-2.5" aria-label={`${tool.likeCount} likes`}>
                        <Heart className="h-3 w-3" aria-hidden="true" />{tool.likeCount}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-display min-w-0 break-words text-xl leading-tight">
                          <Link href={"/board?tool=" + tool._id} className="transition-colors hover:text-acc">{tool.name}</Link>
                        </h3>
                        <RatingBadge avg={tool.avgRating} count={tool.reviewCount} className="mt-0.5 shrink-0" />
                      </div>
                      <p className="mono mt-2 flex items-center gap-1.5 text-[0.68rem] text-ink-3">
                        <span className={`h-1.5 w-1.5 rounded-full ${tool.availability === "available" ? "bg-good" : "bg-star"}`} aria-hidden="true" />
                        {availabilityLabel(tool.availability)}
                      </p>
                      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                        <UserPreviewCard source={{ kind: "tool", id: tool._id }} name={tool.ownerName} className="!min-w-0 !flex-1 !gap-1.5 text-xs text-ink-2">
                          <UserAvatar name={tool.ownerName} className="h-6 w-6 text-[0.6rem]" />
                          <span className="truncate">{tool.ownerName}</span>
                          <VerifiedBadge trusted={tool.ownerTrusted} kycStatus={tool.ownerKycStatus} size={14} compactKyc />
                        </UserPreviewCard>
                        <Link href={"/board?tool=" + tool._id} aria-label={`View ${tool.name}`}
                          className="home-icon-button !h-9 !w-9 shrink-0">
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
            {filtered.length > limit && (
              <div className="flex justify-center pt-2">
                <button type="button" onClick={() => setLimit((n) => n + 9)}
                  className="cursor-pointer rounded-lg border border-rule bg-elev px-5 py-3 text-sm font-semibold text-ink transition hover:border-rule-hi">
                  Show more tools <span className="mono ml-1 text-xs text-ink-3">({filtered.length - limit})</span>
                </button>
              </div>
            )}
          </>
        )}
      </section>

      <HowItWorks clerkEnabled={clerkEnabled} />
    </>
  );
}

function HowItWorks({ clerkEnabled }: { clerkEnabled: boolean }) {
  const steps = [
    { Icon: Search, n: "01", t: "Find it nearby", d: "Browse photos, check dates on the calendar, and ask the owner anything before you decide." },
    { Icon: CalendarCheck, n: "02", t: "Agree on a handoff", d: "Choose your dates and a pickup window. The owner reviews and approves your request." },
    { Icon: ArrowRight, n: "03", t: "Return it and review", d: "Bring the tool back when you're done. Share a verified review to help the next neighbor." },
  ];
  const trust = [
    { icon: <ShieldCheck className="h-5 w-5 text-good" aria-hidden="true" />, t: "Identity checks", d: "Neighbors can verify their identity with Didit KYC." },
    { icon: <TrustedSeal size={20} />, t: "Trusted Lender seals", d: "Recognizable blue seals mark lenders trusted on LendLoop." },
    { icon: <CalendarCheck className="h-5 w-5 text-acc" aria-hidden="true" />, t: "Owner-approved dates", d: "Nothing is booked until the owner accepts your request." },
    { icon: <Bell className="h-5 w-5 text-acc" aria-hidden="true" />, t: "Real-time updates", d: "Get notified about requests, approvals, replies, and returns." },
  ];
  return (
    <>
      <section id="how-it-works" data-reveal className="scroll-mt-24 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="label mb-2 text-acc">Simple from the start</p>
            <h2 className="font-display text-3xl leading-tight tracking-tight sm:text-4xl">How sharing works</h2>
          </div>
          <Link href="/board" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-acc">
            Go to the board <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <ol className="grid gap-3 md:grid-cols-3">
          {steps.map(({ Icon, n, t, d }) => (
            <li key={n} className="surface relative p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-rule bg-panel text-acc">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="mono text-xs text-ink-3">{n}</span>
              </div>
              <h3 className="font-display mt-5 text-xl font-semibold">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section data-reveal aria-label="Trust and safety" className="home-trust overflow-hidden rounded-2xl border border-rule">
        <div className="flex flex-col gap-4 p-5 sm:p-7 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="label mb-2 text-acc">Built on trust</p>
            <h2 className="font-display text-2xl leading-tight tracking-tight sm:text-3xl">Know who you&apos;re sharing with.</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/safety" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-rule-hi bg-elev px-4 py-2 text-sm font-medium text-ink hover:border-acc">
              Safety guide <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href={clerkEnabled ? "/sign-in" : "/board"} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-acc bg-acc px-4 py-2 text-sm font-semibold text-acc-ink hover:bg-acc-2">
              Join your neighbors <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-1 border-t border-rule sm:grid-cols-2 lg:grid-cols-4">
          {trust.map((item) => (
            <div key={item.t} className="home-trust-item flex gap-3 p-5">
              <span className="mt-0.5 shrink-0">{item.icon}</span>
              <div>
                <h3 className="text-sm font-semibold text-ink">{item.t}</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-2">{item.d}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

export function PublicCta({ clerkEnabled }: { clerkEnabled: boolean }) {
  return (
    <Link
      href={clerkEnabled ? "/sign-in" : "/board"}
      className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-rule bg-elev px-5 py-3 text-sm font-semibold text-ink transition-colors hover:border-rule-hi"
    >
      {clerkEnabled ? "Sign in to share" : "Open the board"}
    </Link>
  );
}
