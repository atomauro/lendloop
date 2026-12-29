"use client";
import { MediaContent } from "@/components/MediaContent";
import { ScrollStrip } from "@/components/ScrollStrip";

import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Ban, History, MessageSquare, Package, ScanFace, Star, ArrowLeftRight } from "lucide-react";
import { use, useState } from "react";
import { sileo } from "sileo";
import { api } from "@/convex/_generated/api";
import { errorMessage, formatDate, timeAgo } from "@/lib/constants";
import { EmptyState } from "@/components/EmptyState";
import { LedgerSkeleton } from "@/components/Skeletons";
import { KycStatusPill, VerifiedBadge } from "@/components/VerifiedBadge";
import { Badge, Button, statusTone } from "@/components/ui";
import { AuditList, Avatar, BanDialog, KycReviewSelect, RoleBadge, TrustToggle, fmtTime } from "@/components/admin/AdminConsole";

type Tab = "tools" | "loans" | "reviews" | "audit";

export default function AdminUserDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const data = useQuery(api.admin.getUserDetail, { userId: id });
  const me = useQuery(api.users.me, {});
  const setRole = useMutation(api.admin.setUserRole);
  const trust = useMutation(api.admin.toggleTrustedLender);
  const [tab, setTab] = useState<Tab>("tools");
  const [ban, setBan] = useState<{ id: import("@/convex/_generated/dataModel").Id<"users">; name: string; banned: boolean } | null>(null);
  const reduce = useReducedMotion();

  async function run(p: Promise<unknown>, ok: string) {
    try {
      await p;
      sileo.success({ title: ok });
    } catch (err) {
      sileo.error({ title: "Could not update neighbor", description: errorMessage(err) });
    }
  }

  if (data === undefined) return <LedgerSkeleton label="Loading neighbor…" />;
  if (data === null) {
    return <EmptyState title="Neighbor not found" description="This profile may have been removed or the link is wrong." action={{ label: "Back to users", href: "/admin?tab=users" }} />;
  }
  const u = data.user;
  const isMe = me?._id === u._id;

  const tabs: { id: Tab; label: string; icon: typeof Package; count: number }[] = [
    { id: "tools", label: "Listed tools", icon: Package, count: data.listedTools.length },
    { id: "loans", label: "Loan history", icon: ArrowLeftRight, count: data.loans.length + data.requests.length },
    { id: "reviews", label: "Reviews", icon: Star, count: data.reviewsReceived.length + data.reviewsWritten.length },
    { id: "audit", label: "Audit trail", icon: History, count: data.auditLogs.length },
  ];

  return (
    <div className="space-y-6">
      <Link href="/admin?tab=users" className="hidden items-center gap-1.5 md:inline-flex text-sm font-semibold text-ink-2 hover:text-acc">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Users
      </Link>

      <motion.section initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="surface grid gap-5 p-5 md:grid-cols-[1fr_auto]">
        <div className="flex min-w-0 items-start gap-4">
          <Avatar name={u.name} size="lg" />
          <div className="min-w-0">
            <h1 className="font-display flex flex-wrap items-center gap-2 text-3xl leading-tight">
              {u.name}
              <VerifiedBadge trusted={u.trustedLender} kycStatus={u.kycStatus} size={22} />
            </h1>
            <p className="mono mt-1 text-xs text-ink-3">{u.email ?? "No email on file"} · joined {fmtTime(u.joinedAt)}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <RoleBadge role={u.role} />
              <KycStatusPill status={u.kycStatus} />
              {u.banned && <Badge tone="bad">suspended</Badge>}
            </div>
            {u.banned && (
              <p className="mt-2 text-sm text-bad">
                Suspended{u.bannedAt ? " " + timeAgo(u.bannedAt) : ""}{u.banReason ? ": " + u.banReason : ""}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2 md:justify-end">
          <Button variant="secondary" disabled={isMe} onClick={() => run(setRole({ userId: u._id, role: u.role === "admin" ? "user" : "admin" }), "Role updated")}>
            {u.role === "admin" ? "Make neighbor" : "Make admin"}
          </Button>
          <span className="inline-flex items-center gap-2 rounded-lg border border-rule px-3 py-2 text-sm">
            Trusted
            <TrustToggle on={u.trustedLender} label={u.name} onChange={(trusted) => run(trust({ userId: u._id, trusted }), trusted ? "Marked as Trusted Lender" : "Trusted Lender removed")} />
          </span>
          <Button variant={u.banned ? "secondary" : "danger"} disabled={isMe && !u.banned} onClick={() => setBan({ id: u._id, name: u.name, banned: u.banned })}>
            <Ban className="h-4 w-4" aria-hidden="true" /> {u.banned ? "Unban" : "Ban"}
          </Button>
        </div>
      </motion.section>

      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Listings", data.stats.listings],
          ["Lent out", data.stats.loansLent],
          ["Borrowed", data.stats.loansBorrowed],
          ["Avg rating", data.stats.avgRating === null ? "—" : data.stats.avgRating.toFixed(1)],
        ].map(([label, value]) => (
          <li key={String(label)} className="kpi-card">
            <span className="mono text-[0.62rem] uppercase tracking-[0.12em] text-ink-3">{label}</span>
            <p className="font-display mt-1 text-3xl leading-none">{value}</p>
          </li>
        ))}
      </ul>

      <section className="surface space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold"><ScanFace className="h-4 w-4 text-acc" aria-hidden="true" /> Didit KYC</h2>
          <KycReviewSelect userId={u._id} current={u.kycStatus} />
        </div>
        <p className="mono text-xs text-ink-3">
          {u.kycDocumentType ? "Document: " + u.kycDocumentType + " · " : ""}
          {u.kycUpdatedAt ? "Updated " + fmtTime(u.kycUpdatedAt) : "No verification yet"}
        </p>
        {data.kycSessions.length === 0 ? (
          <EmptyState compact icon={ScanFace} title="No Didit sessions" description="This neighbor has not started identity verification." />
        ) : (
          <ul className="divide-y divide-rule">
            {data.kycSessions.map((s) => (
              <li key={s._id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="mono text-xs text-ink-2">{s.sessionId}</span>
                <span className="mono text-xs">{s.status}</span>
                <span className="mono text-[0.66rem] text-ink-3">{fmtTime(s.updatedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ScrollStrip active={tab} role="tablist" aria-label="Neighbor dossier" className="flex gap-1 overflow-x-auto border-b border-rule">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button key={t.id} role="tab" aria-selected={active} onClick={() => setTab(t.id)} className={"relative flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap px-3 pb-3 pt-1.5 font-mono text-[0.7rem] uppercase tracking-[0.12em] " + (active ? "text-acc" : "text-ink-2")}>
              <Icon className="h-4 w-4" aria-hidden="true" /> {t.label}
              <span className="tab-count">{t.count}</span>
              {active && <motion.span layoutId="user-dossier-tab" className="absolute inset-x-1 bottom-0 h-[3px] rounded-full bg-acc" />}
            </button>
          );
        })}
      </ScrollStrip>

      {tab === "tools" && (
        data.listedTools.length === 0 ? (
          <EmptyState compact icon={Package} title="No listed tools" description="This neighbor has not listed anything yet." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.listedTools.map((t) => (
              <li key={t._id}>
                <Link href={"/admin/tools/" + t._id} className="surface block overflow-hidden transition-colors hover:border-rule-hi">
                  <span className="relative block aspect-[16/10] overflow-hidden bg-panel">
                    {t.mediaUrls[0] && t.mediaUrls[0].kind === "image" ? (
                       
                      <MediaContent item={t.mediaUrls[0]} title={t.name} thumbnail sizes="(max-width: 639px) 100vw, 33vw" width={500} widths={[480, 900]} />
                    ) : null}
                  </span>
                  <span className="block p-3">
                    <span className="block font-semibold text-ink">{t.name}</span>
                    <span className="mono mt-1 flex items-center gap-2 text-[0.66rem] text-ink-3">
                      {t.category}
                      {t.removed && <Badge>{t.removedByAdmin ? "removed by admin" : "deleted"}</Badge>}
                      {t.avgRating !== null && <span>{t.avgRating.toFixed(1)} ★</span>}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )
      )}

      {tab === "loans" && (
        <div className="space-y-4">
          {data.loans.length === 0 && data.requests.length === 0 ? (
            <EmptyState compact icon={ArrowLeftRight} title="No loan history" description="Requests and loans for this neighbor will show here." />
          ) : (
            <>
              <ul className="space-y-2">
                {data.loans.map((l) => (
                  <li key={l._id} className="surface flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                    <Link href={"/admin/tools/" + l.toolId} className="font-semibold hover:text-acc">{l.toolName}</Link>
                    <span className="mono text-xs text-ink-3">{l.role} · with {l.otherName} · {formatDate(l.startDate)} → {formatDate(l.endDate)}</span>
                    <Badge tone={statusTone(l.status)}>{l.status}</Badge>
                  </li>
                ))}
              </ul>
              <h3 className="label text-ink-3">Requests</h3>
              <ul className="space-y-2">
                {data.requests.map((r) => (
                  <li key={r._id + r.direction} className="surface flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                    <Link href={"/admin/tools/" + r.toolId} className="font-semibold hover:text-acc">{r.toolName}</Link>
                    <span className="mono text-xs text-ink-3">{r.direction} · {r.otherName} · {formatDate(r.startDate)} → {formatDate(r.endDate)}</span>
                    <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {tab === "reviews" && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="space-y-2">
            <h3 className="label text-ink-3">Received on their tools</h3>
            {data.reviewsReceived.length === 0 ? (
              <EmptyState compact icon={Star} title="No reviews received" />
            ) : data.reviewsReceived.map((r) => (
              <div key={r._id} className="surface p-3 text-sm">
                <p className="flex items-center gap-1.5 font-semibold">{r.reviewerName}<VerifiedBadge trusted={r.reviewerTrusted} kycStatus={r.reviewerKycStatus} size={14} compactKyc /><span className="ml-auto mono text-xs">{r.rating} ★</span></p>
                <p className="mt-1 text-ink-2">{r.comment}</p>
                <p className="mono mt-1 text-[0.64rem] text-ink-3">{r.toolName} · {timeAgo(r.createdAt)}</p>
              </div>
            ))}
          </section>
          <section className="space-y-2">
            <h3 className="label text-ink-3">Written as a borrower</h3>
            {data.reviewsWritten.length === 0 ? (
              <EmptyState compact icon={MessageSquare} title="No reviews written" />
            ) : data.reviewsWritten.map((r) => (
              <div key={r._id} className="surface p-3 text-sm">
                <p className="flex items-center justify-between font-semibold"><Link href={"/admin/tools/" + r.toolId} className="hover:text-acc">{r.toolName}</Link><span className="mono text-xs">{r.rating} ★</span></p>
                <p className="mt-1 text-ink-2">{r.comment}</p>
              </div>
            ))}
          </section>
        </div>
      )}

      {tab === "audit" && (
        data.auditLogs.length === 0 ? (
          <EmptyState compact icon={History} title="No audit events" description="Moderation and KYC events for this neighbor will appear here." />
        ) : (
          <div className="surface p-4"><AuditList logs={data.auditLogs} /></div>
        )
      )}

      <BanDialog target={ban} onClose={() => setBan(null)} />
    </div>
  );
}
