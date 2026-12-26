import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { currentUser, requireAdmin, requireUser } from "./lib/auth";

function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Creates or refreshes the Convex user record for the signed-in Clerk user.
 * Role is decided on the server from ADMIN_EMAILS, never from client input.
 */
export const store = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not signed in");
    const email = identity.email?.toLowerCase();
    const name = identity.name ?? identity.nickname ?? (email ? email.split("@")[0] : "Neighbor");
    const shouldBeAdmin = !!email && adminEmails().has(email);

    const existing = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();

    if (existing) {
      const patch: { name?: string; email?: string; role?: "admin" } = {};
      if (existing.name !== name) patch.name = name;
      if (email && existing.email !== email) patch.email = email;
      // Promote when listed in ADMIN_EMAILS. Never demote automatically.
      if (shouldBeAdmin && existing.role !== "admin") patch.role = "admin";
      if (Object.keys(patch).length) await ctx.db.patch(existing._id, patch);
      return existing._id;
    }

    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      tokenIdentifier: identity.tokenIdentifier,
      name,
      email,
      role: shouldBeAdmin ? "admin" : "user",
      trustedLender: false,
    });
  },
});

/** Minimal profile for the UI: role drives which controls are shown, but enforcement stays on the server. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return null;
    return {
      _id: user._id,
      name: user.name,
      role: user.role,
      trustedLender: user.trustedLender,
    };
  },
});

/** Admin: list neighbors so an admin can mark trusted lenders. Emails are not returned. */
export const listNeighbors = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").collect();
    const tools = await ctx.db.query("tools").collect();
    return users
      .map((u) => ({
        _id: u._id,
        name: u.name,
        role: u.role,
        trustedLender: u.trustedLender,
        listingCount: tools.filter((t) => t.ownerId === u._id && !t.removed).length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(userId);
    if (!target) throw new Error("Neighbor not found");
    await ctx.db.patch(userId, { trustedLender: trusted });
  },
});

/** Admin: promote or demote. An admin cannot demote themselves, which avoids locking everyone out. */
export const setRole = mutation({
  args: { userId: v.id("users"), role: v.union(v.literal("admin"), v.literal("user")) },
  handler: async (ctx, { userId, role }) => {
    const admin = await requireAdmin(ctx);
    if (admin._id === userId && role !== "admin") throw new Error("You cannot remove your own admin role.");
    const target = await ctx.db.get(userId);
    if (!target) throw new Error("Neighbor not found");
    await ctx.db.patch(userId, { role });
  },
});

export const requireSignedIn = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return user._id;
  },
});
