import { v, ConvexError } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { categoryValidator, kycStatusValidator, roleValidator, auditTargetValidator } from "./schema";
import { requireAdmin } from "./lib/auth";
import { writeAudit } from "./lib/audit";
import { isOverdue, todayUtc } from "./lib/dates";
import { resolveMedia } from "./lib/media";
import { notifyKycResult, notifyUser } from "./notifications";

const DAY = 86_400_000;

function kycOf(u: Doc<"users"> | null | undefined) {
  return u?.kycStatus ?? "unverified";
}

function person(u: Doc<"users"> | null | undefined) {
  return {
    name: u?.name ?? "Neighbor",
    trustedLender: u?.trustedLender ?? false,
    kycStatus: kycOf(u),
  };
}

function dayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function shiftDay(day: string, days: number): string {
  return new Date(Date.parse(day + "T00:00:00Z") + days * DAY).toISOString().slice(0, 10);
}

const statusFilterValidator = v.union(
  v.literal("all"),
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("active"),
  v.literal("returned"),
  v.literal("overdue"),
);

/* ------------------------------------------------------------------ */
/* Mutations                                                           */
/* ------------------------------------------------------------------ */

export const setUserRole = mutation({
  args: { userId: v.id("users"), role: roleValidator },
  handler: async (ctx, { userId, role }) => {
    const admin = await requireAdmin(ctx);
    if (admin._id === userId && role !== "admin") throw new ConvexError("You cannot remove your own admin role.");
    const target = await ctx.db.get(userId);
    if (!target) throw new ConvexError("Neighbor not found.");
    if (target.role === role) return;
    await ctx.db.patch(userId, { role });
    await writeAudit(ctx, {
      actor: admin,
      action: role === "admin" ? "role.promote" : "role.demote",
      targetType: "user",
      targetId: userId,
      targetLabel: target.name,
      details: `Role changed from ${target.role} to ${role}.`,
    });
  },
});

export const toggleTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    const admin = await requireAdmin(ctx);
    const target = await ctx.db.get(userId);
    if (!target) throw new ConvexError("Neighbor not found.");
    if ((target.trustedLender ?? false) === trusted) return;
    await ctx.db.patch(userId, { trustedLender: trusted });
    if (trusted) {
      await notifyUser(ctx, userId, {
        type: "trusted_granted",
        title: "You're now a Trusted Lender",
        body: "Your Trusted Lender badge now appears on your profile and listings. Thank you for sharing your tools with care.",
        href: "/board?tab=listings",
      });
    }
    await writeAudit(ctx, {
      actor: admin,
      action: trusted ? "trusted.grant" : "trusted.revoke",
      targetType: "user",
      targetId: userId,
      targetLabel: target.name,
      details: trusted ? "Marked as Trusted Lender." : "Trusted Lender seal removed.",
    });
  },
});

export const setUserBan = mutation({
  args: { userId: v.id("users"), banned: v.boolean(), reason: v.optional(v.string()) },
  handler: async (ctx, { userId, banned, reason }) => {
    const admin = await requireAdmin(ctx);
    if (admin._id === userId && banned) throw new ConvexError("You cannot ban yourself.");
    const target = await ctx.db.get(userId);
    if (!target) throw new ConvexError("Neighbor not found.");
    const cleanReason = reason?.replace(/\s+/g, " ").trim().slice(0, 300) || undefined;
    if (banned && !cleanReason) throw new ConvexError("Add a short reason for the suspension.");
    if (banned) {
      await ctx.db.patch(userId, { banned: true, banReason: cleanReason, bannedAt: Date.now() });
    } else {
      await ctx.db.patch(userId, { banned: false, banReason: undefined, bannedAt: undefined });
    }
    await writeAudit(ctx, {
      actor: admin,
      action: banned ? "user.ban" : "user.unban",
      targetType: "user",
      targetId: userId,
      targetLabel: target.name,
      details: banned ? cleanReason : cleanReason ?? "Suspension lifted.",
    });
  },
});

