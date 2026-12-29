"use client";

import { Select } from "@/components/Select";

import { useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpDown,
  CalendarCheck,
  CalendarDays,
  Heart,
  PackageOpen,
  Plus,
  Search,
  SlidersHorizontal,
  Video,
  X,
} from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { daysInclusive } from "@/lib/calendar";
import { CATEGORIES, CONDITIONS, errorMessage, formatDate, type Category, type Condition } from "@/lib/constants";
import { AvailabilityCalendar, type DateSelection } from "./AvailabilityCalendar";
import { PickupWindowPicker } from "./LoanTimeline";
import type { PickupWindow } from "@/lib/loanTiming";
import { CategoryIcon } from "./CategoryIcon";
import { ScrollStrip } from "./ScrollStrip";
import { Dialog } from "./Dialog";
import { isOverlap, notifyPromise, notifyWarning } from "./feedback";
import { ToolCardsSkeleton } from "./Skeletons";
import { LikeButton, RatingBadge } from "./SocialBits";
import { ToolCover } from "./ToolCover";
import { ToolDetailModal } from "./ToolDetailModal";
import { EmptyState } from "./EmptyState";
import { VerifiedBadge } from "./VerifiedBadge";
import { UserAvatar, UserPreviewCard } from "./UserPreviewCard";
import { Badge, Button, SectionTitle, inputClass, statusTone } from "./ui";

type Sort = "newest" | "liked" | "rated";

