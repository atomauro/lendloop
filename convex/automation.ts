import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { signRequest } from "./lib/signing";

const MAX_ATTEMPTS = 4;

export const recordEvent = internalMutation({
  args: {
    idempotencyKey: v.string(),
    kind: v.string(),
    status: v.union(v.literal("queued"), v.literal("sent"), v.literal("failed"), v.literal("skipped")),
    loanId: v.optional(v.id("loans")),
    requestId: v.optional(v.id("requests")),
    summary: v.string(),
    incrementAttempt: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", args.idempotencyKey))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, {
        status: args.status,
        summary: args.summary,
        attempts: existing.attempts + (args.incrementAttempt ? 1 : 0),
        updatedAt: now,
        loanId: args.loanId ?? existing.loanId,
      });
      return existing._id;
    }
    return await ctx.db.insert("automationEvents", {
      idempotencyKey: args.idempotencyKey,
      kind: args.kind,
      status: args.status,
      loanId: args.loanId,
      requestId: args.requestId,
      summary: args.summary,
      attempts: args.incrementAttempt ? 1 : 0,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const eventStatus = internalQuery({
  args: { idempotencyKey: v.string() },
  handler: async (ctx, { idempotencyKey }) => {
    const e = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", idempotencyKey))
      .unique();
    return e?.status ?? null;
  },
});

/**
 * Builds the minimal payload for n8n. Only the recipient's contact and the fields
 * needed to write the notification are included. No addresses, no other neighbors.
 */
export const requestEventPayload = internalQuery({
  args: {
    requestId: v.id("requests"),
    event: v.union(
      v.literal("created"),
      v.literal("approved"),
      v.literal("declined"),
      v.literal("cancelled"),
      v.literal("returned"),
    ),
    recipientId: v.id("users"),
    loanId: v.optional(v.id("loans")),
  },
  handler: async (ctx, args) => {
    const request = await ctx.db.get(args.requestId);
    if (!request) return null;
    const tool = await ctx.db.get(request.toolId);
    const recipient = await ctx.db.get(args.recipientId);
    if (!recipient) return null;
    const loan = args.loanId
      ? await ctx.db.get(args.loanId)
      : await ctx.db
          .query("loans")
          .withIndex("by_request", (q) => q.eq("requestId", request._id))
          .unique();
    return {
      eventId: `request:${request._id}:${args.event}`,
      type: `request.${args.event}`,
      requestId: request._id,
      loanId: loan?._id ?? null,
      toolName: tool?.name ?? "a tool",
      startDate: request.startDate,
      endDate: request.endDate,
      recipient: {
        name: recipient.name,
        email: recipient.email ?? null,
        role: recipient._id === request.lenderId ? "lender" : "borrower",
      },
    };
  },
});

export const dispatchRequestEvent = internalAction({
  args: {
    requestId: v.id("requests"),
    event: v.union(
      v.literal("created"),
      v.literal("approved"),
      v.literal("declined"),
      v.literal("cancelled"),
      v.literal("returned"),
    ),
    recipientId: v.id("users"),
    loanId: v.optional(v.id("loans")),
    attempt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const attempt = args.attempt ?? 1;
    const payload = await ctx.runQuery(internal.automation.requestEventPayload, {
      requestId: args.requestId,
      event: args.event,
      recipientId: args.recipientId,
      loanId: args.loanId,
    });
    if (!payload) return;

    const key = payload.eventId;
    const kind = payload.type;
    const loanId = (payload.loanId ?? undefined) as Id<"loans"> | undefined;

    // Already delivered: a retry or duplicate schedule must not notify twice.
    const status = await ctx.runQuery(internal.automation.eventStatus, { idempotencyKey: key });
    if (status === "sent") return;

    const url = process.env.N8N_REQUEST_WEBHOOK_URL;
    const secret = process.env.N8N_SHARED_SECRET;
    if (!url || !secret) {
      await ctx.runMutation(internal.automation.recordEvent, {
        idempotencyKey: key,
        kind,
        status: "skipped",
        requestId: args.requestId,
        loanId,
        summary: "Automation not configured",
      });
      return;
    }

    await ctx.runMutation(internal.automation.recordEvent, {
      idempotencyKey: key,
      kind,
      status: "queued",
      requestId: args.requestId,
      loanId,
      summary: "Notification queued",
      incrementAttempt: true,
    });

    const body = JSON.stringify(payload);
    const path = new URL(url).pathname;
    const { timestamp, signature } = await signRequest(secret, "POST", path, body);

    let ok = false;
    let detail = "";
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-lendloop-timestamp": timestamp,
          "x-lendloop-signature": signature,
          "idempotency-key": key,
        },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      ok = res.ok;
      detail = `HTTP ${res.status}`;
    } catch (err) {
      detail = err instanceof Error ? err.name : "network error";
    }

    if (ok) {
      await ctx.runMutation(internal.automation.recordEvent, {
        idempotencyKey: key,
        kind,
        status: "sent",
        requestId: args.requestId,
        loanId,
        summary: `Notification delivered to automation (${payload.recipient.role})`,
      });
      return;
    }

    if (attempt < MAX_ATTEMPTS) {
      const delayMs = 30_000 * 2 ** (attempt - 1); // 30s, 60s, 120s
      await ctx.runMutation(internal.automation.recordEvent, {
        idempotencyKey: key,
        kind,
        status: "queued",
        requestId: args.requestId,
        loanId,
        summary: `Delivery failed (${detail}), retry ${attempt + 1} scheduled`,
      });
      await ctx.scheduler.runAfter(delayMs, internal.automation.dispatchRequestEvent, {
        ...args,
        attempt: attempt + 1,
      });
      return;
    }

    console.error("n8n webhook delivery failed permanently", { key, detail });
    await ctx.runMutation(internal.automation.recordEvent, {
      idempotencyKey: key,
      kind,
      status: "failed",
      requestId: args.requestId,
      loanId,
      summary: `Notification failed after ${attempt} attempts (${detail})`,
    });
  },
});
