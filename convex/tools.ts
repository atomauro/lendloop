import { v, ConvexError } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { categoryValidator, conditionValidator } from "./schema";
import { currentUser, isAdmin, requireAdmin, requireUser } from "./lib/auth";
import { todayUtc } from "./lib/dates";
import { cleanText } from "./lib/validate";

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
 * Public, read-only board. Returns only name and category of tools that can be borrowed.
 * No owner, condition, description, or ids are exposed.
 */
export const listPublicAvailable = query({
  args: {},
  handler: async (ctx) => {
    const today = todayUtc();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_removed", (q) => q.eq("removed", false))
      .collect();
    const out: { name: string; category: string }[] = [];
    for (const tool of tools) {
      if ((await availabilityFor(ctx, tool._id, today)) === "available") {
        out.push({ name: tool.name, category: tool.category });
      }
    }
    return out.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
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
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        availability: await availabilityFor(ctx, tool._id, today),
        ownerName: owner?.name ?? "Neighbor",
        ownerTrusted: owner?.trustedLender ?? false,
        isMine: tool.ownerId === me._id,
      });
    }
    return rows.sort((a, b) => a.name.localeCompare(b.name));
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
      rows.push({ ...pick(tool), availability: await availabilityFor(ctx, tool._id, today) });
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
  };
}

const listingFields = {
  name: v.string(),
  category: categoryValidator,
  condition: conditionValidator,
  description: v.string(),
};

export const create = mutation({
  args: listingFields,
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    return await ctx.db.insert("tools", {
      ownerId: me._id,
      name: cleanText(args.name, "Name", 2, 80),
      category: args.category,
      condition: args.condition,
      description: cleanText(args.description, "Description", 5, 500),
      removed: false,
    });
  },
});

export const update = mutation({
  args: { toolId: v.id("tools"), ...listingFields },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.removed) throw new ConvexError("Listing not found.");
    if (tool.ownerId !== me._id) throw new ConvexError("You can only edit your own listings.");
    await ctx.db.patch(tool._id, {
      name: cleanText(args.name, "Name", 2, 80),
      category: args.category,
      condition: args.condition,
      description: cleanText(args.description, "Description", 5, 500),
    });
  },
});

/**
 * Soft delete. Owners can delete their own listings; admins can remove any listing.
 * Blocked while the tool is out on an active loan so the loan history stays consistent.
 */
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const me = await requireUser(ctx);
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