export const setUserKycStatus = mutation({
  args: { userId: v.id("users"), status: kycStatusValidator, note: v.optional(v.string()) },
  handler: async (ctx, { userId, status, note }) => {
    const admin = await requireAdmin(ctx);
    const target = await ctx.db.get(userId);
    if (!target) throw new ConvexError("Neighbor not found.");
    const cleanNote = note?.replace(/\s+/g, " ").trim().slice(0, 300) || undefined;
    await ctx.db.patch(userId, { kycStatus: status, kycUpdatedAt: Date.now() });
    await notifyKycResult(ctx, userId, target.kycStatus, status);
    const latest = await ctx.db
      .query("kycSessions")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    const last = latest.sort((a, b) => b.updatedAt - a.updatedAt)[0];
    if (last) {
      const label =
        status === "approved" ? "Approved" : status === "declined" ? "Declined" : status === "in_review" ? "In Review" : status === "pending" ? "In Progress" : "Not Started";
      await ctx.db.patch(last._id, { status: label, updatedAt: Date.now() });
    }
    await writeAudit(ctx, {
      actor: admin,
      action: "kyc.manual_review",
      targetType: "kyc",
      targetId: userId,
      targetLabel: target.name,
      details: `KYC set to ${status.replace("_", " ")} by admin${cleanNote ? `: ${cleanNote}` : "."}`,
    });
  },
});

export const removeTool = mutation({
  args: { toolId: v.id("tools"), reason: v.optional(v.string()) },
  handler: async (ctx, { toolId, reason }) => {
    const admin = await requireAdmin(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removed) throw new ConvexError("Listing not found.");
    const active = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "active"))
      .first();
    if (active) throw new ConvexError("This tool is on an active loan. Mark it returned first.");
    await ctx.db.patch(toolId, { removed: true, removedByAdmin: true });
    const pending = await ctx.db
      .query("requests")
      .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "pending"))
      .collect();
    for (const r of pending) await ctx.db.patch(r._id, { status: "cancelled" });
    await writeAudit(ctx, {
      actor: admin,
      action: "tool.remove",
      targetType: "tool",
      targetId: toolId,
      targetLabel: tool.name,
      details: reason?.trim().slice(0, 300) || `Removed by admin${pending.length ? `; ${pending.length} pending request(s) cancelled` : ""}.`,
    });
  },
});

export const restoreTool = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const admin = await requireAdmin(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new ConvexError("Listing not found.");
    if (!tool.removed) return;
    const owner = await ctx.db.get(tool.ownerId);
    await ctx.db.patch(toolId, { removed: false, removedByAdmin: false });
    await writeAudit(ctx, {
      actor: admin,
      action: "tool.restore",
      targetType: "tool",
      targetId: toolId,
      targetLabel: tool.name,
      details: `Restored to the shelf${owner ? ` (owner: ${owner.name})` : ""}.`,
    });
  },
});

export const deleteComment = mutation({
  args: { commentId: v.id("toolComments") },
  handler: async (ctx, { commentId }) => {
    const admin = await requireAdmin(ctx);
    const comment = await ctx.db.get(commentId);
    if (!comment) throw new ConvexError("Comment not found.");
    const tool = await ctx.db.get(comment.toolId);
    await ctx.db.delete(commentId);
    await writeAudit(ctx, {
      actor: admin,
      action: "comment.delete",
      targetType: "tool",
      targetId: comment.toolId,
      targetLabel: tool?.name ?? "Removed tool",
      details: `Comment by ${comment.authorName} removed: "${comment.body.slice(0, 120)}"`,
    });
  },
});

/* ------------------------------------------------------------------ */
/* Queries                                                             */
/* ------------------------------------------------------------------ */

