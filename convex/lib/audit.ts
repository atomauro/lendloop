import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export type AuditTarget = "user" | "tool" | "loan" | "kyc" | "system";

/** Appends one moderation / KYC event to the audit log. */
export async function writeAudit(
  ctx: MutationCtx,
  entry: {
    actor?: Pick<Doc<"users">, "_id" | "name"> | null;
    actorName?: string;
    action: string;
    targetType: AuditTarget;
    targetId: string;
    targetLabel: string;
    details?: string;
    createdAt?: number;
  },
): Promise<Id<"auditLogs">> {
  return await ctx.db.insert("auditLogs", {
    actorId: entry.actor?._id,
    actorName: entry.actor?.name ?? entry.actorName ?? "System",
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    targetLabel: entry.targetLabel,
    details: entry.details,
    createdAt: entry.createdAt ?? Date.now(),
  });
}
