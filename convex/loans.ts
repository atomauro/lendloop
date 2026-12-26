import { v, ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { currentUser, isAdmin, requireAdmin, requireUser } from "./lib/auth";
import { isOverdue, todayUtc } from "./lib/dates";

async function activityFor(ctx: QueryCtx, loanId: Doc<"loans">["_id"]) {
  const events = await ctx.db
    .query("automationEvents")
    .withIndex("by_loan", (q) => q.eq("loanId", loanId))
    .collect();
  return events
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 5)
    .map((e) => ({ kind: e.kind, status: e.status, summary: e.summary, at: e.updatedAt }));
}

async function decorate(ctx: QueryCtx, loan: Doc<"loans">, withActivity: boolean) {
  const tool = await ctx.db.get(loan.toolId);
  const borrower = await ctx.db.get(loan.borrowerId);
  const lender = await ctx.db.get(loan.lenderId);
  const today = todayUtc();
  return {
    _id: loan._id,
    toolName: tool?.name ?? "Removed tool",
    category: tool?.category ?? "other",
    borrowerName: borrower?.name ?? "Neighbor",
    lenderName: lender?.name ?? "Neighbor",
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    overdue: loan.status === "active" && isOverdue(loan.endDate, today),
    returnedAt: loan.returnedAt,
    activity: withActivity ? await activityFor(ctx, loan._id) : [],
  };
}

/** Loans where I am the borrower or the lender, with recent automation activity. */
export const myLoans = query({
  args: {},
  handler: async (ctx) => {
    const me = await currentUser(ctx);
    if (!me) return [];
    const borrowing = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", me._id))
      .collect();
    const lending = await ctx.db
      .query("loans")
      .withIndex("by_lender", (q) => q.eq("lenderId", me._id))
      .collect();
    const out = [];
    for (const loan of [...borrowing, ...lending]) {
      out.push({ ...(await decorate(ctx, loan, true)), role: loan.borrowerId === me._id ? "borrower" : "lender" });
    }
    return out.sort(
      (a, b) => Number(b.status === "active") - Number(a.status === "active") || b.endDate.localeCompare(a.endDate),
    );
  },
});

/** Admin: every loan. */
export const adminAllLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").collect();
    const out = [];
    for (const loan of loans) out.push(await decorate(ctx, loan, true));
    return out.sort(
      (a, b) => Number(b.status === "active") - Number(a.status === "active") || b.endDate.localeCompare(a.endDate),
    );
  },
});

/** The lender confirms the tool came back. Admins can also close a loan. */
export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const me = await requireUser(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new ConvexError("Loan not found.");
    if (loan.lenderId !== me._id && !isAdmin(me)) {
      throw new ConvexError("Only the lender can mark this loan as returned.");
    }
    if (loan.status === "returned") return; // idempotent
    await ctx.db.patch(loanId, { status: "returned", returnedAt: Date.now() });
    await ctx.scheduler.runAfter(0, internal.automation.dispatchRequestEvent, {
      requestId: loan.requestId,
      event: "returned",
      recipientId: loan.borrowerId,
      loanId,
    });
  },
});
