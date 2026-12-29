import { v, ConvexError } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { categoryValidator, conditionValidator } from "./schema";
import { currentUser, isAdmin, requireActiveUser, requireAdmin, trustFlags } from "./lib/auth";
import { todayUtc } from "./lib/dates";
import { cleanText } from "./lib/validate";
import { deleteDetachedMedia, resolveMedia, validateMedia, type MediaItem } from "./lib/media";
import { socialSummary } from "./social";
import { notifyUser } from "./notifications";

export const mediaValidator = v.array(
  v.object({
    storageId: v.optional(v.id("_storage")),
    url: v.optional(v.string()),
    kind: v.union(v.literal("image"), v.literal("video")),
    name: v.optional(v.string()),
  }),
);

type Availability = "available" | "lent out" | "reserved";

async function availabilityFor(ctx: QueryCtx, toolId: Id<"tools">, today: string): Promise<Availability> {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "active"))
    .collect();
  if (loans.some((l) => l.startDate <= today)) return "lent out";
  if (loans.length > 0) return "reserved";
  return "available";
}

/**
 * Public, read-only board. Shows every live listing, including tools with current
 * or upcoming bookings, because neighbors can still reserve other dates.
 * Owner names are abbreviated for signed-out visitors.
 */
export const listPublicAvailable = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await currentUser(ctx);
    const today = todayUtc();
    const tools = await ctx.db.query("tools").withIndex("by_removed", (q) => q.eq("removed", false)).collect();
    const live = tools.filter((t) => !t.removed);
    const out = await Promise.all(live.map(async (tool) => {
      const ownerPromise = ctx.db.get(tool.ownerId);
      const [owner, availability, mediaUrls, social] = await Promise.all([
        ownerPromise,
        availabilityFor(ctx, tool._id, today),
        resolveMedia(ctx, tool),
        socialSummary(ctx, tool._id, viewer?._id ?? null),
      ]);
      const flags = trustFlags(owner);
      const rawName = owner && !owner.banned && !owner.name.includes("@") ? owner.name.trim() : "Neighbor";
      const parts = (rawName || "Neighbor").split(/\s+/);
      const ownerName = viewer
        ? parts.join(" ")
        : parts.length > 1
          ? parts[0] + " " + parts[parts.length - 1].slice(0, 1).toUpperCase() + "."
          : parts[0];
      return {
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        mediaUrls,
        availability,
        ownerName,
        ownerTrusted: flags.trusted,
        ownerKycStatus: flags.kycStatus,
        likeCount: social.likeCount,
        avgRating: social.avgRating,
        reviewCount: social.reviewCount,
      };
    }));
    const rank = { available: 0, reserved: 1, "lent out": 2 } as const;
    return out.sort((a, b) =>
      rank[a.availability] - rank[b.availability] ||
      a.category.localeCompare(b.category) ||
      a.name.localeCompare(b.name),
    );
  },
});

/** Live aggregate statistics for the public home page. Contains no personal information. */
export const getPublicStats = query({
  args: {},
  handler: async (ctx) => {
    const [tools, users, returned, reviews] = await Promise.all([
      ctx.db.query("tools").withIndex("by_removed", (q) => q.eq("removed", false)).collect(),
      ctx.db.query("users").collect(),
      ctx.db.query("loans").withIndex("by_status", (q) => q.eq("status", "returned")).collect(),
      ctx.db.query("toolReviews").collect(),
    ]);
    return {
      tools: tools.filter((t) => !t.removed).length,
      verifiedNeighbors: users.filter((u) => !u.banned && (u.trustedLender || u.kycStatus === "approved")).length,
      completedLoans: returned.length,
      reviewCount: reviews.length,
      avgRating: reviews.length
        ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10
        : null,
    };
  },
});

/** Signed-in board: every active listing with availability, optionally filtered by category. */
export const listAll = query({
  args: { category: v.optional(categoryValidator) },
  handler: async (ctx, { category }) => {
    const me = await currentUser(ctx);
    if (!me) return [];
    const today = todayUtc();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_removed", (q) => q.eq("removed", false))
      .collect();
    const rows = [];
    for (const tool of tools) {
      if (category && tool.category !== category) continue;
      const owner = await ctx.db.get(tool.ownerId);
      rows.push({
        _id: tool._id,
        _creationTime: tool._creationTime,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        availability: await availabilityFor(ctx, tool._id, today),
        ownerName: owner?.name ?? "Neighbor",
        ownerTrusted: owner?.trustedLender ?? false,
        ownerKycStatus: owner?.kycStatus ?? "unverified",
        isMine: tool.ownerId === me._id,
        media: tool.media ?? [],
        mediaUrls: await resolveMedia(ctx, tool),
        ...(await socialSummary(ctx, tool._id, me._id)),
      });
    }
    return rows.sort((a, b) => b._creationTime - a._creationTime || a.name.localeCompare(b.name));
  },
});