export const getDashboard = query({
  args: {
    rangeDays: v.optional(v.number()),
    category: v.optional(categoryValidator),
    status: v.optional(statusFilterValidator),
  },
  handler: async (ctx, { rangeDays, category, status }) => {
    await requireAdmin(ctx);
    const today = todayUtc();
    const now = Date.now();
    const range = rangeDays && rangeDays > 0 ? Math.min(Math.floor(rangeDays), 3650) : null;
    const sinceDay = range ? shiftDay(today, -(range - 1)) : null;
    const sinceMs = range ? now - range * DAY : null;
    const statusFilter = status && status !== "all" ? status : null;

    const [users, allTools, allRequests, allLoans, reviews, likes, comments] = await Promise.all([
      ctx.db.query("users").collect(),
      ctx.db.query("tools").collect(),
      ctx.db.query("requests").collect(),
      ctx.db.query("loans").collect(),
      ctx.db.query("toolReviews").collect(),
      ctx.db.query("toolLikes").collect(),
      ctx.db.query("toolComments").collect(),
    ]);
    const toolById = new Map(allTools.map((t) => [t._id, t]));
    const userById = new Map(users.map((u) => [u._id, u]));
    const inCategory = (toolId: Id<"tools">) => !category || toolById.get(toolId)?.category === category;

    const tools = allTools.filter((t) => !category || t.category === category);
    const liveTools = tools.filter((t) => !t.removed);

    const requestMatchesStatus = (r: Doc<"requests">) => {
      if (!statusFilter) return true;
      if (statusFilter === "active" || statusFilter === "returned" || statusFilter === "overdue") {
        const loan = allLoans.find((l) => l.requestId === r._id);
        if (!loan) return false;
        if (statusFilter === "overdue") return loan.status === "active" && isOverdue(loan.endDate, today);
        return loan.status === statusFilter;
      }
      return r.status === statusFilter;
    };
    const loanMatchesStatus = (l: Doc<"loans">) => {
      if (!statusFilter) return true;
      if (statusFilter === "overdue") return l.status === "active" && isOverdue(l.endDate, today);
      if (statusFilter === "active" || statusFilter === "returned") return l.status === statusFilter;
      if (statusFilter === "approved") return true;
      return false;
    };

    const requests = allRequests.filter(
      (r) => inCategory(r.toolId) && requestMatchesStatus(r) && (!sinceMs || r._creationTime >= sinceMs),
    );
    const loans = allLoans.filter(
      (l) => inCategory(l.toolId) && loanMatchesStatus(l) && (!sinceDay || l.startDate >= sinceDay || (l.status === "active" && l.endDate >= sinceDay)),
    );

    const decided = requests.filter((r) => r.status === "approved" || r.status === "declined");
    const approved = decided.filter((r) => r.status === "approved").length;
    const approvalRate = decided.length ? Math.round((approved / decided.length) * 100) : 0;

    const activeLoans = loans.filter((l) => l.status === "active");
    const overdueLoans = activeLoans.filter((l) => isOverdue(l.endDate, today));
    const lentOutToolIds = new Set(activeLoans.filter((l) => l.startDate <= today).map((l) => l.toolId));

    const scopedReviews = reviews.filter((r) => inCategory(r.toolId) && (!sinceMs || r.createdAt >= sinceMs));
    const avgRating = scopedReviews.length
      ? Math.round((scopedReviews.reduce((s, r) => s + r.rating, 0) / scopedReviews.length) * 10) / 10
      : null;

    const trustedAndVerified = users.filter((u) => u.trustedLender && kycOf(u) === "approved").length;
    const pendingRequests = requests.filter((r) => r.status === "pending").length;
    const kycAttention = users.filter((u) => kycOf(u) === "in_review" || kycOf(u) === "pending").length;
    const bannedUsers = users.filter((u) => u.banned).length;

    // Time series: bucket by day for short ranges, by week otherwise.
    const firstDay =
      sinceDay ??
      (() => {
        const times = [
          ...allRequests.map((r) => dayOf(r._creationTime)),
          ...allLoans.map((l) => l.startDate),
        ].sort();
        return times[0] && times[0] < today ? times[0] : shiftDay(today, -29);
      })();
    const lastDay = (() => {
      const future = allLoans.map((l) => l.startDate).filter((d) => d > today).sort();
      return future.length ? future[future.length - 1] : today;
    })();
    const spanDays = Math.max(1, Math.round((Date.parse(lastDay) - Date.parse(firstDay)) / DAY) + 1);
    const bucket = spanDays > 120 ? 7 : 1;
    const series: { date: string; requests: number; approved: number; completed: number }[] = [];
    for (let d = firstDay; d <= lastDay; d = shiftDay(d, bucket)) {
      series.push({ date: d, requests: 0, approved: 0, completed: 0 });
    }
    const bucketIndex = (day: string) => {
      const diff = Math.floor((Date.parse(day) - Date.parse(firstDay)) / DAY);
      const idx = Math.floor(diff / bucket);
      return idx >= 0 && idx < series.length ? idx : -1;
    };
    for (const r of requests) {
      const i = bucketIndex(dayOf(r._creationTime));
      if (i >= 0) {
        series[i].requests++;
        if (r.status === "approved") series[i].approved++;
      }
    }
    for (const l of loans) {
      if (l.status !== "returned") continue;
      const i = bucketIndex(l.returnedAt ? dayOf(l.returnedAt) : l.endDate);
      if (i >= 0) series[i].completed++;
    }

    const categories = categoryValidator.members.map((m) => m.value);
    const byCategory = categories
      .filter((c) => !category || c === category)
      .map((c) => {
        const catTools = allTools.filter((t) => t.category === c && !t.removed);
        const ids = new Set(catTools.map((t) => t._id));
        return {
          category: c,
          tools: catTools.length,
          requests: allRequests.filter((r) => ids.has(r.toolId) && (!sinceMs || r._creationTime >= sinceMs)).length,
          loans: allLoans.filter((l) => ids.has(l.toolId)).length,
          likes: likes.filter((l) => ids.has(l.toolId)).length,
          lentOut: catTools.filter((t) => lentOutToolIds.has(t._id)).length,
        };
      });

    const statusDistribution = [
      { key: "pending", label: "Pending", value: requests.filter((r) => r.status === "pending").length },
      { key: "approved", label: "Approved", value: requests.filter((r) => r.status === "approved").length },
      { key: "declined", label: "Declined", value: requests.filter((r) => r.status === "declined").length },
      { key: "cancelled", label: "Cancelled", value: requests.filter((r) => r.status === "cancelled").length },
      { key: "returned", label: "Returned loans", value: loans.filter((l) => l.status === "returned").length },
    ];

    const lenderStats = new Map<Id<"users">, { loans: number; active: number; tools: number }>();
    for (const l of allLoans) {
      if (!inCategory(l.toolId)) continue;
      const s = lenderStats.get(l.lenderId) ?? { loans: 0, active: 0, tools: 0 };
      s.loans++;
      if (l.status === "active") s.active++;
      lenderStats.set(l.lenderId, s);
    }
    for (const t of liveTools) {
      const s = lenderStats.get(t.ownerId) ?? { loans: 0, active: 0, tools: 0 };
      s.tools++;
      lenderStats.set(t.ownerId, s);
    }
    const topLenders = [...lenderStats.entries()]
      .map(([id, s]) => {
        const u = userById.get(id);
        const ownedIds = new Set(allTools.filter((t) => t.ownerId === id).map((t) => t._id));
        const rs = reviews.filter((r) => ownedIds.has(r.toolId));
        return {
          userId: id,
          ...person(u),
          ...s,
          avgRating: rs.length ? Math.round((rs.reduce((a, r) => a + r.rating, 0) / rs.length) * 10) / 10 : null,
        };
      })
      .sort((a, b) => b.loans - a.loans || b.tools - a.tools)
      .slice(0, 6);

    const audit = await ctx.db.query("auditLogs").withIndex("by_createdAt").order("desc").take(8);
    const sessions = await ctx.db.query("kycSessions").collect();
    const recentKyc = sessions
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 6)
      .map((s) => ({
        _id: s._id,
        userId: s.userId,
        sessionId: s.sessionId,
        status: s.status,
        updatedAt: s.updatedAt,
        ...person(userById.get(s.userId)),
      }));

    return {
      rangeDays: range,
      catalogEmpty: allTools.length === 0,
      kpis: {
        totalTools: liveTools.length,
        removedTools: tools.length - liveTools.length,
        activeLoans: activeLoans.length,
        overdueLoans: overdueLoans.length,
        approvalRate,
        decidedRequests: decided.length,
        trustedVerifiedUsers: trustedAndVerified,
        trustedUsers: users.filter((u) => u.trustedLender).length,
        kycApprovedUsers: users.filter((u) => kycOf(u) === "approved").length,
        totalUsers: users.length,
        avgRating,
        reviewCount: scopedReviews.length,
        pendingRequests,
        kycAttention,
        bannedUsers,
        flagged: pendingRequests + overdueLoans.length + kycAttention,
        lentOutTools: liveTools.filter((t) => lentOutToolIds.has(t._id)).length,
        availableTools: liveTools.filter((t) => !lentOutToolIds.has(t._id)).length,
        comments: comments.filter((c) => inCategory(c.toolId)).length,
      },
      series,
      bucketDays: bucket,
      byCategory,
      statusDistribution,
      topLenders,
      recentAudit: audit,
      recentKyc,
    };
  },
});

