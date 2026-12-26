import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { todayUtc } from "./lib/dates";

/** Overdue = active loan whose end date is before today. Minimal fields for the reminder. */
export const overdueLoans = internalQuery({
  args: {},
  handler: async (ctx) => {
    const today = todayUtc();
    const active = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .collect();
    const out = [];
    for (const loan of active) {
      if (loan.endDate >= today) continue;
      const reminderKey = `overdue:${loan._id}:${today}`;
      const existing = await ctx.db
        .query("automationEvents")
        .withIndex("by_key", (q) => q.eq("idempotencyKey", reminderKey))
        .unique();
      if (existing?.status === "sent") continue; // already reminded today
      const tool = await ctx.db.get(loan.toolId);
      const borrower = await ctx.db.get(loan.borrowerId);
      out.push({
        loanId: loan._id,
        toolName: tool?.name ?? "a tool",
        endDate: loan.endDate,
        reminderDate: today,
        idempotencyKey: reminderKey,
        borrower: { name: borrower?.name ?? "Neighbor", email: borrower?.email ?? null },
      });
    }
    return out;
  },
});

export const recordReminder = internalMutation({
  args: {
    loanId: v.string(),
    reminderDate: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    idempotencyKey: v.string(),
  },
  handler: async (ctx, args) => {
    const loanId = ctx.db.normalizeId("loans", args.loanId);
    if (!loanId) return "not_found" as const;
    const loan = await ctx.db.get(loanId);
    if (!loan) return "not_found" as const;

    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", args.idempotencyKey))
      .unique();
    const now = Date.now();
    const summary =
      args.status === "sent"
        ? `Overdue reminder sent (due ${loan.endDate})`
        : `Overdue reminder failed (due ${loan.endDate})`;

    if (existing) {
      // A reminder already recorded as sent is never downgraded or duplicated by a retry.
      if (existing.status === "sent") return "duplicate" as const;
      await ctx.db.patch(existing._id, {
        status: args.status,
        summary,
        attempts: existing.attempts + 1,
        updatedAt: now,
      });
      return "updated" as const;
    }
    await ctx.db.insert("automationEvents", {
      idempotencyKey: args.idempotencyKey,
      kind: "overdue_reminder",
      status: args.status,
      loanId,
      requestId: loan.requestId,
      summary,
      attempts: 1,
      createdAt: now,
      updatedAt: now,
    });
    return "created" as const;
  },
});

export const recordFailure = internalMutation({
  args: {
    workflow: v.string(),
    executionId: v.string(),
    message: v.string(),
    loanId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const key = `failure:${args.workflow}:${args.executionId}`;
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", key))
      .unique();
    if (existing) return;
    const loanId = args.loanId ? ctx.db.normalizeId("loans", args.loanId) ?? undefined : undefined;
    const now = Date.now();
    await ctx.db.insert("automationEvents", {
      idempotencyKey: key,
      kind: "workflow_failure",
      status: "failed",
      loanId,
      summary: `${args.workflow} failed: ${args.message}`,
      attempts: 1,
      createdAt: now,
      updatedAt: now,
    });
  },
});
