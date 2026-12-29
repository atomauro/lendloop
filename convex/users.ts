import { seedStarterActivity } from "./lib/starterActivity";
import { v, ConvexError } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { resolveMedia } from "./lib/media";
import { currentUser, requireAdmin, requireUser } from "./lib/auth";
import { notifyUser } from "./notifications";

/**
 * Demo mode (default): every signed-in neighbor gets the admin role so recruiters can
 * explore the Admin view. Set DEMO_AUTO_ADMIN=false in the Convex deployment env for a
 * strict production lockout where only ADMIN_EMAILS (or an existing admin) grants admin.
 * Server-side RBAC (requireAdmin) is unchanged either way.
 */
export function demoAutoAdmin(): boolean {
  return (process.env.DEMO_AUTO_ADMIN ?? "").trim().toLowerCase() !== "false";
}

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
 * Role is decided on the server from ADMIN_EMAILS (or demo mode), never from client input.
 */
export const store = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("You need to sign in.");
    const email = identity.email?.trim().toLowerCase();
    const rawName = identity.name ?? identity.nickname ?? (email ? email.split("@")[0] : "Neighbor");
    const name = rawName.replace(/\s+/g, " ").trim().slice(0, 80) || "Neighbor";
    // README: admin only when the verified Clerk email is listed in ADMIN_EMAILS.
    const listedAdmin = !!email && identity.emailVerified === true && adminEmails().has(email);
    const shouldBeAdmin = listedAdmin || demoAutoAdmin();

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
      await seedStarterActivity(ctx, existing._id, { onlyIfEmpty: true });
      return existing._id;
    }

    const newUserId = await ctx.db.insert("users", {
      clerkId: identity.subject,
      tokenIdentifier: identity.tokenIdentifier,
      name,
      email,
      role: shouldBeAdmin ? "admin" : "user",
      trustedLender: false,
    });
    await seedStarterActivity(ctx, newUserId, { onlyIfEmpty: true });
    return newUserId;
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
      trustedLender: user.trustedLender ?? false,
      banned: user.banned ?? false,
      banReason: user.banned ? user.banReason : undefined,
      kycStatus: user.kycStatus ?? "unverified",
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
        trustedLender: u.trustedLender ?? false,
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
    if (!target) throw new ConvexError("Neighbor not found.");
    await ctx.db.patch(userId, { trustedLender: trusted });
    if (trusted && !target.trustedLender) {
      await notifyUser(ctx, userId, {
        type: "trusted_granted",
        title: "You're now a Trusted Lender",
        body: "Your Trusted Lender badge now appears on your profile and listings. Thank you for sharing your tools with care.",
        href: "/board?tab=listings",
      });
    }
  },
});

/** Admin: promote or demote. An admin cannot demote themselves, which avoids locking everyone out. */
export const setRole = mutation({
  args: { userId: v.id("users"), role: v.union(v.literal("admin"), v.literal("user")) },
  handler: async (ctx, { userId, role }) => {
    const admin = await requireAdmin(ctx);
    if (admin._id === userId && role !== "admin") throw new ConvexError("You cannot remove your own admin role.");
    const target = await ctx.db.get(userId);
    if (!target) throw new ConvexError("Neighbor not found.");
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


/** Read-only profile preview tied to a listing, comment, review, or the viewer's own transaction. */
export const getPublicProfileSummary = query({
  args: {
    source: v.union(
      v.object({ kind: v.literal("tool"), id: v.id("tools") }),
      v.object({ kind: v.literal("comment"), id: v.id("toolComments") }),
      v.object({ kind: v.literal("review"), id: v.id("toolReviews") }),
      v.object({
        kind: v.literal("request"),
        id: v.id("requests"),
        person: v.union(v.literal("lender"), v.literal("borrower")),
      }),
    ),
  },
  handler: async (ctx, { source }) => {
    const viewer = await currentUser(ctx);
    const admin = !!viewer && viewer.role === "admin" && !viewer.banned;
    let userId: Doc<"users">["_id"] | null = null;

    if (source.kind === "request") {
      const request = await ctx.db.get(source.id);
      if (!request || !viewer) return null;
      if (!admin && request.borrowerId !== viewer._id && request.lenderId !== viewer._id) return null;
      userId = source.person === "lender" ? request.lenderId : request.borrowerId;
    } else if (source.kind === "tool") {
      const tool = await ctx.db.get(source.id);
      if (!tool || tool.removed) return null;
      userId = tool.ownerId;
    } else if (source.kind === "comment") {
      const comment = await ctx.db.get(source.id);
      if (!comment) return null;
      const tool = await ctx.db.get(comment.toolId);
      if (!tool || tool.removed) return null;
      userId = comment.authorId;
    } else {
      const review = await ctx.db.get(source.id);
      if (!review) return null;
      const tool = await ctx.db.get(review.toolId);
      if (!tool || tool.removed) return null;
      userId = review.reviewerId;
    }

    const user = await ctx.db.get(userId);
    if (!user || (user.banned && !admin)) return null;

    const [tools, lent, borrowed] = await Promise.all([
      ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", user._id)).collect(),
      ctx.db.query("loans").withIndex("by_lender", (q) => q.eq("lenderId", user._id)).collect(),
      ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", user._id)).collect(),
    ]);
    const active = tools.filter((t) => !t.removed).sort((a, b) => b._creationTime - a._creationTime);
    const completed = new Set(
      [...lent, ...borrowed].filter((loan) => loan.status === "returned").map((loan) => loan._id),
    ).size;
    const reviews = (await Promise.all(
      tools.map((tool) =>
        ctx.db.query("toolReviews").withIndex("by_tool", (q) => q.eq("toolId", tool._id)).collect(),
      ),
    )).flat();
    const rating = reviews.length
      ? Math.round((reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length) * 10) / 10
      : null;

    const safeName = user.name.includes("@") ? "Neighbor" : user.name.trim() || "Neighbor";
    const parts = safeName.split(/\s+/);
    const shortName = parts.length > 1 ? parts[0] + " " + parts[parts.length - 1].slice(0, 1).toUpperCase() + "." : parts[0];
    const latest = active[0];
    const media = latest ? await resolveMedia(ctx, latest) : [];
    const cover = media.find((m) => m.kind === "image") ?? null;

    return {
      name: viewer ? safeName : shortName,
      avatarUrl: null as string | null,
      location: null as string | null,
      memberSince: user._creationTime,
      trustedLender: user.trustedLender ?? false,
      kycVerified: user.kycStatus === "approved",
      listings: active.length,
      completedLoans: completed,
      rating,
      reviewCount: reviews.length,
      recentTool: latest ? {
        name: latest.name,
        category: latest.category,
        imageUrl: cover?.url ?? null,
      } : null,
      adminUserId: admin ? user._id : null,
    };
  },
});