export const listUsers = query({
  args: {
    search: v.optional(v.string()),
    role: v.optional(v.union(v.literal("all"), roleValidator)),
    status: v.optional(v.union(v.literal("all"), v.literal("active"), v.literal("banned"), v.literal("trusted"))),
    kyc: v.optional(v.union(v.literal("all"), kycStatusValidator)),
  },
  handler: async (ctx, { search, role, status, kyc }) => {
    const me = await requireAdmin(ctx);
    const users = await ctx.db.query("users").collect();
    const tools = await ctx.db.query("tools").collect();
    const loans = await ctx.db.query("loans").collect();
    const q = (search ?? "").trim().toLowerCase();
    return users
      .filter((u) => {
        if (q && !`${u.name} ${u.email ?? ""}`.toLowerCase().includes(q)) return false;
        if (role && role !== "all" && u.role !== role) return false;
        if (status === "banned" && !u.banned) return false;
        if (status === "active" && u.banned) return false;
        if (status === "trusted" && !u.trustedLender) return false;
        if (kyc && kyc !== "all" && kycOf(u) !== kyc) return false;
        return true;
      })
      .map((u) => ({
        _id: u._id,
        name: u.name,
        email: u.email,
        role: u.role,
        trustedLender: u.trustedLender ?? false,
        banned: u.banned ?? false,
        banReason: u.banReason,
        bannedAt: u.bannedAt,
        kycStatus: kycOf(u),
        kycUpdatedAt: u.kycUpdatedAt,
        isDemo: u.tokenIdentifier.startsWith("demo|"),
        isMe: u._id === me._id,
        listingCount: tools.filter((t) => t.ownerId === u._id && !t.removed).length,
        loanCount: loans.filter((l) => l.lenderId === u._id || l.borrowerId === u._id).length,
        joinedAt: u._creationTime,
      }))
      .sort((a, b) => Number(b.isMe) - Number(a.isMe) || a.name.localeCompare(b.name));
  },
});

