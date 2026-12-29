"use client";

import { Select } from "@/components/Select";
import { MediaContent } from "@/components/MediaContent";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  Ban,
  BadgeCheck,
  ChevronRight,
  Database,
  Flag,
  History,
  LayoutDashboard,
  Package,
  RotateCcw,
  ScanFace,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Users,
  Wrench,
  ArrowLeftRight,
  Percent,
  X,
} from "lucide-react";
import { Suspense, useState } from "react";
import { sileo } from "sileo";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES, errorMessage, formatDate, timeAgo, type Category } from "@/lib/constants";
import { Dialog } from "../Dialog";
import { EmptyState } from "../EmptyState";
import { KycCard } from "../KycCard";
import { LedgerSkeleton } from "../Skeletons";
import { KycStatusPill, VerifiedBadge } from "../VerifiedBadge";
import { Badge, Button, statusTone } from "../ui";
import { ActivityChart, AnimatedNumber, CategoryChart, StatusDonut } from "./AdminCharts";
import { AdminTabs, type AdminTab } from "./AdminShell";

const RANGES = [
  { label: "7d", value: 7 },
  { label: "30d", value: 30 },
  { label: "90d", value: 90 },
  { label: "All", value: 0 },
];
const STATUSES = ["all", "pending", "approved", "declined", "cancelled", "active", "returned", "overdue"] as const;

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const cls = size === "lg" ? "h-16 w-16 text-xl" : size === "sm" ? "h-7 w-7 text-[0.65rem]" : "h-9 w-9 text-xs";
  return (
    <span className={"admin-avatar " + cls} aria-hidden="true">
      {initials(name) || "?"}
    </span>
  );
}

export function RoleBadge({ role }: { role: string }) {
  return <span className={"role-badge " + (role === "admin" ? "is-admin" : "")}>{role}</span>;
}

