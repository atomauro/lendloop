import { ConvexError } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type Ctx = QueryCtx | MutationCtx;

/** Returns the signed-in user's record, or null when signed out or not yet synced. */
export async function currentUser(ctx: Ctx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
}

export async function requireUser(ctx: Ctx): Promise<Doc<"users">> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new ConvexError("You need to sign in.");
  const user = await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  if (!user) throw new ConvexError("Your profile is still being set up. Try again in a moment.");
  return user;
}

export const BANNED_MESSAGE = "Your account is suspended. Contact an admin if you think this is a mistake.";

/** Signed-in user who is not suspended. Every write action a neighbor can take goes through this. */
export async function requireActiveUser(ctx: Ctx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.banned) {
    throw new ConvexError(user.banReason ? `${BANNED_MESSAGE} Reason: ${user.banReason}` : BANNED_MESSAGE);
  }
  return user;
}

export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.banned) throw new ConvexError(BANNED_MESSAGE);
  if (user.role !== "admin") throw new ConvexError("Admins only.");
  return user;
}

export function isAdmin(user: Doc<"users">): boolean {
  return user.role === "admin" && !user.banned;
}

export type KycStatus = "unverified" | "pending" | "approved" | "declined" | "in_review";

/** Public trust flags for a neighbor, safe to attach to listings, comments, and reviews. */
export function trustFlags(user: Doc<"users"> | null | undefined): { trusted: boolean; kycStatus: KycStatus } {
  return {
    trusted: user?.trustedLender ?? false,
    kycStatus: user?.kycStatus ?? "unverified",
  };
}