async function auditFor(ctx: QueryCtx, targetIds: Set<string>, limit = 50) {
  const logs = await ctx.db.query("auditLogs").withIndex("by_createdAt").order("desc").take(500);
  return logs.filter((l) => targetIds.has(l.targetId)).slice(0, limit);
}

export const getUserDetail = query({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    await requireAdmin(ctx);
    const id = ctx.db.normalizeId("users", userId);
    const user = id ? await ctx.db.get(id) : null;
    if (!user) return null;

    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();
    const listedTools = [];
    for (const t of tools) {
      const reviews = await ctx.db
        .query("toolReviews")
        .withIndex("by_tool", (q) => q.eq("toolId", t._id))
        .collect();
      listedTools.push({
        _id: t._id,
        name: t.name,
        category: t.category,
        condition: t.condition,
        removed: t.removed,
        removedByAdmin: t.removedByAdmin ?? false,
        mediaUrls: await resolveMedia(ctx, t),
        reviewCount: reviews.length,
        avgRating: reviews.length ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10 : null,
        createdAt: t._creationTime,
      });
    }

    const sent = await ctx.db
      .query("requests")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .collect();
    const received = await ctx.db
      .query("requests")
      .withIndex("by_lender", (q) => q.eq("lenderId", user._id))
      .collect();
    const requests = [];
    for (const r of [...sent, ...received]) {
      const tool = await ctx.db.get(r.toolId);
      const other = await ctx.db.get(r.borrowerId === user._id ? r.lenderId : r.borrowerId);
      requests.push({
        _id: r._id,
        toolId: r.toolId,
        toolName: tool?.name ?? "Removed tool",
        direction: r.borrowerId === user._id ? ("borrowing" as const) : ("lending" as const),
        otherName: other?.name ?? "Neighbor",
        startDate: r.startDate,
        endDate: r.endDate,
        status: r.status,
        createdAt: r._creationTime,
      });
    }

    const borrowing = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .collect();
    const lending = await ctx.db
      .query("loans")
      .withIndex("by_lender", (q) => q.eq("lenderId", user._id))
      .collect();
    const loans = [];
    for (const l of [...borrowing, ...lending]) {
      const tool = await ctx.db.get(l.toolId);
      const other = await ctx.db.get(l.borrowerId === user._id ? l.lenderId : l.borrowerId);
      loans.push({
        _id: l._id,
        toolId: l.toolId,
        toolName: tool?.name ?? "Removed tool",
        role: l.borrowerId === user._id ? ("borrower" as const) : ("lender" as const),
        otherName: other?.name ?? "Neighbor",
        startDate: l.startDate,
        endDate: l.endDate,
        status: l.status,
        returnedAt: l.returnedAt,
      });
    }

    const ownedIds = new Set(tools.map((t) => t._id));
    const allReviews = await ctx.db.query("toolReviews").collect();
    const reviewsReceived = [];
    for (const r of allReviews.filter((r) => ownedIds.has(r.toolId))) {
      const tool = await ctx.db.get(r.toolId);
      const reviewer = await ctx.db.get(r.reviewerId);
      reviewsReceived.push({
        _id: r._id,
        toolId: r.toolId,
        toolName: tool?.name ?? "Removed tool",
        reviewerName: r.reviewerName,
        reviewerTrusted: reviewer?.trustedLender ?? false,
        reviewerKycStatus: kycOf(reviewer),
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
      });
    }
    const reviewsWritten = [];
    for (const r of allReviews.filter((r) => r.reviewerId === user._id)) {
      const tool = await ctx.db.get(r.toolId);
      reviewsWritten.push({
        _id: r._id,
        toolId: r.toolId,
        toolName: tool?.name ?? "Removed tool",
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
      });
    }

    const sessions = await ctx.db
      .query("kycSessions")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .collect();

    const targetIds = new Set<string>([user._id, ...tools.map((t) => t._id), ...loans.map((l) => l._id)]);
    const audit = await auditFor(ctx, targetIds);
    const acted = (await ctx.db.query("auditLogs").withIndex("by_createdAt").order("desc").take(500)).filter(
      (l) => l.actorId === user._id && !targetIds.has(l.targetId),
    );

    const ratings = reviewsReceived.map((r) => r.rating);
    return {
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        trustedLender: user.trustedLender ?? false,
        banned: user.banned ?? false,
        banReason: user.banReason,
        bannedAt: user.bannedAt,
        kycStatus: kycOf(user),
        kycUpdatedAt: user.kycUpdatedAt,
        kycDocumentType: user.kycDocumentType,
        kycSessionId: user.kycSessionId,
        isDemo: user.tokenIdentifier.startsWith("demo|"),
        joinedAt: user._creationTime,
      },
      stats: {
        listings: listedTools.filter((t) => !t.removed).length,
        loansLent: lending.length,
        loansBorrowed: borrowing.length,
        avgRating: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null,
        reviews: ratings.length,
      },
      kycSessions: sessions.sort((a, b) => b.createdAt - a.createdAt),
      listedTools: listedTools.sort((a, b) => Number(a.removed) - Number(b.removed) || b.createdAt - a.createdAt),
      requests: requests.sort((a, b) => b.createdAt - a.createdAt),
      loans: loans.sort((a, b) => b.startDate.localeCompare(a.startDate)),
      reviewsReceived: reviewsReceived.sort((a, b) => b.createdAt - a.createdAt),
      reviewsWritten: reviewsWritten.sort((a, b) => b.createdAt - a.createdAt),
      auditLogs: [...audit, ...acted].sort((a, b) => b.createdAt - a.createdAt).slice(0, 60),
    };
  },
});

