import { v, ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalMutation, internalQuery, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireUser, currentUser, type KycStatus } from "./lib/auth";
import { writeAudit } from "./lib/audit";
import { mapDiditStatus } from "./lib/didit";
import { notifyKycResult } from "./notifications";

function demoMode(): boolean {
  return (process.env.DEMO_AUTO_ADMIN ?? "").trim().toLowerCase() !== "false";
}

function appUrl(): string {
  return (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "").trim().replace(/\/$/, "");
}

/** Current user's KYC status and latest Didit session, plus whether the sandbox simulation is available. */
export const getMyKycStatus = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return null;
    const sessions = await ctx.db
      .query("kycSessions")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .collect();
    const latest = sessions.sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
    return {
      status: (user.kycStatus ?? "unverified") as KycStatus,
      updatedAt: user.kycUpdatedAt ?? null,
      documentType: user.kycDocumentType ?? null,
      banned: user.banned ?? false,
      configured: !!process.env.DIDIT_API_KEY && !!process.env.DIDIT_WORKFLOW_ID,
      demoSimulation: demoMode(),
      sessionCount: sessions.length,
      latestSession: latest
        ? {
            sessionId: latest.sessionId,
            status: latest.status,
            verificationUrl: latest.verificationUrl ?? null,
            updatedAt: latest.updatedAt,
          }
        : null,
    };
  },
});

export const viewerForAction = internalQuery({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return { _id: user._id, name: user.name, banned: user.banned ?? false, kycStatus: user.kycStatus ?? "unverified" };
  },
});

export const recordSession = internalMutation({
  args: {
    userId: v.id("users"),
    sessionId: v.string(),
    workflowId: v.string(),
    status: v.string(),
    verificationUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("kycSessions")
      .withIndex("by_sessionId", (q) => q.eq("sessionId", args.sessionId))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, {
        status: args.status,
        verificationUrl: args.verificationUrl ?? existing.verificationUrl,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("kycSessions", {
        userId: args.userId,
        sessionId: args.sessionId,
        workflowId: args.workflowId,
        status: args.status,
        verificationUrl: args.verificationUrl,
        provider: "didit",
        createdAt: now,
        updatedAt: now,
      });
    }
    const user = await ctx.db.get(args.userId);
    if (!user) return;
    const mapped = mapDiditStatus(args.status);
    await notifyKycResult(ctx, args.userId, user.kycStatus, user.kycStatus === "approved" ? "approved" : mapped);
    await ctx.db.patch(args.userId, {
      // Starting a new session never downgrades an already approved neighbor.
      kycStatus: user.kycStatus === "approved" ? "approved" : mapped === "unverified" ? "pending" : mapped,
      kycSessionId: args.sessionId,
      kycVerificationUrl: args.verificationUrl,
      kycUpdatedAt: now,
    });
    await writeAudit(ctx, {
      actor: user,
      action: "kyc.session_started",
      targetType: "kyc",
      targetId: args.userId,
      targetLabel: user.name,
      details: `Didit session ${args.sessionId.slice(0, 8)}… created (${args.status}).`,
    });
  },
});

type StartResult =
  | { ok: true; url: string; sessionId: string; status: string }
  | { ok: false; code: "not_configured" | "provider_error" | "banned" | "already_approved"; message: string; demoSimulation: boolean };

async function createDiditSession(
  apiKey: string,
  workflowId: string,
  vendorData: string,
  callback: string | undefined,
): Promise<{ sessionId: string; url: string; status: string }> {
  const body: Record<string, string> = { workflow_id: workflowId, vendor_data: vendorData };
  if (callback) body.callback = callback;
  // v3 is Didit's current sessions endpoint; v2 is kept as a fallback for older applications.
  const endpoints = ["https://verification.didit.me/v3/session/", "https://verification.didit.me/v2/session/"];
  let lastError = "Didit did not respond.";
  for (const endpoint of endpoints) {
    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": apiKey },
        body: JSON.stringify(body),
      });
    } catch {
      lastError = "Could not reach Didit. Check the connection and try again.";
      continue;
    }
    if (res.status === 404 || res.status === 405) {
      lastError = "Didit session endpoint not found.";
      continue;
    }
    const text = await res.text();
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      // Non-JSON error body.
    }
    if (!res.ok) {
      const detail =
        typeof data.detail === "string"
          ? data.detail
          : typeof data.message === "string"
            ? data.message
            : `Didit returned HTTP ${res.status}.`;
      throw new Error(detail.slice(0, 200));
    }
    const sessionId = typeof data.session_id === "string" ? data.session_id : null;
    const url =
      typeof data.url === "string"
        ? data.url
        : typeof data.verification_url === "string"
          ? data.verification_url
          : null;
    if (!sessionId || !url) throw new Error("Didit returned a session without a verification link.");
    return { sessionId, url, status: typeof data.status === "string" ? data.status : "Not Started" };
  }
  throw new Error(lastError);
}

