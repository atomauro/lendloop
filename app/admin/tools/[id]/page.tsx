"use client";

import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, CalendarDays, History, MessageCircle, RotateCcw, Star, Trash2, ArrowLeftRight } from "lucide-react";
import { use } from "react";
import { sileo } from "sileo";
import { api } from "@/convex/_generated/api";
import { errorMessage, formatDate, timeAgo } from "@/lib/constants";
import { AvailabilityCalendar } from "@/components/AvailabilityCalendar";
import { MediaViewer } from "@/components/MediaViewer";
import { EmptyState } from "@/components/EmptyState";
import { LedgerSkeleton } from "@/components/Skeletons";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { Badge, Button, statusTone } from "@/components/ui";
import { AuditList, Avatar, fmtTime } from "@/components/admin/AdminConsole";
import { LoanTimeline, PickupWindowPill } from "@/components/LoanTimeline";

export default function AdminToolDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const data = useQuery(api.admin.getToolDetail, { toolId: id });
  const removeTool = useMutation(api.admin.removeTool);
  const restore = useMutation(api.admin.restoreTool);
  const deleteComment = useMutation(api.admin.deleteComment);
  const reduce = useReducedMotion();

  async function run(p: Promise<unknown>, ok: string) {
    try {
      await p;
      sileo.success({ title: ok });
    } catch (err) {
      sileo.error({ title: "Action failed", description: errorMessage(err) });
    }
  }

  if (data === undefined) return <LedgerSkeleton label="Loading tool…" />;
  if (data === null) {
    return <EmptyState title="Tool not found" description="This listing may not exist or the link is wrong." action={{ label: "Back to tools", href: "/admin?tab=tools" }} />;
  }
  const t = data.tool;
  const media = t.mediaUrls;

  return (
    <div className="space-y-6">
      <Link href="/admin?tab=tools" className="hidden items-center gap-1.5 md:inline-flex text-sm font-semibold text-ink-2 hover:text-acc">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Tools & Loans
      </Link>

      <motion.div initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="label text-acc">{t.category} · {t.condition}</p>
          <h1 className="font-display mt-1 text-[clamp(1.8rem,4vw,3rem)] leading-tight">{t.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {t.removed ? <Badge>{t.removedByAdmin ? "removed by admin" : "deleted"}</Badge> : <Badge tone={statusTone(t.availability)}>{t.availability}</Badge>}
            <span className="mono text-xs text-ink-3">{t.likeCount} saved · {t.reviewCount} reviews{t.avgRating !== null ? " · " + t.avgRating.toFixed(1) + " ★" : ""}</span>
          </div>
        </div>
        <div className="flex gap-2">
          {t.removed ? (
            <Button variant="secondary" onClick={() => run(restore({ toolId: t._id }), "Listing restored")}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Restore
            </Button>
          ) : (
            <Button variant="danger" disabled={data.hasActiveLoan} onClick={() => run(removeTool({ toolId: t._id }), "Listing removed")}>
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove listing
            </Button>
          )}
        </div>
      </motion.div>
      {data.hasActiveLoan && !t.removed && <p className="text-sm text-ink-3">This tool is on an active loan, so it can be removed after the loan is returned.</p>}

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <section className="surface space-y-2 p-3">
          <MediaViewer items={media} title={t.name} />
          <p className="px-1 pb-1 text-sm leading-relaxed text-ink-2">{t.description}</p>
        </section>

        <div className="space-y-4">
          <section className="surface flex items-center gap-3 p-4">
            {data.owner ? (
              <>
                <Avatar name={data.owner.name} />
                <div className="min-w-0">
                  <p className="mono text-[0.62rem] uppercase tracking-[0.12em] text-ink-3">Owner</p>
                  <Link href={"/admin/users/" + data.owner._id} className="flex items-center gap-1.5 font-semibold text-ink hover:text-acc">
                    {data.owner.name}
                    <VerifiedBadge trusted={data.owner.trustedLender} kycStatus={data.owner.kycStatus} size={16} />
                  </Link>
                </div>
                {data.owner.banned && <Badge tone="bad">suspended</Badge>}
              </>
            ) : (
              <p className="text-sm text-ink-3">Owner unavailable</p>
            )}
          </section>
          <section className="surface space-y-2 p-4">
            <h2 className="label flex items-center gap-2 text-ink-3"><CalendarDays className="h-4 w-4 text-acc" aria-hidden="true" /> Availability</h2>
            <AvailabilityCalendar booked={data.bookedRanges} value={null} readOnly />
          </section>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="font-display flex items-center gap-2 text-2xl"><ArrowLeftRight className="h-5 w-5 text-acc" aria-hidden="true" /> Request & loan timeline</h2>
        {data.history.length === 0 ? (
          <EmptyState compact icon={ArrowLeftRight} title="No requests yet" description="Borrow requests and loans for this tool will appear here." />
        ) : (
          <ol className="audit-timeline">
            {data.history.map((h) => (
              <li key={h._id} className="audit-item">
                <span className="audit-dot" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <Link href={"/admin/users/" + h.borrowerId} className="font-semibold text-ink hover:text-acc">{h.borrowerName}</Link>
                    <VerifiedBadge trusted={h.borrowerTrusted} kycStatus={h.borrowerKycStatus} size={14} compactKyc />
                    <Badge tone={statusTone(h.status)}>{h.status}</Badge>
                    {h.loanStatus && <Badge tone={statusTone(h.loanStatus)}>{h.loanStatus}</Badge>}
                    {h.overdue && <Badge tone="bad">overdue</Badge>}
                  </p>
                  <p className="mono mt-0.5 text-[0.66rem] text-ink-3">{formatDate(h.startDate)} → {formatDate(h.endDate)} · requested {fmtTime(h.createdAt)}</p>
                  {h.message && <p className="mt-1 text-xs text-ink-2">“{h.message}”</p>}
                  {h.loanId && h.loanStatus === "active" ? (
                    <LoanTimeline
                      loan={{
                        _id: h.loanId,
                        startDate: h.startDate,
                        endDate: h.endDate,
                        status: h.loanStatus,
                        pickupWindow: h.pickupWindow,
                        lastReminderAt: h.lastReminderAt,
                      }}
                      canRemind
                      borrowerName={h.borrowerName}
                    />
                  ) : h.pickupWindow ? (
                    <div className="mt-2"><PickupWindowPill value={h.pickupWindow} /></div>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="font-display flex items-center gap-2 text-2xl"><MessageCircle className="h-5 w-5 text-acc" aria-hidden="true" /> Comments</h2>
          {data.comments.length === 0 ? (
            <EmptyState compact icon={MessageCircle} title="No comments" description="Questions from neighbors will show here." />
          ) : (
            <ul className="space-y-2">
              {data.comments.map((c) => (
                <li key={c._id} className="surface flex items-start gap-3 p-3">
                  <Avatar name={c.authorName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                      <Link href={"/admin/users/" + c.authorId} className="hover:text-acc">{c.authorName}</Link>
                      <VerifiedBadge trusted={c.authorTrusted} kycStatus={c.authorKycStatus} size={14} compactKyc />
                      <span className="mono text-[0.62rem] font-normal text-ink-3">{timeAgo(c.createdAt)}</span>
                    </p>
                    <p className="mt-0.5 break-words text-sm text-ink-2">{c.body}</p>
                  </div>
                  <button type="button" aria-label="Delete comment" className="thumb-action" onClick={() => run(deleteComment({ commentId: c._id }), "Comment deleted")}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="space-y-3">
          <h2 className="font-display flex items-center gap-2 text-2xl"><Star className="h-5 w-5 text-acc" aria-hidden="true" /> Reviews</h2>
          {data.reviews.length === 0 ? (
            <EmptyState compact icon={Star} title="No reviews yet" description="Verified borrower reviews appear after returns." />
          ) : (
            <ul className="space-y-2">
              {data.reviews.map((r) => (
                <li key={r._id} className="surface p-3">
                  <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                    <Link href={"/admin/users/" + r.reviewerId} className="hover:text-acc">{r.reviewerName}</Link>
                    <VerifiedBadge trusted={r.reviewerTrusted} kycStatus={r.reviewerKycStatus} size={14} compactKyc />
                    <span className="mono ml-auto text-xs">{r.rating} ★</span>
                  </p>
                  {r.comment && <p className="mt-1 text-sm text-ink-2">{r.comment}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="space-y-3">
        <h2 className="font-display flex items-center gap-2 text-2xl"><History className="h-5 w-5 text-acc" aria-hidden="true" /> Audit trail</h2>
        {data.auditLogs.length === 0 ? (
          <EmptyState compact icon={History} title="No moderation events" description="Removals, restores, and comment moderation for this tool are logged here." />
        ) : (
          <div className="surface p-4"><AuditList logs={data.auditLogs} /></div>
        )}
      </section>
    </div>
  );
}
