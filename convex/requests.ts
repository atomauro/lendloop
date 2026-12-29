import { v, ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { currentUser, requireActiveUser, requireUser } from "./lib/auth";
import { rangesOverlap, todayUtc, validateRange } from "./lib/dates";
import { cleanOptionalText } from "./lib/validate";
import { notifyUser } from "./notifications";
import { pickupWindowValidator } from "./schema";

async function activeLoansForTool(ctx: QueryCtx | MutationCtx, toolId: Id<"tools">) {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "active"))
    .collect();
}

async function hasConflict(
  ctx: QueryCtx | MutationCtx,
  toolId: Id<"tools">,
  startDate: string,
  endDate: string,
) {
  const loans = await activeLoansForTool(ctx, toolId);
  const today = todayUtc();
  return loans.some((l) => {
    // An overdue tool is still with its borrower, so today remains unavailable until it returns.
    const end = l.endDate < today ? today : l.endDate;
    return rangesOverlap(startDate, endDate, l.startDate, end);
  });
}

async function queueNotification(
  ctx: MutationCtx,
  request: Doc<"requests">,
  event: "created" | "approved" | "declined" | "cancelled",
) {
  // The recipient is the other party: the lender hears about new or cancelled requests,
  // the borrower hears about approvals and declines.
  const recipientId = event === "created" || event === "cancelled" ? request.lenderId : request.borrowerId;
  await ctx.scheduler.runAfter(0, internal.automation.dispatchRequestEvent, {
    requestId: request._id,
    event,
    recipientId,
  });
  if (event === "cancelled") return;
  const tool = await ctx.db.get(request.toolId);
  const toolName = tool?.name ?? "your tool";
  const dates = request.startDate === request.endDate
    ? formatDay(request.startDate)
    : formatDay(request.startDate) + " – " + formatDay(request.endDate);
  const pickup = "Pickup: " + (request.pickupWindow ?? "Flexible") + ".";
  if (event === "created") {
    const borrower = await ctx.db.get(request.borrowerId);
    await notifyUser(ctx, recipientId, {
      type: "request_received",
      title: "New request for " + toolName,
      body: (borrower?.name ?? "A neighbor") + " asked to borrow " + toolName + " (" + dates + "). " + pickup,
      href: "/board?tab=incoming",
    });
  } else if (event === "approved") {
    await notifyUser(ctx, recipientId, {
      type: "request_approved",
      title: "Request approved: " + toolName,
      body: "Your loan of " + toolName + " is confirmed (" + dates + "). " + pickup + " Please return it by the end of " + formatDay(request.endDate) + " (UTC).",
      href: "/board?tab=loans",
    });
  } else {
    await notifyUser(ctx, recipientId, {
      type: "request_declined",
      title: "Request declined: " + toolName,
      body: "Your request for " + toolName + " (" + dates + ") was declined. You can choose other dates or browse similar tools.",
      href: "/board?tab=requests",
    });
  }
}

function formatDay(iso: string): string {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export const create = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    message: v.optional(v.string()),
    pickupWindow: v.optional(pickupWindowValidator),
  },
  handler: async (ctx, args) => {
    const me = await requireActiveUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.removed) throw new ConvexError("This tool is no longer listed.");
    if (tool.ownerId === me._id) throw new ConvexError("You cannot borrow your own tool.");
    validateRange(args.startDate, args.endDate);

    if (await hasConflict(ctx, tool._id, args.startDate, args.endDate)) {
      throw new ConvexError("This tool is already booked for part of those dates.");
    }

    const mine = await ctx.db
      .query("requests")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", me._id))
      .collect();
    const duplicate = mine.find(
      (r) =>
        r.toolId === tool._id &&
        r.status === "pending" &&
        rangesOverlap(args.startDate, args.endDate, r.startDate, r.endDate),
    );
    if (duplicate) throw new ConvexError("You already have a pending request for those dates.");

    const requestId = await ctx.db.insert("requests", {
      toolId: tool._id,
      borrowerId: me._id,
      lenderId: tool.ownerId,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      pickupWindow: args.pickupWindow ?? "Flexible",
      message: cleanOptionalText(args.message, "Message", 300),
    });
    const request = (await ctx.db.get(requestId))!;
    await queueNotification(ctx, request, "created");
    return requestId;
  },
});