/** Starts (or resumes) a Didit identity verification for the signed-in neighbor. */
export const startVerification = action({
  args: {},
  handler: async (ctx): Promise<StartResult> => {
    const viewer = await ctx.runQuery(internal.kyc.viewerForAction, {});
    if (viewer.banned) {
      return { ok: false, code: "banned", message: "Your account is suspended.", demoSimulation: false };
    }
    if (viewer.kycStatus === "approved") {
      return { ok: false, code: "already_approved", message: "Your identity is already verified.", demoSimulation: false };
    }
    const apiKey = process.env.DIDIT_API_KEY?.trim();
    const workflowId = process.env.DIDIT_WORKFLOW_ID?.trim();
    if (!apiKey || !workflowId) {
      return {
        ok: false,
        code: "not_configured",
        message: "Identity verification is not available right now. Please try again later.",
        demoSimulation: demoMode(),
      };
    }
    const base = appUrl();
    const callback = base && /^https:\/\//.test(base) ? `${base}/board?kyc=return` : undefined;
    try {
      let session;
      try {
        session = await createDiditSession(apiKey, workflowId, viewer._id, callback);
      } catch (err) {
        // A callback outside Didit's allowed domains fails with 400; retry without it.
        if (callback && err instanceof Error && /callback/i.test(err.message)) {
          session = await createDiditSession(apiKey, workflowId, viewer._id, undefined);
        } else {
          throw err;
        }
      }
      await ctx.runMutation(internal.kyc.recordSession, {
        userId: viewer._id,
        sessionId: session.sessionId,
        workflowId,
        status: session.status,
        verificationUrl: session.url,
      });
      return { ok: true, url: session.url, sessionId: session.sessionId, status: session.status };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Didit could not start the verification.";
      return {
        ok: false,
        code: "provider_error",
        message: `Didit could not start the verification: ${message}`,
        demoSimulation: demoMode(),
      };
    }
  },
});

/** Demo only: lets recruiters experience the approved KYC state without a real ID document. */
export const simulateSandboxApproval = action({
  args: {},
  handler: async (ctx): Promise<{ ok: true }> => {
    if (!demoMode()) throw new ConvexError("The sandbox check is not available.");
    const viewer = await ctx.runQuery(internal.kyc.viewerForAction, {});
    if (viewer.banned) throw new ConvexError("Your account is suspended.");
    await ctx.runMutation(internal.kyc.applySimulation, { userId: viewer._id });
    return { ok: true };
  },
});

export const applySimulation = internalMutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    if (!demoMode()) throw new ConvexError("The sandbox check is not available.");
    const user = await ctx.db.get(userId);
    if (!user) throw new ConvexError("Neighbor not found.");
    const now = Date.now();
    const sessionId = `sandbox-sim-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    await ctx.db.insert("kycSessions", {
      userId,
      sessionId,
      workflowId: process.env.DIDIT_WORKFLOW_ID?.trim() || "sandbox",
      status: "Approved",
      provider: "didit",
      createdAt: now,
      updatedAt: now,
    });
    await notifyKycResult(ctx, userId, user.kycStatus, "approved");
    await ctx.db.patch(userId, {
      kycStatus: "approved",
      kycSessionId: sessionId,
      kycUpdatedAt: now,
      kycDocumentType: user.kycDocumentType ?? "Identity document",
    });
    await writeAudit(ctx, {
      actor: user,
      action: "kyc.sandbox_simulated",
      targetType: "kyc",
      targetId: userId,
      targetLabel: user.name,
      details: "Sandbox check completed: identity marked as approved.",
    });
  },
});

/** Didit webhook: updates the session and the neighbor's KYC status. */
export const applyWebhookStatus = internalMutation({
  args: {
    sessionId: v.string(),
    status: v.string(),
    vendorData: v.optional(v.string()),
    workflowId: v.optional(v.string()),
    documentType: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const session = await ctx.db
      .query("kycSessions")
      .withIndex("by_sessionId", (q) => q.eq("sessionId", args.sessionId))
      .first();
    let userId: Id<"users"> | null = session?.userId ?? null;
    if (!userId && args.vendorData) {
      userId = ctx.db.normalizeId("users", args.vendorData);
    }
    const user = userId ? await ctx.db.get(userId) : null;
    if (!user) return "unknown_session" as const;

    if (session) {
      await ctx.db.patch(session._id, { status: args.status, updatedAt: now });
    } else {
      await ctx.db.insert("kycSessions", {
        userId: user._id,
        sessionId: args.sessionId,
        workflowId: args.workflowId ?? process.env.DIDIT_WORKFLOW_ID?.trim() ?? "unknown",
        status: args.status,
        provider: "didit",
        createdAt: now,
        updatedAt: now,
      });
    }
    const mapped = mapDiditStatus(args.status);
    // Only the latest session drives the user's status.
    if (!user.kycSessionId || user.kycSessionId === args.sessionId || mapped === "approved") {
      await notifyKycResult(ctx, user._id, user.kycStatus, mapped);
      await ctx.db.patch(user._id, {
        kycStatus: mapped,
        kycSessionId: args.sessionId,
        kycUpdatedAt: now,
        ...(args.documentType ? { kycDocumentType: args.documentType.slice(0, 60) } : {}),
      });
    }
    await writeAudit(ctx, {
      actorName: "Didit webhook",
      action: "kyc.status_updated",
      targetType: "kyc",
      targetId: user._id,
      targetLabel: user.name,
      details: `Didit reported "${args.status}" → ${mapped.replace("_", " ")}.`,
    });
    return "updated" as const;
  },
});