export const listAllTools = query({
  args: {
    search: v.optional(v.string()),
    category: v.optional(categoryValidator),
    includeDeleted: v.optional(v.boolean()),
  },
  handler: async (ctx, { search, category, includeDeleted }) => {
    await requireAdmin(ctx);
    const tools = await ctx.db.query("tools").collect();
    const today = todayUtc();
    const q = (search ?? "").trim().toLowerCase();
    const rows = [];
    for (const t of tools) {
      if (!includeDeleted && t.removed) continue;
      if (category && t.category !== category) continue;
      const owner = await ctx.db.get(t.ownerId);
      if (q && !`${t.name} ${owner?.name ?? ""} ${t.category}`.toLowerCase().includes(q)) continue;
      const loans = await ctx.db
        .query("loans")
        .withIndex("by_tool_status", (q2) => q2.eq("toolId", t._id).eq("status", "active"))
        .collect();
      const reviews = await ctx.db
        .query("toolReviews")
        .withIndex("by_tool", (q2) => q2.eq("toolId", t._id))
        .collect();
      const likes = await ctx.db
        .query("toolLikes")
        .withIndex("by_tool", (q2) => q2.eq("toolId", t._id))
        .collect();
      const media = await resolveMedia(ctx, t);
      rows.push({
        _id: t._id,
        name: t.name,
        category: t.category,
        condition: t.condition,
        removed: t.removed,
        removedByAdmin: t.removedByAdmin ?? false,
        ownerId: t.ownerId,
        ownerName: owner?.name ?? "Neighbor",
        ownerTrusted: owner?.trustedLender ?? false,
        ownerKycStatus: kycOf(owner),
        availability: loans.some((l) => l.startDate <= today) ? "lent out" : loans.length ? "reserved" : "available",
        activeLoans: loans.length,
        reviewCount: reviews.length,
        avgRating: reviews.length ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10 : null,
        likeCount: likes.length,
        cover: media.find((m) => m.kind === "image") ?? media[0] ?? null,
        createdAt: t._creationTime,
      });
    }
    return rows.sort((a, b) => Number(a.removed) - Number(b.removed) || b.createdAt - a.createdAt);
  },
});