export function fmtTime(ms: number) {
  return new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function AdminConsole() {
  return (
    <Suspense fallback={<LedgerSkeleton label="Loading admin console…" />}>
      <AdminConsoleInner />
    </Suspense>
  );
}

function AdminConsoleInner() {
  const params = useSearchParams();
  const router = useRouter();
  const raw = params.get("tab");
  const tab: AdminTab = raw === "users" || raw === "tools" || raw === "kyc" || raw === "audit" ? raw : "overview";
  const reduce = useReducedMotion();
  const setTab = (t: AdminTab) => router.replace(t === "overview" ? "/admin" : "/admin?tab=" + t, { scroll: false });

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="hidden flex-wrap items-end justify-between gap-3 md:flex">
        <div>
          <p className="label text-acc">Moderation · Insights · Trust</p>
          <h1 className="font-display mt-1.5 text-[clamp(2rem,4.5vw,3.2rem)] leading-[1]">Admin console</h1>
        </div>
      </div>
      <AdminTabs
        tab={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> },
          { id: "users", label: "Users", icon: <Users className="h-4 w-4" aria-hidden="true" /> },
          { id: "tools", label: "Tools & Loans", icon: <Wrench className="h-4 w-4" aria-hidden="true" /> },
          { id: "kyc", label: "KYC Verifications", icon: <ScanFace className="h-4 w-4" aria-hidden="true" /> },
          { id: "audit", label: "Audit Log", icon: <History className="h-4 w-4" aria-hidden="true" /> },
        ]}
      />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tab}
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
        >
          {tab === "overview" && <Overview />}
          {tab === "users" && <UsersTable />}
          {tab === "tools" && <ToolsAndLoans />}
          {tab === "kyc" && <KycTab />}
          {tab === "audit" && <AuditTab />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* ---------------- Overview ---------------- */

function Overview() {
  const [range, setRange] = useState(30);
  const [category, setCategory] = useState<Category | "">("");
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("all");
  const data = useQuery(api.admin.getDashboard, {
    rangeDays: range || undefined,
    category: category || undefined,
    status,
  });
  const seed = useMutation(api.seed.seedDemoDataAsAdmin);
  const [seeding, setSeeding] = useState(false);
  const reduce = useReducedMotion();

  async function onSeed() {
    setSeeding(true);
    try {
      const res = (await seed({})) as { seeded?: boolean; message?: string };
      sileo.success({
        title: res.seeded ? "Starter catalog loaded" : "Starter catalog refreshed",
        description: res.message ?? "Neighbors, listings, KYC sessions, and audit history are ready.",
      });
    } catch (err) {
      sileo.error({ title: "Could not load the starter catalog", description: errorMessage(err) });
    } finally {
      setSeeding(false);
    }
  }

  const k = data?.kpis;
  const cards = k
    ? [
        { label: "Total tools", value: k.totalTools, icon: Package, hint: k.removedTools + " removed · " + k.lentOutTools + " lent out" },
        { label: "Active loans", value: k.activeLoans, icon: ArrowLeftRight, hint: k.overdueLoans + " overdue" },
        { label: "Approval rate", value: k.approvalRate, suffix: "%", icon: Percent, hint: k.decidedRequests + " decided requests" },
        { label: "Trusted & KYC verified", value: k.trustedVerifiedUsers, icon: BadgeCheck, hint: k.trustedUsers + " trusted · " + k.kycApprovedUsers + " KYC approved" },
        { label: "Avg community rating", value: k.avgRating ?? 0, decimals: 1, icon: Star, hint: k.reviewCount + " reviews", empty: k.avgRating === null },
        { label: "Pending / flagged", value: k.flagged, icon: Flag, hint: k.pendingRequests + " pending · " + k.kycAttention + " KYC · " + k.bannedUsers + " banned" },
      ]
    : [];

  return (
    <div className="space-y-5">
      <div className="surface admin-filters admin-overview-filters flex flex-wrap items-center gap-3 p-3">
        <div className="flex items-center gap-1 rounded-lg border border-rule bg-panel p-1" role="group" aria-label="Date range">
          {RANGES.map((r) => {
            const active = range === r.value;
            return (
              <button
                key={r.label}
                type="button"
                aria-pressed={active}
                onClick={() => setRange(r.value)}
                className={"relative cursor-pointer rounded-md px-2.5 py-1 font-mono text-[0.7rem] uppercase tracking-[0.1em] " + (active ? "text-acc-ink" : "text-ink-2 hover:text-ink")}
              >
                {active && (
                  <motion.span
                    layoutId="admin-range-pill"
                    className="absolute inset-0 rounded-md bg-acc"
                    transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 36 }}
                  />
                )}
                <span className="relative z-10">{r.label}</span>
              </button>
            );
          })}
        </div>
        <label className="sr-only" htmlFor="admin-category">Category</label>
        <Select id="admin-category" value={category} onChange={(e) => setCategory(e.target.value as Category | "")} className="field !mt-0 max-md:!w-full md:!w-auto cursor-pointer !py-1.5 text-sm">
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </Select>
        <label className="sr-only" htmlFor="admin-status">Status</label>
        <Select id="admin-status" value={status} onChange={(e) => setStatus(e.target.value as (typeof STATUSES)[number])} className="field !mt-0 max-md:!w-full md:!w-auto cursor-pointer !py-1.5 text-sm">
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s === "all" ? "All statuses" : s}</option>
          ))}
        </Select>
        {data && data.catalogEmpty && (
          <div className="ml-auto">
            <Button variant="secondary" onClick={onSeed} loading={seeding}>
              <Database className="h-3.5 w-3.5" aria-hidden="true" /> Populate starter catalog
            </Button>
          </div>
        )}
      </div>

      {!data ? (
        <LedgerSkeleton label="Loading KPIs…" />
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            {cards.map((c, i) => {
              const Icon = c.icon;
              return (
                <motion.li
                  key={c.label}
                  initial={reduce ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: i * 0.05 }}
                  whileHover={reduce ? undefined : { y: -3 }}
                  className="kpi-card"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="mono text-[0.62rem] uppercase tracking-[0.12em] text-ink-3">{c.label}</span>
                    <span className="kpi-icon"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                  </div>
                  <p className="font-display mt-2 text-3xl leading-none text-ink">
                    {c.empty ? "—" : <AnimatedNumber value={c.value} suffix={c.suffix} decimals={c.decimals ?? 0} />}
                  </p>
                  <p className="mono mt-2 truncate text-[0.62rem] text-ink-3">{c.hint}</p>
                </motion.li>
              );
            })}
          </ul>

          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <ActivityChart data={data.series} bucketDays={data.bucketDays} />
            <StatusDonut data={data.statusDistribution} />
          </div>
          <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <CategoryChart data={data.byCategory} />
            <section className="surface p-4 sm:p-5">
              <h3 className="text-sm font-bold text-ink">Top lenders</h3>
              {data.topLenders.length === 0 ? (
                <EmptyState compact icon={Users} title="No lenders yet" description="Lenders appear once tools are listed or lent." className="mt-3" />
              ) : (
                <ul className="mt-3 space-y-2">
                  {data.topLenders.map((l, i) => (
                    <motion.li key={l.userId} initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}>
                      <Link href={"/admin/users/" + l.userId} className="flex items-center gap-3 rounded-lg border border-rule bg-panel px-3 py-2 transition-colors hover:border-rule-hi">
                        <span className="mono w-5 text-xs text-ink-3">{i + 1}</span>
                        <Avatar name={l.name} size="sm" />
                        <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-sm font-semibold text-ink">
                          {l.name}
                          <VerifiedBadge trusted={l.trustedLender} kycStatus={l.kycStatus} size={14} compactKyc />
                        </span>
                        <span className="mono text-[0.66rem] text-ink-3">{l.loans} loans · {l.tools} tools</span>
                        {l.avgRating !== null && (
                          <span className="mono inline-flex items-center gap-0.5 text-[0.66rem] text-star">
                            <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                            {l.avgRating.toFixed(1)}
                          </span>
                        )}
                      </Link>
                    </motion.li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="surface p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink">Recent audit log</h3>
                <Link href="/admin?tab=audit" className="mono inline-flex items-center gap-1 text-[0.68rem] text-acc">View all <ArrowUpRight className="h-3 w-3" aria-hidden="true" /></Link>
              </div>
              {data.recentAudit.length === 0 ? (
                <EmptyState compact icon={History} title="No audit events yet" description="Admin actions and KYC updates will appear here." className="mt-3" />
              ) : (
                <ul className="mt-3 divide-y divide-rule">
                  {data.recentAudit.map((a) => (
                    <li key={a._id} className="flex items-start gap-3 py-2 text-sm">
                      <span className="audit-action">{a.action}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-ink">{a.targetLabel}</span>
                        <span className="block truncate text-xs text-ink-3">{a.actorName} · {a.details}</span>
                      </span>
                      <span className="mono shrink-0 text-[0.64rem] text-ink-3">{timeAgo(a.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="surface p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink">Recent KYC sessions</h3>
                <Link href="/admin?tab=kyc" className="mono inline-flex items-center gap-1 text-[0.68rem] text-acc">View all <ArrowUpRight className="h-3 w-3" aria-hidden="true" /></Link>
              </div>
              {data.recentKyc.length === 0 ? (
                <EmptyState compact icon={ScanFace} title="No KYC sessions yet" description="Didit verification sessions will appear here." className="mt-3" />
              ) : (
                <ul className="mt-3 divide-y divide-rule">
                  {data.recentKyc.map((s) => (
                    <li key={s._id} className="flex items-center gap-3 py-2 text-sm">
                      <Avatar name={s.name} size="sm" />
                      <Link href={"/admin/users/" + s.userId} className="flex min-w-0 flex-1 items-center gap-1.5 truncate font-semibold text-ink hover:text-acc">
                        {s.name}
                        <VerifiedBadge trusted={s.trustedLender} kycStatus={s.kycStatus} size={14} compactKyc />
                      </Link>
                      <span className="mono text-[0.66rem] text-ink-3">{s.status}</span>
                      <span className="mono shrink-0 text-[0.64rem] text-ink-3">{timeAgo(s.updatedAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- Users ---------------- */

type BanTarget = { id: Id<"users">; name: string; banned: boolean };

export function BanDialog({ target, onClose }: { target: BanTarget | null; onClose: () => void }) {
  const setBan = useMutation(api.admin.setUserBan);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const banning = target ? !target.banned : true;

  async function submit() {
    if (!target) return;
    if (banning && reason.trim().length < 3) {
      sileo.warning({ title: "Add a reason", description: "Write a short reason for the suspension." });
      return;
    }
    setBusy(true);
    try {
      await setBan({ userId: target.id, banned: banning, reason: reason.trim() || undefined });
      sileo.success({ title: banning ? "Neighbor suspended" : "Suspension lifted", description: target.name });
      setReason("");
      onClose();
    } catch (err) {
      sileo.error({ title: "Could not update suspension", description: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={target !== null}
      onClose={onClose}
      busy={busy}
      size="sm"
      title={banning ? "Suspend " + (target?.name ?? "") + "?" : "Lift suspension for " + (target?.name ?? "") + "?"}
      description={
        banning
          ? "They will be blocked from listing, editing, borrowing, approving, liking, commenting, and reviewing. You can lift it anytime."
          : "They will be able to use LendLoop again."
      }
    >
      <div className="space-y-4">
        <label className="label block text-ink-3">
          {banning ? "Reason" : "Note (optional)"}
          <textarea
            rows={3}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={banning ? "e.g. Returned tools damaged twice" : "Optional note for the audit log"}
            className="field mt-1.5"
            data-autofocus="true"
          />
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant={banning ? "danger" : "primary"} onClick={submit} loading={busy}>
            {banning ? "Suspend neighbor" : "Lift suspension"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function UsersTable() {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<"all" | "admin" | "user">("all");
  const [status, setStatus] = useState<"all" | "active" | "banned" | "trusted">("all");
  const [kyc, setKyc] = useState<"all" | "unverified" | "pending" | "approved" | "declined" | "in_review">("all");
  const users = useQuery(api.admin.listUsers, { search, role, status, kyc });
  const setRoleM = useMutation(api.admin.setUserRole);
  const trust = useMutation(api.admin.toggleTrustedLender);
  const [ban, setBan] = useState<BanTarget | null>(null);
  const reduce = useReducedMotion();

  async function run(p: Promise<unknown>, ok: string) {
    try {
      await p;
      sileo.success({ title: ok });
    } catch (err) {
      sileo.error({ title: "Could not update neighbor", description: errorMessage(err) });
    }
  }

  const filtered = search || role !== "all" || status !== "all" || kyc !== "all";

  return (
    <div className="space-y-4">
      <div className="surface admin-filters flex flex-wrap items-center gap-2 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search neighbors by name or email" aria-label="Search users" className="field !mt-0 pl-9" />
        </div>
        <Select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value as typeof role)} className="field !mt-0 max-md:!w-full md:!w-auto cursor-pointer text-sm">
          <option value="all">All roles</option>
          <option value="admin">Admins</option>
          <option value="user">Neighbors</option>
        </Select>
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="field !mt-0 max-md:!w-full md:!w-auto cursor-pointer text-sm">
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="trusted">Trusted lenders</option>
          <option value="banned">Suspended</option>
        </Select>
        <Select aria-label="KYC status" value={kyc} onChange={(e) => setKyc(e.target.value as typeof kyc)} className="field !mt-0 max-md:!w-full md:!w-auto cursor-pointer text-sm">
          <option value="all">Any KYC</option>
          <option value="approved">KYC approved</option>
          <option value="pending">KYC pending</option>
          <option value="in_review">KYC in review</option>
          <option value="declined">KYC declined</option>
          <option value="unverified">KYC unverified</option>
        </Select>
      </div>

      {users === undefined ? (
        <LedgerSkeleton label="Loading users…" />
      ) : users.length === 0 ? (
        <EmptyState
          icon={Users}
          title={filtered ? "No neighbors match these filters" : "No neighbors yet"}
          description={filtered ? "Try another search or reset the filters." : "Neighbors appear here after they sign in."}
          action={filtered ? { label: "Clear filters", icon: X, onClick: () => { setSearch(""); setRole("all"); setStatus("all"); setKyc("all"); } } : undefined}
        />
      ) : (
        <>
          <div className="surface hidden overflow-x-auto md:block">
            <table className="admin-table w-full text-sm">
              <thead>
                <tr>
                  <th>Neighbor</th>
                  <th>Role</th>
                  <th>Trusted Lender</th>
                  <th>KYC</th>
                  <th>Activity</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u, i) => (
                  <motion.tr key={u._id} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 12) * 0.025 }} className={u.banned ? "opacity-70" : ""}>
                    <td>
                      <Link href={"/admin/users/" + u._id} className="flex items-center gap-2.5 hover:text-acc">
                        <Avatar name={u.name} />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 font-semibold text-ink">
                            <span className="truncate">{u.name}</span>
                            <VerifiedBadge trusted={u.trustedLender} kycStatus={u.kycStatus} size={15} compactKyc />
                            {u.isMe && <span className="mono text-[0.6rem] uppercase text-ink-3">you</span>}
                          </span>
                          <span className="mono block truncate text-[0.64rem] text-ink-3">{u.email ?? "No email on file"}</span>
                        </span>
                      </Link>
                    </td>
                    <td>
                      <button
                        type="button"
                        disabled={u.isMe}
                        title={u.isMe ? "You cannot change your own role" : u.role === "admin" ? "Demote to neighbor" : "Promote to admin"}
                        onClick={() => run(setRoleM({ userId: u._id, role: u.role === "admin" ? "user" : "admin" }), u.role === "admin" ? "Admin role removed" : "Promoted to admin")}
                        className="cursor-pointer disabled:cursor-default"
                      >
                        <RoleBadge role={u.role} />
                      </button>
                    </td>
                    <td>
                      <TrustToggle on={u.trustedLender} onChange={(trusted) => run(trust({ userId: u._id, trusted }), trusted ? "Marked as Trusted Lender" : "Trusted Lender removed")} label={u.name} />
                    </td>
                    <td><KycStatusPill status={u.kycStatus} /></td>
                    <td className="mono text-[0.68rem] text-ink-3">{u.listingCount} listings · {u.loanCount} loans</td>
                    <td>
                      <div className="flex items-center justify-end gap-2">
                        {u.banned && <Badge tone="bad">suspended</Badge>}
                        <Button variant={u.banned ? "secondary" : "danger"} disabled={u.isMe && !u.banned} onClick={() => setBan({ id: u._id, name: u.name, banned: u.banned })}>
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" /> {u.banned ? "Unban" : "Ban"}
                        </Button>
                        <Link href={"/admin/users/" + u._id} aria-label={"Open " + u.name} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rule text-ink-2 hover:border-rule-hi hover:text-ink">
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="grid gap-3 md:hidden">
            {users.map((u) => (
              <li key={u._id} className="surface space-y-3 p-4">
                <div className="flex items-center gap-3">
                  <Avatar name={u.name} />
                  <Link href={"/admin/users/" + u._id} className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 font-semibold text-ink">
                      <span className="truncate">{u.name}</span>
                      <VerifiedBadge trusted={u.trustedLender} kycStatus={u.kycStatus} size={15} compactKyc />
                    </span>
                    <span className="mono block text-[0.64rem] text-ink-3">{u.listingCount} listings · {u.loanCount} loans</span>
                  </Link>
                  <RoleBadge role={u.role} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <KycStatusPill status={u.kycStatus} />
                  {u.banned && <Badge tone="bad">suspended</Badge>}
                  <TrustToggle on={u.trustedLender} onChange={(trusted) => run(trust({ userId: u._id, trusted }), trusted ? "Marked as Trusted Lender" : "Trusted Lender removed")} label={u.name} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" disabled={u.isMe} onClick={() => run(setRoleM({ userId: u._id, role: u.role === "admin" ? "user" : "admin" }), "Role updated")}>
                    {u.role === "admin" ? "Make neighbor" : "Make admin"}
                  </Button>
                  <Button variant={u.banned ? "secondary" : "danger"} disabled={u.isMe && !u.banned} onClick={() => setBan({ id: u._id, name: u.name, banned: u.banned })}>
                    {u.banned ? "Unban" : "Ban"}
                  </Button>
                  <Link href={"/admin/users/" + u._id} className="inline-flex items-center gap-1 rounded-lg border border-rule px-3 py-2 text-sm font-semibold text-ink">
                    Details <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <BanDialog target={ban} onClose={() => setBan(null)} />
    </div>
  );
}

export function TrustToggle({ on, onChange, label }: { on: boolean; onChange: (next: boolean) => void; label: string }) {
  const reduce = useReducedMotion();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={(on ? "Remove Trusted Lender from " : "Mark as Trusted Lender: ") + label}
      title={on ? "Remove Trusted Lender" : "Mark as Trusted Lender"}
      onClick={() => onChange(!on)}
      className={"trust-toggle " + (on ? "is-on" : "")}
    >
      <motion.span layout transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 600, damping: 32 }} className="trust-knob" />
      <BadgeCheck className="trust-toggle-icon h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}

/* ---------------- Tools & loans ---------------- */

function ToolsAndLoans() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<Category | "">("");
  const [includeDeleted, setIncludeDeleted] = useState(true);
  const [loanStatus, setLoanStatus] = useState<"all" | "active" | "returned" | "overdue">("all");
  const tools = useQuery(api.admin.listAllTools, { search, category: category || undefined, includeDeleted });
  const loans = useQuery(api.admin.listLoans, { status: loanStatus });
  const removeTool = useMutation(api.admin.removeTool);
  const restore = useMutation(api.admin.restoreTool);
  const markReturned = useMutation(api.loans.markReturned);

  async function run(p: Promise<unknown>, ok: string) {
    try {
      await p;
      sileo.success({ title: ok });
    } catch (err) {
      sileo.error({ title: "Action failed", description: errorMessage(err) });
    }
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="surface admin-filters flex flex-wrap items-center gap-2 p-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tools or owners" aria-label="Search tools" className="field !mt-0 pl-9" />
          </div>
          <Select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value as Category | "")} className="field !mt-0 max-md:!w-full md:!w-auto cursor-pointer text-sm">
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink-2 max-md:min-h-10">
            <input type="checkbox" checked={includeDeleted} onChange={(e) => setIncludeDeleted(e.target.checked)} /> Include removed
          </label>
        </div>
        {tools === undefined ? (
          <LedgerSkeleton label="Loading tools…" />
        ) : tools.length === 0 ? (
          <EmptyState
            icon={Package}
            title={category ? "No tools in this category yet." : "No tools found"}
            description="Try another search, or clear the filters to see every listing."
            action={{ label: "Clear filters", icon: X, onClick: () => { setSearch(""); setCategory(""); } }}
          />
        ) : (
          <>
            <div className="surface hidden overflow-x-auto md:block">
              <table className="admin-table w-full text-sm">
                <thead>
                  <tr><th>Tool</th><th>Owner</th><th>Status</th><th>Rating</th><th className="text-right">Actions</th></tr>
                </thead>
                <tbody>
                  {tools.map((t) => (
                    <tr key={t._id} className={t.removed ? "opacity-70" : ""}>
                      <td>
                        <Link href={"/admin/tools/" + t._id} className="flex items-center gap-3 hover:text-acc">
                          <span className="relative block aspect-[7/5] h-10 w-14 shrink-0 overflow-hidden rounded-md border border-rule bg-panel">
                            {t.cover && t.cover.kind === "image" ? (
                               
                              <MediaContent item={{ url: t.cover!.url, kind: "image" }} title={t.name} thumbnail width={250} widths={[250]} sizes="64px" />
                            ) : null}
                          </span>
                          <span>
                            <span className="block font-semibold text-ink">{t.name}</span>
                            <span className="mono block text-[0.64rem] text-ink-3">{t.category} · {t.condition}</span>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <Link href={"/admin/users/" + t.ownerId} className="inline-flex items-center gap-1.5 hover:text-acc">
                          {t.ownerName}
                          <VerifiedBadge trusted={t.ownerTrusted} kycStatus={t.ownerKycStatus} size={14} compactKyc />
                        </Link>
                      </td>
                      <td>
                        {t.removed ? <Badge>{t.removedByAdmin ? "removed by admin" : "deleted"}</Badge> : <Badge tone={statusTone(t.availability)}>{t.availability}</Badge>}
                      </td>
                      <td className="mono text-xs text-ink-2">{t.avgRating !== null ? t.avgRating.toFixed(1) + " ★ (" + t.reviewCount + ")" : "—"} · {t.likeCount} ♥</td>
                      <td>
                        <div className="flex items-center justify-end gap-2">
                          {t.removed ? (
                            <Button variant="secondary" onClick={() => run(restore({ toolId: t._id }), "Listing restored")}><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restore</Button>
                          ) : (
                            <Button variant="danger" onClick={() => run(removeTool({ toolId: t._id }), "Listing removed")}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove</Button>
                          )}
                          <Link href={"/admin/tools/" + t._id} aria-label={"Open " + t.name} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rule text-ink-2 hover:border-rule-hi"><ChevronRight className="h-4 w-4" aria-hidden="true" /></Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="grid gap-3 md:hidden">
              {tools.map((t) => (
                <li key={t._id} className="surface space-y-3 p-4">
                  <Link href={"/admin/tools/" + t._id} className="flex items-center gap-3">
                    <span className="relative block aspect-[4/3] h-12 w-16 shrink-0 overflow-hidden rounded-md border border-rule bg-panel">
                      {t.cover && t.cover.kind === "image" ? (
                         
                        <MediaContent item={{ url: t.cover!.url, kind: "image" }} title={t.name} thumbnail width={250} widths={[250]} sizes="64px" />
                      ) : null}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink">{t.name}</span>
                      <span className="mono flex items-center gap-1 text-[0.64rem] text-ink-3">{t.ownerName}<VerifiedBadge trusted={t.ownerTrusted} kycStatus={t.ownerKycStatus} size={13} compactKyc /></span>
                    </span>
                  </Link>
                  <div className="flex flex-wrap items-center gap-2">
                    {t.removed ? <Badge>{t.removedByAdmin ? "removed by admin" : "deleted"}</Badge> : <Badge tone={statusTone(t.availability)}>{t.availability}</Badge>}
                    {t.removed ? (
                      <Button variant="secondary" onClick={() => run(restore({ toolId: t._id }), "Listing restored")}>Restore</Button>
                    ) : (
                      <Button variant="danger" onClick={() => run(removeTool({ toolId: t._id }), "Listing removed")}>Remove</Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl">Loans</h2>
          <Select aria-label="Loan status" value={loanStatus} onChange={(e) => setLoanStatus(e.target.value as typeof loanStatus)} className="field !mt-0 max-md:!w-full md:!w-auto cursor-pointer text-sm">
            <option value="all">All loans</option>
            <option value="active">Active</option>
            <option value="overdue">Overdue</option>
            <option value="returned">Returned</option>
          </Select>
        </div>
        {loans === undefined ? (
          <LedgerSkeleton label="Loading loans…" />
        ) : loans.length === 0 ? (
          <EmptyState compact icon={ArrowLeftRight} title="No loans here" description="Loans appear once a request is approved." />
        ) : (
          <ul className="space-y-2">
            {loans.map((l) => (
              <li key={l._id} className="surface flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <Link href={"/admin/tools/" + l.toolId} className="font-display text-xl leading-tight hover:text-acc max-md:flex max-md:items-center">{l.toolName}</Link>
                  <p className="mono mt-1 flex flex-wrap items-center gap-1 text-[0.68rem] text-ink-3">
                    <Link href={"/admin/users/" + l.lenderId} className="hover:text-acc">{l.lenderName}</Link>
                    <VerifiedBadge trusted={l.lenderTrusted} kycStatus={l.lenderKycStatus} size={13} compactKyc />
                    →
                    <Link href={"/admin/users/" + l.borrowerId} className="hover:text-acc">{l.borrowerName}</Link>
                    <VerifiedBadge trusted={l.borrowerTrusted} kycStatus={l.borrowerKycStatus} size={13} compactKyc />
                    · {formatDate(l.startDate)} → {formatDate(l.endDate)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {l.overdue && <Badge tone="bad">overdue</Badge>}
                  <Badge tone={statusTone(l.status)}>{l.status}</Badge>
                  {l.status === "active" && (
                    <Button variant="secondary" onClick={() => run(markReturned({ loanId: l._id }), "Tool returned")}>Mark returned</Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ---------------- KYC ---------------- */

export function KycReviewSelect({ userId, current }: { userId: Id<"users">; current: string }) {
  const setStatus = useMutation(api.admin.setUserKycStatus);
  const [busy, setBusy] = useState(false);
  return (
    <Select
      aria-label="Set KYC status"
      value={current}
      disabled={busy}
      onChange={async (e) => {
        const status = e.target.value as "unverified" | "pending" | "approved" | "declined" | "in_review";
        setBusy(true);
        try {
          await setStatus({ userId, status, note: "Manual review from admin console" });
          sileo.success({ title: "KYC status updated", description: "Set to " + status.replace("_", " ") });
        } catch (err) {
          sileo.error({ title: "Could not update KYC", description: errorMessage(err) });
        } finally {
          setBusy(false);
        }
      }}
      className="field !mt-0 max-md:!w-full md:!w-auto cursor-pointer !py-1.5 text-xs"
    >
      <option value="unverified">Unverified</option>
      <option value="pending">Pending</option>
      <option value="in_review">In review</option>
      <option value="approved">Approved</option>
      <option value="declined">Declined</option>
    </Select>
  );
}

function KycTab() {
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const data = useQuery(api.admin.listKycSessions, { status, search });
  return (
    <div className="space-y-5">
      <KycCard variant="admin" />
      {!data ? (
        <LedgerSkeleton label="Loading KYC…" />
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {([
              ["Approved", data.summary.approved],
              ["Pending", data.summary.pending],
              ["In review", data.summary.inReview],
              ["Declined", data.summary.declined],
              ["Unverified", data.summary.unverified],
            ] as const).map(([label, value]) => (
              <li key={label} className="kpi-card">
                <span className="mono text-[0.62rem] uppercase tracking-[0.12em] text-ink-3">{label}</span>
                <p className="font-display mt-1 text-3xl leading-none"><AnimatedNumber value={value} /></p>
              </li>
            ))}
          </ul>
          <div className="surface admin-filters flex flex-wrap items-center gap-2 p-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by neighbor or session" aria-label="Search KYC" className="field !mt-0 pl-9" />
            </div>
            <Select aria-label="KYC status" value={status} onChange={(e) => setStatus(e.target.value)} className="field !mt-0 max-md:!w-full md:!w-auto cursor-pointer text-sm">
              <option value="all">Any KYC</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="in_review">In review</option>
              <option value="declined">Declined</option>
              <option value="unverified">Unverified</option>
            </Select>
          </div>

          <section className="space-y-3">
            <h2 className="font-display text-2xl">Neighbors</h2>
            {data.neighbors.length === 0 ? (
              <EmptyState compact icon={Users} title="No neighbors match" description="Adjust the KYC filter or search." />
            ) : (
              <ul className="grid gap-2 md:grid-cols-2">
                {data.neighbors.map((n) => (
                  <li key={n._id} className="surface flex flex-wrap items-center gap-3 p-3">
                    <Avatar name={n.name} />
                    <Link href={"/admin/users/" + n._id} className="flex min-w-0 flex-1 items-center gap-1.5 font-semibold text-ink hover:text-acc">
                      <span className="truncate">{n.name}</span>
                      <VerifiedBadge trusted={n.trustedLender} kycStatus={n.kycStatus} size={15} compactKyc />
                    </Link>
                    <KycStatusPill status={n.kycStatus} />
                    <KycReviewSelect userId={n._id} current={n.kycStatus} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-2xl">Didit sessions</h2>
            {data.sessions.length === 0 ? (
              <EmptyState compact icon={ScanFace} title="No Didit sessions yet" description="Sessions appear when neighbors start identity verification." />
            ) : (
              <div className="surface admin-kyc-sessions overflow-x-auto">
                <table className="admin-table w-full text-sm">
                  <thead><tr><th>Neighbor</th><th>Session</th><th>Didit status</th><th>Updated</th></tr></thead>
                  <tbody>
                    {data.sessions.map((s) => (
                      <tr key={s._id}>
                        <td>
                          <Link href={"/admin/users/" + s.userId} className="inline-flex items-center gap-1.5 font-semibold hover:text-acc">
                            {s.userName}
                            <VerifiedBadge trusted={s.userTrusted} kycStatus={s.userKycStatus} size={14} compactKyc />
                          </Link>
                        </td>
                        <td data-label="Session" className="mono text-xs text-ink-3">{s.sessionId}</td>
                        <td data-label="Didit status"><span className="mono text-xs">{s.status}</span></td>
                        <td data-label="Updated" className="mono text-xs text-ink-3">{fmtTime(s.updatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

/* ---------------- Audit ---------------- */

const TARGETS = ["all", "user", "tool", "loan", "kyc", "system"] as const;

export function AuditList({ logs }: { logs: { _id: string; actorName: string; action: string; targetType: string; targetId: string; targetLabel: string; details?: string; createdAt: number }[] }) {
  return (
    <ol className="audit-timeline">
      {logs.map((l) => {
        const href = l.targetType === "user" || l.targetType === "kyc" ? "/admin/users/" + l.targetId : l.targetType === "tool" ? "/admin/tools/" + l.targetId : null;
        return (
          <li key={l._id} className="audit-item">
            <span className="audit-dot" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="audit-action">{l.action}</span>
                {href && l.targetId.length > 10 ? (
                  <Link href={href} className="font-semibold text-ink hover:text-acc">{l.targetLabel}</Link>
                ) : (
                  <span className="font-semibold text-ink">{l.targetLabel}</span>
                )}
                <span className="mono text-[0.62rem] uppercase tracking-[0.1em] text-ink-3">{l.targetType}</span>
              </p>
              {l.details && <p className="mt-0.5 break-words text-xs leading-relaxed text-ink-2">{l.details}</p>}
              <p className="mono mt-0.5 text-[0.62rem] text-ink-3">{l.actorName} · {fmtTime(l.createdAt)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function AuditTab() {
  const [targetType, setTargetType] = useState<(typeof TARGETS)[number]>("all");
  const [search, setSearch] = useState("");
  const logs = useQuery(api.admin.listAuditLogs, { targetType, search });
  return (
    <div className="space-y-4">
      <div className="surface admin-filters flex flex-wrap items-center gap-2 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search actions, neighbors, details" aria-label="Search audit log" className="field !mt-0 pl-9" />
        </div>
        <div className="flex flex-wrap gap-1">
          {TARGETS.map((t) => (
            <button key={t} type="button" aria-pressed={targetType === t} onClick={() => setTargetType(t)} className={"cursor-pointer rounded-lg border px-2.5 py-1.5 font-mono text-[0.66rem] uppercase tracking-[0.1em] " + (targetType === t ? "border-acc bg-acc text-acc-ink" : "border-rule text-ink-2 hover:border-rule-hi")}>
              {t}
            </button>
          ))}
        </div>
      </div>
      {logs === undefined ? (
        <LedgerSkeleton label="Loading audit log…" />
      ) : logs.length === 0 ? (
        <EmptyState icon={History} title="No audit events match" description="Admin actions, moderation, and Didit KYC updates are recorded here." action={{ label: "Clear filters", icon: X, onClick: () => { setSearch(""); setTargetType("all"); } }} />
      ) : (
        <div className="surface p-4 sm:p-5">
          <AuditList logs={logs} />
        </div>
      )}
    </div>
  );
}

export { ShieldCheck };
