import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const roleValidator = v.union(v.literal("admin"), v.literal("user"));

export const kycStatusValidator = v.union(
  v.literal("unverified"),
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("in_review"),
);

export const auditTargetValidator = v.union(
  v.literal("user"),
  v.literal("tool"),
  v.literal("loan"),
  v.literal("kyc"),
  v.literal("system"),
);

export const categoryValidator = v.union(
  v.literal("power tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("ladders"),
  v.literal("cleaning"),
  v.literal("other"),
);

export const conditionValidator = v.union(
  v.literal("new"),
  v.literal("good"),
  v.literal("fair"),
  v.literal("worn"),
);

export const requestStatusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
);

export const loanStatusValidator = v.union(
  v.literal("active"),
  v.literal("returned"),
);

export const pickupWindowValidator = v.union(
  v.literal("Morning (8am–12pm)"),
  v.literal("Afternoon (12pm–5pm)"),
  v.literal("Evening (5pm–8pm)"),
  v.literal("Flexible"),
);

export const notificationTypeValidator = v.union(
  v.literal("tool_published"),
  v.literal("comment_added"),
  v.literal("request_received"),
  v.literal("request_approved"),
  v.literal("request_declined"),
  v.literal("loan_due_soon"),
  v.literal("loan_overdue"),
  v.literal("loan_returned"),
  v.literal("loan_reminder"),
  v.literal("kyc_updated"),
  v.literal("trusted_granted"),
);

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    tokenIdentifier: v.string(),
    name: v.string(),
    email: v.optional(v.string()),
    role: roleValidator,
    trustedLender: v.optional(v.boolean()),
    banned: v.optional(v.boolean()),
    banReason: v.optional(v.string()),
    bannedAt: v.optional(v.number()),
    kycStatus: v.optional(kycStatusValidator),
    kycSessionId: v.optional(v.string()),
    kycVerificationUrl: v.optional(v.string()),
    kycUpdatedAt: v.optional(v.number()),
    kycDocumentType: v.optional(v.string()),
    starterActivitySeededAt: v.optional(v.number()),
  })
    .index("by_clerk", ["clerkId"])
    .index("by_token", ["tokenIdentifier"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
    removed: v.boolean(),
    removedByAdmin: v.optional(v.boolean()),
    media: v.optional(v.array(v.object({ storageId: v.optional(v.id("_storage")), url: v.optional(v.string()), kind: v.union(v.literal("image"), v.literal("video")), name: v.optional(v.string()) }))),
  })
    .index("by_owner", ["ownerId"])
    .index("by_removed", ["removed"]),

  requests: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    lenderId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    status: requestStatusValidator,
    message: v.optional(v.string()),
    pickupWindow: v.optional(pickupWindowValidator),
  })
    .index("by_borrower", ["borrowerId"])
    .index("by_lender", ["lenderId"])
    .index("by_tool", ["toolId"])
    .index("by_tool_status", ["toolId", "status"]),

  loans: defineTable({
    requestId: v.id("requests"),
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    lenderId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatusValidator,
    returnedAt: v.optional(v.number()),
    pickupWindow: v.optional(pickupWindowValidator),
    dueSoonNotifiedAt: v.optional(v.number()),
    overdueNotifiedAt: v.optional(v.number()),
    lastReminderAt: v.optional(v.number()),
  })
    .index("by_status", ["status"])
    .index("by_borrower", ["borrowerId"])
    .index("by_lender", ["lenderId"])
    .index("by_tool_status", ["toolId", "status"])
    .index("by_request", ["requestId"]),

  automationEvents: defineTable({
    idempotencyKey: v.string(),
    kind: v.string(),
    status: v.union(
      v.literal("queued"),
      v.literal("sent"),
      v.literal("failed"),
      v.literal("skipped"),
    ),
    loanId: v.optional(v.id("loans")),
    requestId: v.optional(v.id("requests")),
    summary: v.string(),
    attempts: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"])
    .index("by_request", ["requestId"]),
  toolLikes: defineTable({
    toolId: v.id("tools"),
    userId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_tool", ["toolId"])
    .index("by_tool_user", ["toolId", "userId"]),

  toolComments: defineTable({
    toolId: v.id("tools"),
    authorId: v.id("users"),
    authorName: v.string(),
    body: v.string(),
    createdAt: v.number(),
  }).index("by_tool", ["toolId"]),

  toolReviews: defineTable({
    toolId: v.id("tools"),
    requestId: v.id("requests"),
    reviewerId: v.id("users"),
    reviewerName: v.string(),
    rating: v.number(),
    comment: v.string(),
    createdAt: v.number(),
  })
    .index("by_tool", ["toolId"])
    .index("by_request", ["requestId"]),

  auditLogs: defineTable({
    actorId: v.optional(v.id("users")),
    actorName: v.string(),
    action: v.string(),
    targetType: auditTargetValidator,
    targetId: v.string(),
    targetLabel: v.string(),
    details: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_createdAt", ["createdAt"]),

  kycSessions: defineTable({
    userId: v.id("users"),
    sessionId: v.string(),
    workflowId: v.string(),
    status: v.string(),
    verificationUrl: v.optional(v.string()),
    provider: v.literal("didit"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_sessionId", ["sessionId"]),

  notifications: defineTable({
    userId: v.id("users"),
    type: v.union(
      v.literal("tool_published"),
      v.literal("comment_added"),
      v.literal("request_received"),
      v.literal("request_approved"),
      v.literal("request_declined"),
      v.literal("loan_due_soon"),
      v.literal("loan_overdue"),
      v.literal("loan_returned"),
      v.literal("loan_reminder"),
      v.literal("kyc_updated"),
      v.literal("trusted_granted"),
    ),
    title: v.string(),
    body: v.string(),
    href: v.string(),
    readAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_user", ["userId", "createdAt"])
    .index("by_user_read", ["userId", "readAt"]),
});