export const getToolDetail = query({
  args: { toolId: v.string() },
  handler: async (ctx, { toolId }) => {
    await requireAdmin(ctx);
    const id = ctx.db.normalizeId("tools", toolId);
    const tool = id ? await ctx.db.get(id) : null;
    if (!tool) return null;
    const owner = await ctx.db.get(tool.ownerId);
    const today = todayUtc();

    const requests = await ctx.db
      .query("requests")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();
    const loans = await ctx.db.query("loans").collect();
    const toolLoans = loans.filter((l) => l.toolId === tool._id);
    const history = [];
    for (const r of requests) {
      const borrower = await ctx.db.get(r.borrowerId);
      const loan = toolLoans.find((l) => l.requestId === r._id);
      history.push({
        _id: r._id,
        borrowerId: r.borrowerId,
        borrowerName: borrower?.name ?? "Neighbor",
        borrowerTrusted: borrower?.trustedLender ?? false,
        borrowerKycStatus: kycOf(borrower),
        startDate: r.startDate,
        endDate: r.endDate,
        status: r.status,
        message: r.message,
        loanId: loan?._id,
        pickupWindow: loan?.pickupWindow ?? r.pickupWindow,
        lastReminderAt: loan?.lastReminderAt,
        loanStatus: loan?.status,
        overdue: loan?.status === "active" && isOverdue(loan.endDate, today),
        returnedAt: loan?.returnedAt,
        createdAt: r._creationTime,
      });
    }

    const comments = await ctx.db
      .query("toolComments")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();
    const commentRows = [];
    for (const c of comments) {
      const author = await ctx.db.get(c.authorId);
      commentRows.push({
        _id: c._id,
        authorId: c.authorId,
        authorName: c.authorName,
        authorTrusted: author?.trustedLender ?? false,
        authorKycStatus: kycOf(author),
        body: c.body,
        createdAt: c.createdAt,
      });
    }
    const reviews = await ctx.db
      .query("toolReviews")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();
    const reviewRows = [];
    for (const r of reviews) {
      const reviewer = await ctx.db.get(r.reviewerId);
      reviewRows.push({
        _id: r._id,
        reviewerId: r.reviewerId,
        reviewerName: r.reviewerName,
        reviewerTrusted: reviewer?.trustedLender ?? false,
        reviewerKycStatus: kycOf(reviewer),
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
      });
    }
    const likes = await ctx.db
      .query("toolLikes")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();

    const targetIds = new Set<string>([tool._id, ...toolLoans.map((l) => l._id)]);
    const audit = await auditFor(ctx, targetIds);
    const activeLoans = toolLoans.filter((l) => l.status === "active");

    return {
      tool: {
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        removed: tool.removed,
        removedByAdmin: tool.removedByAdmin ?? false,
        createdAt: tool._creationTime,
        mediaUrls: await resolveMedia(ctx, tool),
        availability: activeLoans.some((l) => l.startDate <= today) ? "lent out" : activeLoans.length ? "reserved" : "available",
        likeCount: likes.length,
        avgRating: reviews.length ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10 : null,
        reviewCount: reviews.length,
      },
      owner: owner
        ? {
            _id: owner._id,
            name: owner.name,
            trustedLender: owner.trustedLender ?? false,
            kycStatus: kycOf(owner),
            banned: owner.banned ?? false,
            role: owner.role,
          }
        : null,
      bookedRanges: activeLoans
        .map((l) => ({ startDate: l.startDate, endDate: l.endDate, status: "approved" as const }))
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
      history: history.sort((a, b) => b.startDate.localeCompare(a.startDate)),
      comments: commentRows.sort((a, b) => b.createdAt - a.createdAt),
      reviews: reviewRows.sort((a, b) => b.createdAt - a.createdAt),
      auditLogs: audit,
      hasActiveLoan: activeLoans.length > 0,
    };
  },
});

