import { v, ConvexError } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { currentUser, isAdmin, requireActiveUser } from "./lib/auth";
import { notifyUser } from "./notifications";

export type SocialSummary = {
  likeCount: number;
  likedByMe: boolean;
  avgRating: number | null;
  reviewCount: number;
};

/** Like and rating totals for one tool. Used to enrich listing queries. */
export async function socialSummary(
  ctx: QueryCtx,
  toolId: Id<"tools">,
  meId: Id<"users"> | null,
): Promise<SocialSummary> {
  const likes = await ctx.db
    .query("toolLikes")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .collect();
  const reviews = await ctx.db
    .query("toolReviews")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .collect();
  const avg =
    reviews.length === 0
      ? null
      : Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10;
  return {
    likeCount: likes.length,
    likedByMe: meId !== null && likes.some((l) => l.userId === meId),
    avgRating: avg,
    reviewCount: reviews.length,
  };
}

async function liveTool(ctx: QueryCtx, toolId: Id<"tools">) {
  const tool = await ctx.db.get(toolId);
  return tool && !tool.removed ? tool : null;
}

function cleanBody(value: string, field: string, min: number, max: number): string {
  const trimmed = value.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();
  if (trimmed.length < min) {
    throw new ConvexError(min > 0 ? `${field} needs at least ${min} characters.` : `${field} is required.`);
  }
  if (trimmed.length > max) throw new ConvexError(`${field} can be at most ${max} characters.`);
  return trimmed;
}

/** Saves or unsaves a tool for the signed-in neighbor. */
export const toggleLike = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const me = await requireActiveUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removed) throw new ConvexError("This tool is no longer listed.");
    const existing = await ctx.db
      .query("toolLikes")
      .withIndex("by_tool_user", (q) => q.eq("toolId", toolId).eq("userId", me._id))
      .collect();
    let liked: boolean;
    if (existing.length > 0) {
      for (const like of existing) await ctx.db.delete(like._id);
      liked = false;
    } else {
      await ctx.db.insert("toolLikes", { toolId, userId: me._id, createdAt: Date.now() });
      liked = true;
    }
    const likes = await ctx.db
      .query("toolLikes")
      .withIndex("by_tool", (q) => q.eq("toolId", toolId))
      .collect();
    return { liked, count: likes.length };
  },
});

/** Public question or comment on a listing. */
export const addComment = mutation({
  args: { toolId: v.id("tools"), body: v.string() },
  handler: async (ctx, { toolId, body }) => {
    const me = await requireActiveUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removed) throw new ConvexError("This tool is no longer listed.");
    const clean = cleanBody(body, "Comment", 2, 500);
    const commentId = await ctx.db.insert("toolComments", {
      toolId,
      authorId: me._id,
      authorName: me.name,
      body: clean,
      createdAt: Date.now(),
    });
    if (tool.ownerId !== me._id) {
      const excerpt = clean.length > 160 ? clean.slice(0, 157) + "…" : clean;
      await notifyUser(ctx, tool.ownerId, {
        type: "comment_added",
        title: "New comment on " + tool.name,
        body: me.name + ": " + excerpt,
        href: "/board?tool=" + toolId,
      });
    } else {
      // The owner's reply notifies neighbors who previously commented on this listing.
      const previous = await ctx.db
        .query("toolComments")
        .withIndex("by_tool", (q) => q.eq("toolId", toolId))
        .collect();
      const participants = [...new Set(previous.map((c) => c.authorId))].filter((id) => id !== me._id).slice(0, 20);
      const excerpt = clean.length > 160 ? clean.slice(0, 157) + "…" : clean;
      for (const participant of participants) {
        await notifyUser(ctx, participant, {
          type: "comment_added",
          title: "Owner replied on " + tool.name,
          body: me.name + ": " + excerpt,
          href: "/board?tool=" + toolId,
        });
      }
    }
    return commentId;
  },
});

/** Authors can delete their own comments; admins can delete any. */
export const deleteComment = mutation({
  args: { commentId: v.id("toolComments") },
  handler: async (ctx, { commentId }) => {
    const me = await requireActiveUser(ctx);
    const comment = await ctx.db.get(commentId);
    if (!comment) throw new ConvexError("Comment not found.");
    if (comment.authorId !== me._id && !isAdmin(me)) {
      throw new ConvexError("You can only delete your own comments.");
    }
    await ctx.db.delete(commentId);
  },
});

/**
 * Verified review: only the borrower of a returned loan can review, once per request.
 * A request counts as returned when its loan has been marked returned by the lender.
 */
export const submitReview = mutation({
  args: { requestId: v.id("requests"), rating: v.number(), comment: v.string() },
  handler: async (ctx, { requestId, rating, comment }) => {
    const me = await requireActiveUser(ctx);
    const request = await ctx.db.get(requestId);
    if (!request) throw new ConvexError("Request not found.");
    if (request.borrowerId !== me._id) throw new ConvexError("Only the borrower can review this loan.");
    const loan = await ctx.db
      .query("loans")
      .withIndex("by_request", (q) => q.eq("requestId", requestId))
      .unique();
    if (!loan || loan.status !== "returned") {
      throw new ConvexError("You can review a tool after it has been returned.");
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new ConvexError("Choose a rating from 1 to 5 stars.");
    }
    const clean = cleanBody(comment, "Review", 0, 600);
    const existing = await ctx.db
      .query("toolReviews")
      .withIndex("by_request", (q) => q.eq("requestId", requestId))
      .first();
    if (existing) throw new ConvexError("You already reviewed this loan.");
    return await ctx.db.insert("toolReviews", {
      toolId: request.toolId,
      requestId,
      reviewerId: me._id,
      reviewerName: me.name,
      rating,
      comment: clean,
      createdAt: Date.now(),
    });
  },
});

/** Public social snapshot for one tool: likes, ratings, Q&A comments, and verified reviews. */
export const getToolSocial = query({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const me = await currentUser(ctx);
    const tool = await liveTool(ctx, toolId);
    if (!tool) {
      return { likeCount: 0, likedByMe: false, avgRating: null, reviewCount: 0, comments: [], reviews: [] };
    }
    const summary = await socialSummary(ctx, toolId, me?._id ?? null);
    const comments = await ctx.db
      .query("toolComments")
      .withIndex("by_tool", (q) => q.eq("toolId", toolId))
      .collect();
    const reviews = await ctx.db
      .query("toolReviews")
      .withIndex("by_tool", (q) => q.eq("toolId", toolId))
      .collect();
    return {
      ...summary,
      comments: await Promise.all(comments
        .sort((a, b) => a.createdAt - b.createdAt)
        .slice(-100)
        .map(async (c) => ({
          _id: c._id,
          authorName: c.authorName,
          body: c.body,
          createdAt: c.createdAt,
          canDelete: me !== null && (c.authorId === me._id || isAdmin(me)),
          isOwner: c.authorId === tool.ownerId,
          authorTrusted: (await ctx.db.get(c.authorId))?.trustedLender ?? false,
          authorKycStatus: (await ctx.db.get(c.authorId))?.kycStatus ?? "unverified",
        }))),
      reviews: await Promise.all(reviews
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 50)
        .map(async (r) => ({
          _id: r._id,
          reviewerName: r.reviewerName,
          rating: r.rating,
          comment: r.comment,
          createdAt: r.createdAt,
          reviewerTrusted: (await ctx.db.get(r.reviewerId))?.trustedLender ?? false,
          reviewerKycStatus: (await ctx.db.get(r.reviewerId))?.kycStatus ?? "unverified",
        }))),
    };
  },
});
