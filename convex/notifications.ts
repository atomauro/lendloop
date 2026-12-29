import { v, ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalQuery, mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { currentUser, isAdmin, requireActiveUser, requireUser } from "./lib/auth";
import { writeAudit } from "./lib/audit";
import { isInternalPath, renderBrandedNotificationTemplate } from "./lib/notificationTemplates";
import { postWebhook } from "./lib/webhookDelivery";
import { getLoanTimingState, REMINDER_COOLDOWN_MS } from "./lib/loanTiming";

export type NewNotification = Pick<Doc<"notifications">, "type" | "title" | "body" | "href">;

/** Stores an in-app notification and optionally schedules a branded external delivery. */
export async function notifyUser(
  ctx: MutationCtx,
  userId: Id<"users">,
  notification: NewNotification,
): Promise<Id<"notifications"> | null> {
  const user = await ctx.db.get(userId);
  if (!user) return null;
  const notificationId = await ctx.db.insert("notifications", {
    userId,
    type: notification.type,
    title: notification.title,
    body: notification.body,
    href: isInternalPath(notification.href) ? notification.href : "/board",
    createdAt: Date.now(),
  });
  if (process.env.NOTIFICATION_WEBHOOK_URL?.trim()) {
    await ctx.scheduler.runAfter(0, internal.notifications.deliver, { notificationId });
  }
  return notificationId;
}

export async function notifyKycResult(
  ctx: MutationCtx,
  userId: Id<"users">,
  previous: string | undefined,
  next: string,
) {
  if (previous === next || (next !== "approved" && next !== "declined")) return;
  await notifyUser(ctx, userId, {
    type: "kyc_updated",
    title: next === "approved" ? "Your identity is verified" : "Identity verification needs attention",
    body:
      next === "approved"
        ? "Your identity verification was approved. Neighbors will now see your verified status on your profile and listings."
        : "We couldn't verify your identity this time. Open your listings to review your verification status and try again.",
    href: "/board?tab=listings",
  });
}

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const me = await currentUser(ctx);
    if (!me) return { notifications: [], unreadCount: 0 };
    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", me._id))
      .order("desc")
      .take(30);
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_user_read", (q) => q.eq("userId", me._id).eq("readAt", undefined))
      .collect();
    return { notifications, unreadCount: unread.length };
  },
});

export const markRead = mutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, { notificationId }) => {
    const me = await requireUser(ctx);
    const notification = await ctx.db.get(notificationId);
    if (!notification || notification.userId !== me._id) {
      throw new ConvexError("Notification not found.");
    }
    if (notification.readAt === undefined) {
      await ctx.db.patch(notificationId, { readAt: Date.now() });
    }
  },
});

export const markAllRead = mutation({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_user_read", (q) => q.eq("userId", me._id).eq("readAt", undefined))
      .collect();
    const now = Date.now();
    for (const n of unread) await ctx.db.patch(n._id, { readAt: now });
    return { updated: unread.length };
  },
});