export const listAuditLogs = query({
  args: { targetType: v.optional(v.union(v.literal("all"), auditTargetValidator)), search: v.optional(v.string()) },
  handler: async (ctx, { targetType, search }) => {
    await requireAdmin(ctx);
    const logs = await ctx.db.query("auditLogs").withIndex("by_createdAt").order("desc").take(500);
    const q = (search ?? "").trim().toLowerCase();
    return logs.filter((l) => {
      if (targetType && targetType !== "all" && l.targetType !== targetType) return false;
      if (q && !`${l.actorName} ${l.action} ${l.targetLabel} ${l.details ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  },
});

export const listKycSessions = query({
  args: {
    status: v.optional(v.string()),
    search: v.optional(v.string()),
  },
  handler: async (ctx, { status, search }) => {
    await requireAdmin(ctx);
    const sessions = await ctx.db.query("kycSessions").collect();
    const users = await ctx.db.query("users").collect();
    const byId = new Map(users.map((u) => [u._id, u]));
    const q = (search ?? "").trim().toLowerCase();
    const rows = sessions
      .map((s) => {
        const u = byId.get(s.userId);
        return {
          _id: s._id,
          userId: s.userId,
          sessionId: s.sessionId,
          workflowId: s.workflowId,
          status: s.status,
          createdAt: s.createdAt,
          updatedAt: s.updatedAt,
          userName: u?.name ?? "Neighbor",
          userTrusted: u?.trustedLender ?? false,
          userKycStatus: kycOf(u),
          documentType: u?.kycDocumentType,
        };
      })
      .filter((s) => {
        if (status && status !== "all" && s.userKycStatus !== status) return false;
        if (q && !`${s.userName} ${s.sessionId} ${s.status}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);

    const summary = {
      approved: users.filter((u) => kycOf(u) === "approved").length,
      pending: users.filter((u) => kycOf(u) === "pending").length,
      inReview: users.filter((u) => kycOf(u) === "in_review").length,
      declined: users.filter((u) => kycOf(u) === "declined").length,
      unverified: users.filter((u) => kycOf(u) === "unverified").length,
      total: users.length,
    };
    const neighbors = users
      .map((u) => ({
        _id: u._id,
        name: u.name,
        trustedLender: u.trustedLender ?? false,
        kycStatus: kycOf(u),
        kycUpdatedAt: u.kycUpdatedAt,
        sessions: sessions.filter((s) => s.userId === u._id).length,
      }))
      .filter((u) => {
        if (status && status !== "all" && u.kycStatus !== status) return false;
        if (q && !u.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return { sessions: rows, summary, neighbors };
  },
});

export const listLoans = query({
  args: { status: v.optional(v.union(v.literal("all"), v.literal("active"), v.literal("returned"), v.literal("overdue"))) },
  handler: async (ctx, { status }) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").collect();
    const today = todayUtc();
    const rows = [];
    for (const l of loans) {
      const overdue = l.status === "active" && isOverdue(l.endDate, today);
      if (status === "overdue" && !overdue) continue;
      if ((status === "active" || status === "returned") && l.status !== status) continue;
      const tool = await ctx.db.get(l.toolId);
      const borrower = await ctx.db.get(l.borrowerId);
      const lender = await ctx.db.get(l.lenderId);
      rows.push({
        _id: l._id,
        toolId: l.toolId,
        toolName: tool?.name ?? "Removed tool",
        borrowerId: l.borrowerId,
        borrowerName: borrower?.name ?? "Neighbor",
        borrowerTrusted: borrower?.trustedLender ?? false,
        borrowerKycStatus: kycOf(borrower),
        lenderId: l.lenderId,
        lenderName: lender?.name ?? "Neighbor",
        lenderTrusted: lender?.trustedLender ?? false,
        lenderKycStatus: kycOf(lender),
        startDate: l.startDate,
        endDate: l.endDate,
        status: l.status,
        overdue,
      });
    }
    return rows.sort(
      (a, b) => Number(b.status === "active") - Number(a.status === "active") || b.endDate.localeCompare(a.endDate),
    );
  },
});