export const approve = mutation({
  args: { requestId: v.id("requests") },
  handler: async (ctx, { requestId }) => {
    const me = await requireActiveUser(ctx);
    const request = await ctx.db.get(requestId);
    if (!request) throw new ConvexError("Request not found.");
    if (request.borrowerId === me._id) throw new ConvexError("You cannot approve your own request.");
    if (request.status !== "pending") throw new ConvexError("This request was already handled.");
    const tool = await ctx.db.get(request.toolId);
    if (!tool || tool.removed) throw new ConvexError("This listing was removed.");
    // The current owner decides, even if the stored lender id is stale.
    if (tool.ownerId !== me._id || request.lenderId !== me._id) {
      throw new ConvexError("Only the owner of this tool can approve requests.");
    }
    if (request.endDate < todayUtc()) {
      throw new ConvexError("The requested dates have already passed. Decline this request so the borrower can choose new dates.");
    }
    const borrower = await ctx.db.get(request.borrowerId);
    if (!borrower || borrower.banned) {
      throw new ConvexError("This borrower is not available to borrow tools right now.");
    }

    // Convex mutations are serializable transactions, so two approvals racing for the
    // same dates cannot both succeed: the second one sees the first loan and fails.
    if (await hasConflict(ctx, tool._id, request.startDate, request.endDate)) {
      throw new ConvexError("Those dates now overlap an approved loan.");
    }

    await ctx.db.patch(requestId, { status: "approved" });
    const loanId = await ctx.db.insert("loans", {
      requestId,
      toolId: tool._id,
      borrowerId: request.borrowerId,
      lenderId: request.lenderId,
      startDate: request.startDate,
      endDate: request.endDate,
      status: "active",
      ...(request.pickupWindow ? { pickupWindow: request.pickupWindow } : {}),
    });

    // Other pending requests that now overlap are declined automatically.
    const pending = await ctx.db
      .query("requests")
      .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", "pending"))
      .collect();
    for (const other of pending) {
      if (other._id === requestId) continue;
      if (rangesOverlap(request.startDate, request.endDate, other.startDate, other.endDate)) {
        await ctx.db.patch(other._id, { status: "declined" });
        await queueNotification(ctx, { ...other, status: "declined" }, "declined");
      }
    }

    await queueNotification(ctx, { ...request, status: "approved" }, "approved");
    return loanId;
  },
});

export const decline = mutation({
  args: { requestId: v.id("requests") },
  handler: async (ctx, { requestId }) => {
    const me = await requireUser(ctx);
    const request = await ctx.db.get(requestId);
    if (!request) throw new ConvexError("Request not found.");
    if (request.borrowerId === me._id) throw new ConvexError("You cannot decline your own request.");
    if (request.status !== "pending") throw new ConvexError("This request was already handled.");
    const tool = await ctx.db.get(request.toolId);
    if (!tool || tool.ownerId !== me._id || request.lenderId !== me._id) {
      throw new ConvexError("Only the owner of this tool can decline requests.");
    }
    await ctx.db.patch(requestId, { status: "declined" });
    await queueNotification(ctx, { ...request, status: "declined" }, "declined");
  },
});

export const cancel = mutation({
  args: { requestId: v.id("requests") },
  handler: async (ctx, { requestId }) => {
    const me = await requireUser(ctx);
    const request = await ctx.db.get(requestId);
    if (!request) throw new ConvexError("Request not found.");
    if (request.borrowerId !== me._id) throw new ConvexError("You can only cancel your own requests.");
    if (request.status !== "pending") throw new ConvexError("Only pending requests can be cancelled.");
    await ctx.db.patch(requestId, { status: "cancelled" });
    await queueNotification(ctx, { ...request, status: "cancelled" }, "cancelled");
  },
});

async function decorate(ctx: QueryCtx, r: Doc<"requests">) {
  const tool = await ctx.db.get(r.toolId);
  const borrower = await ctx.db.get(r.borrowerId);
  const lender = await ctx.db.get(r.lenderId);
  const loan = await ctx.db
    .query("loans")
    .withIndex("by_request", (q) => q.eq("requestId", r._id))
    .unique();
  const review = await ctx.db
    .query("toolReviews")
    .withIndex("by_request", (q) => q.eq("requestId", r._id))
    .first();
  return {
    reviewed: review !== null,
    reviewRating: review?.rating ?? null,
    _id: r._id,
    toolId: r.toolId,
    toolName: tool?.name ?? "Removed tool",
    category: tool?.category ?? "other",
    startDate: r.startDate,
    endDate: r.endDate,
    status: r.status,
    message: r.message,
    pickupWindow: r.pickupWindow,
    borrowerName: borrower?.name ?? "Neighbor",
    lenderName: lender?.name ?? "Neighbor",
    borrowerTrusted: borrower?.trustedLender ?? false,
    borrowerKycStatus: borrower?.kycStatus ?? "unverified",
    lenderTrusted: lender?.trustedLender ?? false,
    lenderKycStatus: lender?.kycStatus ?? "unverified",
    loanId: loan?._id,
    loanStatus: loan?.status,
    createdAt: r._creationTime,
  };
}

/** Requests I sent to borrow someone else's tool. */
export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await currentUser(ctx);
    if (!me) return [];
    const rows = await ctx.db
      .query("requests")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", me._id))
      .collect();
    const out = [];
    for (const r of rows) out.push(await decorate(ctx, r));
    return out.sort((a, b) => b.createdAt - a.createdAt);
  },
});

/** Requests from neighbors who want to borrow my tools. */
export const incomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await currentUser(ctx);
    if (!me) return [];
    const rows = await ctx.db
      .query("requests")
      .withIndex("by_lender", (q) => q.eq("lenderId", me._id))
      .collect();
    const out = [];
    for (const r of rows) out.push(await decorate(ctx, r));
    return out.sort(
      (a, b) => Number(b.status === "pending") - Number(a.status === "pending") || b.createdAt - a.createdAt,
    );
  },
});

/**
 * Booked dates for a tool: every approved request whose loan is still active.
 * Public and strictly non-PII: only dates and a status are returned.
 */
export const getBookedRanges = query({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removed) return [];
    const loans = await activeLoansForTool(ctx, toolId);
    const today = todayUtc();
    return loans
      .map((l) => ({
        startDate: l.startDate,
        endDate: l.endDate < today ? today : l.endDate,
        status: "approved" as const,
      }))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  },
});