export const myListings = query({
  args: {},
  handler: async (ctx) => {
    const me = await currentUser(ctx);
    if (!me) return [];
    const today = todayUtc();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", me._id))
      .collect();
    const rows = [];
    for (const tool of tools.filter((t) => !t.removed)) {
      rows.push({
        ...pick(tool),
        ownerName: me.name,
        ownerTrusted: me.trustedLender ?? false,
        ownerKycStatus: me.kycStatus ?? "unverified",
        mediaUrls: await resolveMedia(ctx, tool),
        availability: await availabilityFor(ctx, tool._id, today),
        ...(await socialSummary(ctx, tool._id, me._id)),
      });
    }
    return rows.sort((a, b) => b._creationTime - a._creationTime);
  },
});

function pick(tool: Doc<"tools">) {
  return {
    _id: tool._id,
    _creationTime: tool._creationTime,
    name: tool.name,
    category: tool.category,
    condition: tool.condition,
    description: tool.description,
    media: tool.media ?? [],
  };
}

const listingFields = {
  name: v.string(),
  category: categoryValidator,
  condition: conditionValidator,
  description: v.string(),
  media: v.optional(mediaValidator),
};

/** Short-lived upload URL for listing photos and videos. Signed-in neighbors only. */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireActiveUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

/** Signed-in detail for one listing, used by the tool detail view. */
export const getDetail = query({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const me = await currentUser(ctx);
    if (!me) return null;
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removed) return null;
    const owner = await ctx.db.get(tool.ownerId);
    return {
      _id: tool._id,
      name: tool.name,
      category: tool.category,
      condition: tool.condition,
      description: tool.description,
      availability: await availabilityFor(ctx, tool._id, todayUtc()),
      ownerName: owner?.name ?? "Neighbor",
      ownerTrusted: owner?.trustedLender ?? false,
      ownerKycStatus: owner?.kycStatus ?? "unverified",
      isMine: tool.ownerId === me._id,
      mediaUrls: await resolveMedia(ctx, tool),
      ...(await socialSummary(ctx, tool._id, me._id)),
    };
  },
});

export const create = mutation({
  args: listingFields,
  handler: async (ctx, args) => {
    const me = await requireActiveUser(ctx);
    const name = cleanText(args.name, "Name", 2, 80);
    const toolId = await ctx.db.insert("tools", {
      ownerId: me._id,
      name,
      category: args.category,
      condition: args.condition,
      description: cleanText(args.description, "Description", 5, 500),
      removed: false,
      media: await validateMedia(ctx, args.media as MediaItem[] | undefined),
    });
    await notifyUser(ctx, me._id, {
      type: "tool_published",
      title: "Your listing is live",
      body: name + " is now on the board. Neighbors can find it and request to borrow it.",
      href: "/board?tool=" + toolId,
    });
    return toolId;
  },
});

export const update = mutation({
  args: { toolId: v.id("tools"), ...listingFields },
  handler: async (ctx, args) => {
    const me = await requireActiveUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.removed) throw new ConvexError("Listing not found.");
    if (tool.ownerId !== me._id && !isAdmin(me)) {
      throw new ConvexError("You can only edit your own listings.");
    }
    const media = await validateMedia(ctx, args.media as MediaItem[] | undefined);
    await ctx.db.patch(tool._id, {
      name: cleanText(args.name, "Name", 2, 80),
      category: args.category,
      condition: args.condition,
      description: cleanText(args.description, "Description", 5, 500),
      // Omitting media leaves the existing photos untouched.
      ...(media !== undefined ? { media } : {}),
    });
    if (media !== undefined) await deleteDetachedMedia(ctx, tool.media, media);
  },
});

/**
 * Soft delete. Owners can delete their own listings; admins can remove any listing.
 * Blocked while the tool is out on an active loan so the loan history stays consistent.
 */
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const me = await requireActiveUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removed) throw new ConvexError("Listing not found.");
    const byAdmin = isAdmin(me) && tool.ownerId !== me._id;
    if (tool.ownerId !== me._id && !isAdmin(me)) {
      throw new ConvexError("You can only delete your own listings.");
    }
    const active = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "active"))
      .first();
    if (active) throw new ConvexError("This tool is on an active loan. Mark it returned first.");

    await ctx.db.patch(toolId, { removed: true, removedByAdmin: byAdmin });

    const pending = await ctx.db
      .query("requests")
      .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "pending"))
      .collect();
    for (const r of pending) await ctx.db.patch(r._id, { status: "cancelled" });
  },
});

/** Admin: every listing, including removed ones, for moderation. */
export const adminListAll = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const tools = await ctx.db.query("tools").collect();
    const rows = [];
    for (const tool of tools) {
      const owner = await ctx.db.get(tool.ownerId);
      rows.push({
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        removed: tool.removed,
        removedByAdmin: tool.removedByAdmin ?? false,
        ownerName: owner?.name ?? "Neighbor",
      });
    }
    return rows.sort((a, b) => Number(a.removed) - Number(b.removed) || a.name.localeCompare(b.name));
  },
});