export const sendLoanReminder = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const me = await requireActiveUser(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new ConvexError("Loan not found.");
    if (loan.lenderId !== me._id && !isAdmin(me)) {
      throw new ConvexError("Only the lender or an admin can send a return reminder.");
    }
    if (loan.status !== "active") {
      throw new ConvexError("This tool has already been returned.");
    }
    const now = Date.now();
    if (loan.lastReminderAt !== undefined && now - loan.lastReminderAt < REMINDER_COOLDOWN_MS) {
      const hours = Math.max(1, Math.ceil((loan.lastReminderAt + REMINDER_COOLDOWN_MS - now) / 3_600_000));
      throw new ConvexError(
        "A reminder was sent recently. You can send another in " + hours + " hour" + (hours === 1 ? "" : "s") + ".",
      );
    }
    const tool = await ctx.db.get(loan.toolId);
    const lender = await ctx.db.get(loan.lenderId);
    const toolName = tool?.name ?? "your borrowed tool";
    const lenderName = lender?.name ?? "the owner";
    const timing = getLoanTimingState(loan.startDate, loan.endDate, loan.status, now);
    const message =
      timing.phase === "overdue"
        ? "A friendly reminder: " + toolName + " was due back on " + loan.endDate + ". Please return it to " + lenderName + " as soon as you can, or arrange a handoff with them."
        : timing.phase === "due_today"
          ? "A friendly reminder: " + toolName + " is due today. Please arrange the return with " + lenderName + "."
          : "A friendly reminder: " + toolName + " is due back on " + loan.endDate + ". Please arrange the return with " + lenderName + ".";
    await ctx.db.patch(loanId, { lastReminderAt: now });
    await notifyUser(ctx, loan.borrowerId, {
      type: "loan_reminder",
      title: "Reminder to return " + toolName,
      body: message,
      href: "/board?tab=loans",
    });
    await writeAudit(ctx, {
      actor: me,
      action: "loan.reminder",
      targetType: "loan",
      targetId: loanId,
      targetLabel: toolName,
      details: "Return reminder sent to the borrower.",
    });
    return { sentAt: now, nextAvailableAt: now + REMINDER_COOLDOWN_MS };
  },
});

export const deliveryPayload = internalQuery({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, { notificationId }) => {
    const n = await ctx.db.get(notificationId);
    if (!n) return null;
    const user = await ctx.db.get(n.userId);
    if (!user || user.banned) return null;
    // Starter neighborhood accounts have no real contact details.
    if (user.tokenIdentifier.startsWith("demo|lendloop|")) return null;
    return {
      eventId: "notification:" + n._id,
      notificationId: n._id,
      type: n.type,
      title: n.title,
      body: n.body,
      href: n.href,
      createdAt: n.createdAt,
      recipient: { id: user._id, name: user.name, email: user.email ?? null },
    };
  },
});

export const deliver = internalAction({
  args: { notificationId: v.id("notifications"), attempt: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const rawUrl = process.env.NOTIFICATION_WEBHOOK_URL?.trim();
    if (!rawUrl) return;
    const payload = await ctx.runQuery(internal.notifications.deliveryPayload, {
      notificationId: args.notificationId,
    });
    if (!payload) return;

    const attempt = args.attempt ?? 1;
    const key = payload.eventId;
    const status = await ctx.runQuery(internal.automation.eventStatus, { idempotencyKey: key });
    if (status === "sent") return;

    const secret =
      process.env.NOTIFICATION_WEBHOOK_SECRET?.trim() || process.env.N8N_SHARED_SECRET?.trim() || undefined;
    const appUrl = process.env.APP_URL?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim() || undefined;
    const template = renderBrandedNotificationTemplate({
      type: payload.type,
      title: payload.title,
      body: payload.body,
      href: payload.href,
      recipientName: payload.recipient.name,
      appUrl,
    });
    const result = await postWebhook(
      rawUrl,
      { ...payload, url: template.url, subject: template.subject, html: template.html, text: template.text },
      { secret, idempotencyKey: key },
    );

    if (result.ok) {
      await ctx.runMutation(internal.automation.recordEvent, {
        idempotencyKey: key,
        kind: "notification." + payload.type,
        status: "sent",
        summary: "Branded notification delivered",
        incrementAttempt: true,
      });
      return;
    }

    // Keep retry policy consistent with the existing automation webhook.
    const retry = !result.rejected && attempt < 4;
    await ctx.runMutation(internal.automation.recordEvent, {
      idempotencyKey: key,
      kind: "notification." + payload.type,
      status: retry ? "queued" : "failed",
      summary: result.rejected
        ? "Notification webhook URL is not allowed"
        : "Notification delivery failed (" + result.detail + ")" + (retry ? ", retry scheduled" : ""),
      incrementAttempt: true,
    });
    if (retry) {
      await ctx.scheduler.runAfter(30_000 * 2 ** (attempt - 1), internal.notifications.deliver, {
        notificationId: args.notificationId,
        attempt: attempt + 1,
      });
    } else {
      console.error("Notification webhook delivery failed", { key, detail: result.detail });
    }
  },
});
