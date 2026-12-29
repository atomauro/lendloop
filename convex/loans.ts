import { v, ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { currentUser, isAdmin, requireAdmin, requireUser } from "./lib/auth";
import { isOverdue, todayUtc } from "./lib/dates";
import { notifyUser } from "./notifications";
import { writeAudit } from "./lib/audit";
import { getLoanTimingState } from "./lib/loanTiming";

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
    borrowerTrusted: borrower?.trustedLender ?? false,
    borrowerKycStatus: borrower?.kycStatus ?? "unverified",
    lenderTrusted: lender?.trustedLender ?? false,
    lenderKycStatus: lender?.kycStatus ?? "unverified",
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    overdue: loan.status === "active" && isOverdue(loan.endDate, today),
    returnedAt: loan.returnedAt,
    pickupWindow: loan.pickupWindow,
    lastReminderAt: loan.lastReminderAt,
    requestId: loan.requestId,
    toolId: loan.toolId,
    reviewed: await ctx.db
      .query("toolReviews")
      .withIndex("by_request", (q) => q.eq("requestId", loan.requestId))
      .first()
      .then((r) => r !== null),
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
    const tool = await ctx.db.get(loan.toolId);
    const toolName = tool?.name ?? "your borrowed tool";
    await notifyUser(ctx, loan.borrowerId, {
      type: "loan_returned",
      title: "Return confirmed: " + toolName,
      body: "Thanks for returning " + toolName + ". Leave a verified review to help your neighbors choose their next tool.",
      href: "/board?tab=loans&review=" + loan.requestId,
    });
    await ctx.scheduler.runAfter(0, internal.automation.dispatchRequestEvent, {
      requestId: loan.requestId,
      event: "returned",
      recipientId: loan.borrowerId,
      loanId,
    });
  },
});

/** Runs every 6 hours. Each active loan notifies both parties once before its deadline and once when overdue. */
export const checkLoanDeadlines = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args) => {
    const now = Date.now();
    const page = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .paginate({ numItems: 50, cursor: args.cursor ?? null });

    let dueSoon = 0;
    let overdue = 0;
    for (const loan of page.page) {
      if (loan.status !== "active") continue;
      const timing = getLoanTimingState(loan.startDate, loan.endDate, loan.status, now);
      const isDueSoon =
        (timing.phase === "active" || timing.phase === "due_today") && timing.daysRemaining <= 1;
      const isLate = timing.phase === "overdue";
      if (isDueSoon && loan.dueSoonNotifiedAt !== undefined) continue;
      if (isLate && loan.overdueNotifiedAt !== undefined) continue;
      if (!isDueSoon && !isLate) continue;

      const tool = await ctx.db.get(loan.toolId);
      const borrower = await ctx.db.get(loan.borrowerId);
      const lender = await ctx.db.get(loan.lenderId);
      const toolName = tool?.name ?? "Borrowed tool";
      const borrowerName = borrower?.name ?? "The borrower";
      const lenderName = lender?.name ?? "the owner";

      if (isLate) {
        await notifyUser(ctx, loan.borrowerId, {
          type: "loan_overdue",
          title: "Overdue: " + toolName,
          body: toolName + " was due on " + loan.endDate + ". Please return it to " + lenderName + " as soon as possible.",
          href: "/board?tab=loans",
        });
        if (loan.lenderId !== loan.borrowerId) {
          await notifyUser(ctx, loan.lenderId, {
            type: "loan_overdue",
            title: "Overdue loan: " + toolName,
            body: borrowerName + " has not returned " + toolName + ", which was due on " + loan.endDate + ". You can send a reminder from your loans.",
            href: "/board?tab=loans",
          });
        }
        await ctx.db.patch(loan._id, { overdueNotifiedAt: now });
        await writeAudit(ctx, {
          actorName: "LendLoop",
          action: "loan.overdue",
          targetType: "loan",
          targetId: loan._id,
          targetLabel: toolName,
          details: "Loan to " + borrowerName + " became overdue. Due date: " + loan.endDate + ". Borrower and lender notified.",
          createdAt: now,
        });
        overdue++;
      } else {
        const when = timing.phase === "due_today" ? "today" : "tomorrow";
        await notifyUser(ctx, loan.borrowerId, {
          type: "loan_due_soon",
          title: toolName + " is due " + when,
          body: "Please return " + toolName + " to " + lenderName + " by the end of " + loan.endDate + " (UTC).",
          href: "/board?tab=loans",
        });
        if (loan.lenderId !== loan.borrowerId) {
          await notifyUser(ctx, loan.lenderId, {
            type: "loan_due_soon",
            title: toolName + " is due " + when,
            body: borrowerName + " is scheduled to return " + toolName + " " + when + " (" + loan.endDate + ").",
            href: "/board?tab=loans",
          });
        }
        await ctx.db.patch(loan._id, { dueSoonNotifiedAt: now });
        dueSoon++;
      }
    }

    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.loans.checkLoanDeadlines, { cursor: page.continueCursor });
    }
    return { dueSoon, overdue };
  },
});