export function AllTools() {
  const tools = useQuery(api.tools.listAll, {});
  const [category, setCategory] = useState<Category | "">("");
  const [condition, setCondition] = useState<Condition | "">("");
  const [search, setSearch] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [videoOnly, setVideoOnly] = useState(false);
  const [sort, setSort] = useState<Sort>("newest");
  const [requesting, setRequesting] = useState<{ id: Id<"tools">; name: string } | null>(null);
  const [borrowOpen, setBorrowOpen] = useState(false);
  const [borrowSession, setBorrowSession] = useState(0);
  const [detail, setDetail] = useState<Id<"tools"> | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [returnToDetail, setReturnToDetail] = useState(false);
  const reduce = useReducedMotion();

  function openBorrow(tool: { id: Id<"tools">; name: string }) {
    setReturnToDetail(false);
    setRequesting(tool);
    setBorrowSession((n) => n + 1);
    setBorrowOpen(true);
  }

  const filtered = useMemo(() => {
    if (!tools) return [];
    const q = search.trim().toLowerCase();
    const rows = tools.filter((t) => {
      if (category && t.category !== category) return false;
      if (condition && t.condition !== condition) return false;
      if (availableOnly && t.availability !== "available") return false;
      if (savedOnly && !t.likedByMe) return false;
      if (videoOnly && !t.mediaUrls.some((m) => m.kind === "video")) return false;
      if (q) {
        const hay = `${t.name} ${t.description} ${t.category} ${t.ownerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const sorted = [...rows];
    if (sort === "liked") sorted.sort((a, b) => b.likeCount - a.likeCount || a.name.localeCompare(b.name));
    else if (sort === "rated")
      sorted.sort((a, b) => (b.avgRating ?? -1) - (a.avgRating ?? -1) || b.reviewCount - a.reviewCount);
    // newest: listAll is alphabetical; use id creation isn't returned, keep stable name order reversed by nothing.
    return sorted;
  }, [tools, category, condition, search, availableOnly, savedOnly, videoOnly, sort]);

  const activeFilters =
    (category ? 1 : 0) +
    (condition ? 1 : 0) +
    (search.trim() ? 1 : 0) +
    (availableOnly ? 1 : 0) +
    (savedOnly ? 1 : 0) +
    (videoOnly ? 1 : 0) +
    (sort !== "newest" ? 1 : 0);

  function clearFilters() {
    setCategory("");
    setCondition("");
    setSearch("");
    setAvailableOnly(false);
    setSavedOnly(false);
    setVideoOnly(false);
    setSort("newest");
  }

  const drawerFilterCount = activeFilters - (search.trim() ? 1 : 0);

  const filters: (Category | "")[] = ["", ...CATEGORIES];

  return (
    <section className="space-y-6">
      <SectionTitle
        className="hidden md:!flex"
        meta={
          tools
            ? `${filtered.length} of ${tools.length} listing${tools.length === 1 ? "" : "s"}`
            : undefined
        }
      >
        All tools
      </SectionTitle>

      <div className="surface space-y-3 p-3 sm:p-4">
        <div className="board-filter-row flex gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <label htmlFor="tool-search" className="sr-only">
              Search tools
            </label>
            <input
              id="tool-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by tool, description, category, or neighbor"
              className="field !mt-0 pl-9 pr-9"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-ink-3 hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <label className="relative flex items-center">
            <span className="sr-only">Sort</span>
            <ArrowUpDown className="pointer-events-none absolute left-3 h-4 w-4 text-ink-3" aria-hidden="true" />
            <Select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="field !mt-0 cursor-pointer pl-9 sm:w-52"
            >
              <option value="newest">Newest</option>
              <option value="liked">Most liked</option>
              <option value="rated">Top rated</option>
            </Select>
          </label>
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            aria-haspopup="dialog"
            className="relative inline-flex h-[42px] shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-rule bg-elev px-3 text-sm font-semibold text-ink md:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Filters
            {drawerFilterCount > 0 && <span className="tab-count is-active">{drawerFilterCount}</span>}
          </button>
        </div>

        <ScrollStrip
          active={category}
          role="group"
          aria-label="Filter by category"
          wrapperClassName="md:hidden ll-strip-surface"
          className="flex gap-2 py-0.5"
        >
          {filters.map((c) => {
            const active = category === c;
            return (
              <button
                key={c || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(c)}
                className={"inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-medium capitalize transition-colors " +
                  (active ? "border-acc bg-acc text-acc-ink" : "border-rule bg-elev text-ink-2 hover:border-rule-hi hover:text-ink")}
              >
                {c && <CategoryIcon category={c} className="h-3.5 w-3.5" />}
                {c || "All tools"}
              </button>
            );
          })}
        </ScrollStrip>

        <div className="hidden space-y-3 md:block">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
            {filters.map((c) => {
              const active = category === c;
              return (
                <button
                  key={c || "all"}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(c)}
                  className={`relative inline-flex items-center gap-1.5 rounded-lg border bg-elev px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors ${
                    active ? "border-acc text-acc-ink" : "border-rule text-ink-2 hover:border-rule-hi hover:text-ink"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="category-pill"
                      className="absolute inset-0 rounded-[7px] bg-acc"
                      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 36 }}
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {c && <CategoryIcon category={c} className="h-3.5 w-3.5" />}
                    {c || "All"}
                  </span>
                </button>
              );
            })}
            <label htmlFor="category" className="sr-only">
              Category
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value as Category | "")}
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
            >
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="condition-filter">
              Condition
            </label>
            <Select
              id="condition-filter"
              value={condition}
              onChange={(e) => setCondition(e.target.value as Condition | "")}
              className="field !mt-0 !w-auto cursor-pointer !py-1.5 text-sm"
            >
              <option value="">Any condition</option>
              {CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <ToggleChip active={availableOnly} onClick={() => setAvailableOnly((v) => !v)} icon={<CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />}>
              Available now
            </ToggleChip>
            <ToggleChip active={savedOnly} onClick={() => setSavedOnly((v) => !v)} icon={<Heart className={`h-3.5 w-3.5 ${savedOnly ? "fill-current" : ""}`} aria-hidden="true" />}>
              Saved / Liked
            </ToggleChip>
            <ToggleChip active={videoOnly} onClick={() => setVideoOnly((v) => !v)} icon={<Video className="h-3.5 w-3.5" aria-hidden="true" />}>
              With video
            </ToggleChip>
            {activeFilters > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-ink-2 hover:text-acc"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear filters
              </button>
            )}
          </div>
          <p className="mono text-[0.68rem] text-ink-3" aria-live="polite">
            {tools ? `${filtered.length} result${filtered.length === 1 ? "" : "s"}` : "Loading…"}
          </p>
        </div>
        <p className="mono text-[0.68rem] text-ink-3 md:hidden" aria-live="polite">
          {tools ? `${filtered.length} result${filtered.length === 1 ? "" : "s"}` : "Loading…"}
          {drawerFilterCount > 0 ? ` · ${drawerFilterCount} filter${drawerFilterCount === 1 ? "" : "s"} on` : ""}
        </p>
      </div>

      <Dialog
        mobileBack
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filter tools"
        description={tools ? `${filtered.length} of ${tools.length} listings match.` : undefined}
        size="sm"
      >
        <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
          {filters.map((c) => {
            const active = category === c;
            return (
              <button
                key={c || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(c)}
                className={`relative inline-flex items-center gap-1.5 rounded-lg border bg-elev px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors ${
                  active ? "border-acc text-acc-ink" : "border-rule text-ink-2 hover:border-rule-hi hover:text-ink"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="category-pill"
                    className="absolute inset-0 rounded-[7px] bg-acc"
                    transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 36 }}
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  {c && <CategoryIcon category={c} className="h-3.5 w-3.5" />}
                  {c || "All"}
                </span>
              </button>
            );
          })}
          <label htmlFor="category" className="sr-only">
            Category
          </label>
          <select
            id="category"
            value={category}
            onChange={(e) => setCategory(e.target.value as Category | "")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
          >
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="condition-filter">
            Condition
          </label>
          <Select
            id="condition-filter"
            value={condition}
            onChange={(e) => setCondition(e.target.value as Condition | "")}
            className="field !mt-0 !w-auto cursor-pointer !py-1.5 text-sm"
          >
            <option value="">Any condition</option>
            {CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <ToggleChip active={availableOnly} onClick={() => setAvailableOnly((v) => !v)} icon={<CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />}>
            Available now
          </ToggleChip>
          <ToggleChip active={savedOnly} onClick={() => setSavedOnly((v) => !v)} icon={<Heart className={`h-3.5 w-3.5 ${savedOnly ? "fill-current" : ""}`} aria-hidden="true" />}>
            Saved / Liked
          </ToggleChip>
          <ToggleChip active={videoOnly} onClick={() => setVideoOnly((v) => !v)} icon={<Video className="h-3.5 w-3.5" aria-hidden="true" />}>
            With video
          </ToggleChip>
          {activeFilters > 0 && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-ink-2 hover:text-acc"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear filters
            </button>
          )}
        </div>
        <p className="hidden" aria-live="polite">
          {tools ? `${filtered.length} result${filtered.length === 1 ? "" : "s"}` : "Loading…"}
        </p>
          <div className="flex gap-2 border-t border-rule pt-4">
            <Button variant="secondary" onClick={clearFilters}>
              Clear filters
            </Button>
            <Button onClick={() => setFiltersOpen(false)}>Show {filtered.length} tool{filtered.length === 1 ? "" : "s"}</Button>
          </div>
        </div>
      </Dialog>

      {tools === undefined ? (
        <ToolCardsSkeleton label="Loading tools…" />
      ) : filtered.length === 0 ? (
        tools.length === 0 ? (
          <EmptyState
            icon={PackageOpen}
            title="The shelf is empty for now"
            description="No tools have been listed yet. Be the first neighbor to share a drill, a ladder, or a tent."
            action={{ label: "List a tool", href: "/board?tab=listings", icon: Plus }}
          />
        ) : (
          <EmptyState
            icon={Search}
            title={category ? "No tools in this category yet." : "No tools match these filters"}
            description="Try a different word, or clear the filters to see everything neighbors are sharing."
            action={{ label: "Clear filters", onClick: clearFilters, icon: X }}
          />
        )
      ) : (
        <motion.ul layout className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout" initial={false}>
            {filtered.map((tool, i) => (
              <motion.li
                layout
                key={tool._id}
                initial={reduce ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.35, delay: Math.min(i, 9) * 0.04, ease: [0.2, 0.8, 0.2, 1] }}
                whileHover={reduce ? undefined : { y: -3 }}
                whileTap={reduce || (tool.mediaUrls?.length ?? 0) > 1 ? undefined : { scale: 0.99 }}
                className="tool-card group flex flex-col overflow-hidden"
              >
                <div className="relative">
                  <div
                    className="block w-full cursor-pointer text-left"
                    onClick={() => {
                      setDetail(tool._id);
                      setDetailOpen(true);
                    }}
                  >
                    <ToolCover media={tool.mediaUrls} category={tool.category} name={tool.name} priority={i < 2} />
                  </div>
                  <div className="absolute right-2.5 top-2.5">
                    <LikeButton floating toolId={tool._id} toolName={tool.name} liked={tool.likedByMe} count={tool.likeCount} />
                  </div>
                  <span className="label category-tag absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 !bg-elev/90 backdrop-blur-sm">
                    <CategoryIcon category={tool.category} className="h-3.5 w-3.5" />
                    {tool.category}
                  </span>
                </div>
                <div className="flex flex-1 flex-col px-4 pb-4 pt-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      className="min-w-0 cursor-pointer text-left"
                      onClick={() => {
                        setDetail(tool._id);
                        setDetailOpen(true);
                      }}
                    >
                      <p className="font-display text-xl leading-[1.2] hover:text-acc">{tool.name}</p>
                    </button>
                    <RatingBadge avg={tool.avgRating} count={tool.reviewCount} className="mt-1 shrink-0" />
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <Badge tone={statusTone(tool.availability)}>{tool.availability}</Badge>
                    <span className="mono text-[0.68rem] text-ink-3">{tool.condition}</span>
                  </div>
                  <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-ink-2">{tool.description}</p>
                  <p className="mono mt-3 border-t border-rule pt-2.5 text-[0.7rem] text-ink-2">
                    <span className="uppercase tracking-[0.12em] text-ink-3">Owner </span>
                    <UserPreviewCard source={{ kind: "tool", id: tool._id }} name={tool.ownerName} className="!gap-1.5">
                      <UserAvatar name={tool.ownerName} className="h-5 w-5 text-[0.55rem]" />
                      <span className="inline-flex flex-wrap items-center gap-1.5 align-middle">
                        {tool.isMine ? "you" : tool.ownerName}
                        <VerifiedBadge trusted={tool.ownerTrusted} kycStatus={tool.ownerKycStatus} size={15} compactKyc />
                      </span>
                    </UserPreviewCard>
                  </p>
                  <div className="mt-auto flex flex-wrap gap-2 pt-3">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setDetail(tool._id);
                        setDetailOpen(true);
                      }}
                    >
                      Details
                    </Button>
                    {!tool.isMine && (
                      <Button onClick={() => openBorrow({ id: tool._id, name: tool.name })}>
                        <CalendarDays className="h-4 w-4" aria-hidden="true" /> Request
                      </Button>
                    )}
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </motion.ul>
      )}
      {detail && (
        <ToolDetailModal
          toolId={detail}
          open={detailOpen}
          onClose={() => setDetailOpen(false)}
          onBorrow={(tool) => {
            openBorrow(tool);
            setReturnToDetail(true);
          }}
        />
      )}
      {requesting && (
        <BorrowForm
          key={borrowSession}
          open={borrowOpen}
          toolId={requesting.id}
          toolName={requesting.name}
          onDone={() => setBorrowOpen(false)}
        onBack={returnToDetail ? () => {
          setBorrowOpen(false);
          setDetail(requesting.id);
          setDetailOpen(true);
        } : undefined}
        />
      )}
    </section>
  );
}

function ToggleChip({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors ${
        active ? "border-acc bg-acc text-acc-ink" : "border-rule bg-elev text-ink-2 hover:border-rule-hi hover:text-ink"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

export function BorrowForm({
  open,
  toolId,
  toolName,
  onDone,
  onBack,
}: {
  open: boolean;
  toolId: Id<"tools">;
  toolName: string;
  onDone: () => void;
  onBack?: () => void;
}) {
  const create = useMutation(api.requests.create);
  const booked = useQuery(api.requests.getBookedRanges, open ? { toolId } : "skip");
  const [range, setRange] = useState<DateSelection>(null);
  const [message, setMessage] = useState("");
  const [pickupWindow, setPickupWindow] = useState<PickupWindow>("Flexible");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  function fail(msg: string) {
    setError(msg);
    notifyWarning("Check your dates", msg);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    if (!range) {
      fail("Choose your start and end dates on the calendar.");
      return;
    }
    const { start: startDate, end: endDate } = range;
    if (startDate < new Date().toISOString().slice(0, 10)) {
      fail("The start date cannot be in the past.");
      return;
    }
    const days = daysInclusive(startDate, endDate);
    if (days > 60) {
      fail("Loans can last at most 60 days.");
      return;
    }

    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await notifyPromise(() => create({ toolId, startDate, endDate, pickupWindow, message: message || undefined }), {
        loading: "Sending request",
        success: "Request sent",
        error: "Could not send request",
        successDescription: `The owner of ${toolName} will review ${formatDate(startDate)} → ${formatDate(endDate)}.`,
      });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const days = range ? daysInclusive(range.start, range.end) : 0;

  return (
    <Dialog
      mobileBack
      open={open}
      onClose={onDone}
      onBack={onBack}
      busy={busy}
      size="lg"
      title={`Borrow ${toolName}`}
      description="Drag across the calendar, or click a start day and then an end day. The owner will approve or decline."
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <AvailabilityCalendar
            booked={booked ?? []}
            value={range}
            loading={booked === undefined}
            onChange={(next) => {
              setRange(next);
              setError(null);
            }}
          />
          <div className="grid grid-cols-3 gap-2" aria-live="polite">
            <div className="date-summary">
              <span className="label text-ink-3">From</span>
              <span className="text-sm font-semibold text-ink">{range ? formatDate(range.start) : "—"}</span>
            </div>
            <div className="date-summary">
              <span className="label text-ink-3">Until</span>
              <span className="text-sm font-semibold text-ink">{range ? formatDate(range.end) : "—"}</span>
            </div>
            <div className="date-summary">
              <span className="label text-ink-3">Days</span>
              <span className="text-sm font-semibold text-ink">{range ? days : "—"}</span>
            </div>
          </div>
          <p className="mono text-[0.7rem] text-ink-3">Both dates are included. Return the tool by the end of the last day (UTC). Loans can last up to 60 days. Striped days are booked.</p>
          <PickupWindowPicker value={pickupWindow} onChange={setPickupWindow} />
          <label className="label block text-ink-3">
            Note for the owner (optional)
            <textarea
              maxLength={300}
              rows={3}
              placeholder="What do you need it for?"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className={inputClass}
            />
          </label>
        </fieldset>
        {error && (
          <div role="alert" className="rounded-lg border border-bad-border bg-bad-bg px-3 py-2 text-sm text-bad">
            <p>{error}</p>
            {isOverlap(error) && <p className="mt-1">Choose different dates and try again.</p>}
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-rule pt-4">
          <Button variant="secondary" onClick={onDone} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Send request
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
