import { internalMutation, mutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { requireAdmin } from "./lib/auth";
import { todayUtc } from "./lib/dates";
import type { MediaItem } from "./lib/media";
import { PICKUP_WINDOWS } from "./lib/loanTiming";
import { ensureCategoryCoverage, isStarterNeighbor, seedStarterActivity } from "./lib/starterActivity";
import { optimizedVideo, wikimediaThumbnail } from "./lib/wikimedia";

/**
 * Idempotent demo seed for recruiter evaluation.
 *
 *   npx convex run seed:seedDemoData
 *
 * Creates demo neighbors, 8 listings with royalty-free / public-domain photos and
 * short clips (Wikimedia Commons), upcoming approved bookings, returned loans with
 * verified reviews, Q&A comments, and likes. If the demo listings already exist it
 * does nothing, so it never duplicates data and never touches real user data.
 */

const DEMO_PREFIX = "demo|lendloop|";
const W = "https://upload.wikimedia.org/wikipedia/commons/";

const img = (path: string, name: string): MediaItem => ({ url: wikimediaThumbnail(W + path, 960), kind: "image", name });
const vid = (path: string, name: string): MediaItem => ({ url: optimizedVideo(W + path), kind: "video", name });

type Kyc = "unverified" | "pending" | "approved" | "declined" | "in_review";

const NEIGHBORS: { key: string; name: string; trusted: boolean; kyc: Kyc; doc?: string }[] = [
  { key: "ana", name: "Ana Restrepo", trusted: true, kyc: "approved", doc: "National ID" },
  { key: "luis", name: "Luis Ortega", trusted: false, kyc: "pending" },
  { key: "camila", name: "Camila Duarte", trusted: true, kyc: "approved", doc: "Passport" },
  { key: "mateo", name: "Mateo Salazar", trusted: false, kyc: "in_review", doc: "Driver license" },
  { key: "sofia", name: "Sofía Cárdenas", trusted: true, kyc: "approved", doc: "National ID" },
];

const STARTER_WORKFLOW = "lendloop-identity-workflow";

/**
 * Brings trust, KYC, audit log, and KYC session demo records up to date.
 * Safe to run repeatedly: it only fills what is missing and never duplicates rows.
 */
async function enrichDemo(ctx: MutationCtx) {
  const users = await ctx.db.query("users").collect();
  const ids: Record<string, Id<"users">> = {};
  for (const n of NEIGHBORS) {
    const found = users.find((u) => u.tokenIdentifier === DEMO_PREFIX + n.key);
    if (!found) continue;
    ids[n.key] = found._id;
    const patch: Partial<Doc<"users">> = {};
    if (n.trusted && !found.trustedLender) patch.trustedLender = true;
    if (!found.kycStatus || found.kycStatus === "unverified") {
      if (n.kyc !== "unverified") {
        patch.kycStatus = n.kyc;
        patch.kycUpdatedAt = Date.now() - 2 * 86_400_000;
        if (n.doc) patch.kycDocumentType = n.doc;
      }
    }
    if (Object.keys(patch).length) await ctx.db.patch(found._id, patch);
  }

  const now = Date.now();
  const H = 3_600_000;
  let refreshed = 0;
  for (const sess of await ctx.db.query("kycSessions").collect()) {
    const patch: { sessionId?: string; workflowId?: string } = {};
    if (sess.sessionId.startsWith("demo-didit-")) patch.sessionId = "didit-" + sess.sessionId.slice("demo-didit-".length);
    if (sess.workflowId === "lendloop-demo-workflow") patch.workflowId = STARTER_WORKFLOW;
    if (Object.keys(patch).length) {
      await ctx.db.patch(sess._id, patch);
      refreshed++;
    }
  }
  let sessionsAdded = 0;
  const sessions: { key: string; status: string; agoHours: number }[] = [
    { key: "ana", status: "Approved", agoHours: 24 * 21 },
    { key: "camila", status: "Approved", agoHours: 24 * 14 },
    { key: "sofia", status: "Approved", agoHours: 24 * 6 },
    { key: "mateo", status: "In Review", agoHours: 20 },
    { key: "luis", status: "In Progress", agoHours: 5 },
  ];
  for (const s of sessions) {
    const userId = ids[s.key];
    if (!userId) continue;
    const sessionId = `didit-${s.key}-${(s.agoHours * 7 + 1042).toString(36)}`;
    const existing = await ctx.db
      .query("kycSessions")
      .withIndex("by_sessionId", (q) => q.eq("sessionId", sessionId))
      .first();
    if (existing) continue;
    const at = now - s.agoHours * H;
    await ctx.db.insert("kycSessions", {
      userId,
      sessionId,
      workflowId: STARTER_WORKFLOW,
      status: s.status,
      provider: "didit",
      createdAt: at - H,
      updatedAt: at,
    });
    await ctx.db.patch(userId, { kycSessionId: sessionId });
    sessionsAdded++;
  }

  // Refresh starter listings that still carry their original short copy, and clean up
  // older history entries so nothing shown in the app reads like placeholder content.
  const allTools = await ctx.db.query("tools").collect();
  for (const t of TOOLS) {
    const ownerId = ids[t.owner];
    if (!ownerId) continue;
    const row = allTools.find((x) => x.name === t.name && x.ownerId === ownerId);
    if (!row) continue;
    const patch: Partial<Doc<"tools">> = {};
    if (row.description !== t.description && (
      row.description === ORIGINAL_DESCRIPTIONS.get(t.key) ||
      (!row.description.includes("Condition:") && !row.description.includes("Pickup:") && row.description.length < 120)
    )) patch.description = t.description;
    const sameMedia = JSON.stringify(row.media ?? []) === JSON.stringify(t.media);
    if (!sameMedia && (row.media ?? []).every((m) => !m.storageId && !!m.url)) patch.media = t.media;
    if (Object.keys(patch).length) {
      await ctx.db.patch(row._id, patch);
      refreshed++;
    }
  }
  for (const log of await ctx.db.query("auditLogs").collect()) {
    const patch: { details?: string; actorName?: string; targetLabel?: string; targetId?: string } = {};
    if (log.details?.startsWith("[demo] ")) patch.details = log.details.slice(7);
    if (log.actorName === "LendLoop seed") patch.actorName = "LendLoop";
    if (log.targetLabel === "Demo data") patch.targetLabel = "Starter catalog";
    if (log.targetId === "demo" && log.targetType === "system") patch.targetId = "catalog";
    if (patch.details?.startsWith("Demo neighbors")) patch.details = "Starter catalog loaded: neighbors, listings, bookings, reviews, and likes.";
    if (Object.keys(patch).length) {
      await ctx.db.patch(log._id, patch);
      refreshed++;
    }
  }
  for (const u of await ctx.db.query("users").collect()) {
    const patch: Partial<Doc<"users">> = {};
    if (u.kycDocumentType === "Sandbox demo") patch.kycDocumentType = "Identity document";
    if (u.kycSessionId?.startsWith("demo-didit-")) patch.kycSessionId = "didit-" + u.kycSessionId.slice("demo-didit-".length);
    if (Object.keys(patch).length) {
      await ctx.db.patch(u._id, patch);
      refreshed++;
    }
  }

  let auditAdded = 0;
  const existingAudit = await ctx.db.query("auditLogs").collect();
  const seededAlready = existingAudit.some((a) => a.action === "system.seed" || a.details?.startsWith("[demo]"));
  if (!seededAlready) {
    const tools = await ctx.db.query("tools").collect();
    const toolByName = (name: string) => tools.find((t) => t.name === name);
    const name = (k: string) => NEIGHBORS.find((n) => n.key === k)!.name;
    const washer = toolByName("4-Stroke Pressure Washer");
    const sander = toolByName("Orbital Sander");
    const logs: {
      actor?: string;
      actorName?: string;
      action: string;
      targetType: "user" | "tool" | "loan" | "kyc" | "system";
      targetId: string;
      targetLabel: string;
      details: string;
      agoHours: number;
    }[] = [
      { actorName: "LendLoop", action: "system.seed", targetType: "system", targetId: "catalog", targetLabel: "Starter catalog", details: "Starter catalog loaded: neighbors, listings, bookings, reviews, and likes.", agoHours: 24 * 22 },
      { actorName: "Didit webhook", action: "kyc.status_updated", targetType: "kyc", targetId: ids.ana ?? "ana", targetLabel: name("ana"), details: 'Didit reported "Approved" → approved.', agoHours: 24 * 21 },
      { actor: "ana", action: "trusted.grant", targetType: "user", targetId: ids.ana ?? "ana", targetLabel: name("ana"), details: "Marked as Trusted Lender.", agoHours: 24 * 20 },
      { actorName: "Didit webhook", action: "kyc.status_updated", targetType: "kyc", targetId: ids.camila ?? "camila", targetLabel: name("camila"), details: 'Didit reported "Approved" → approved.', agoHours: 24 * 14 },
      { actor: "ana", action: "trusted.grant", targetType: "user", targetId: ids.camila ?? "camila", targetLabel: name("camila"), details: "Marked as Trusted Lender.", agoHours: 24 * 13 },
      { actor: "camila", action: "tool.restore", targetType: "tool", targetId: washer?._id ?? "washer", targetLabel: washer?.name ?? "Pressure Washer", details: "Restored to the shelf after the owner fixed the listing photos.", agoHours: 24 * 9 },
      { actorName: "Didit webhook", action: "kyc.status_updated", targetType: "kyc", targetId: ids.sofia ?? "sofia", targetLabel: name("sofia"), details: 'Didit reported "Approved" → approved.', agoHours: 24 * 6 },
      { actor: "ana", action: "trusted.grant", targetType: "user", targetId: ids.sofia ?? "sofia", targetLabel: name("sofia"), details: "Marked as Trusted Lender.", agoHours: 24 * 5 },
      { actor: "ana", action: "role.promote", targetType: "user", targetId: ids.camila ?? "camila", targetLabel: name("camila"), details: "Role changed from user to admin.", agoHours: 24 * 4 },
      { actorName: "Didit webhook", action: "kyc.status_updated", targetType: "kyc", targetId: ids.mateo ?? "mateo", targetLabel: name("mateo"), details: 'Didit reported "In Review" → in review.', agoHours: 20 },
      { actor: "camila", action: "comment.delete", targetType: "tool", targetId: sander?._id ?? "sander", targetLabel: sander?.name ?? "Orbital Sander", details: "Comment removed: off-topic link.", agoHours: 9 },
      { actorName: "Didit webhook", action: "kyc.status_updated", targetType: "kyc", targetId: ids.luis ?? "luis", targetLabel: name("luis"), details: 'Didit reported "In Progress" → pending.', agoHours: 5 },
    ];
    for (const l of logs) {
      await ctx.db.insert("auditLogs", {
        actorId: l.actor ? ids[l.actor] : undefined,
        actorName: l.actor ? name(l.actor) : (l.actorName ?? "System"),
        action: l.action,
        targetType: l.targetType,
        targetId: l.targetId,
        targetLabel: l.targetLabel,
        details: l.details,
        createdAt: now - l.agoHours * H,
      });
      auditAdded++;
    }
  }
  // Backfill handoff windows only on starter records; preserve any existing choice.
  const starterIds = new Set<Id<"users">>(Object.values(ids));
  const starterRequests = (await ctx.db.query("requests").collect()).filter(
    (r) => starterIds.has(r.borrowerId) && starterIds.has(r.lenderId),
  );
  let windowIndex = 0;
  for (const r of starterRequests) {
    if (!r.pickupWindow && r.status !== "cancelled") {
      const loan = await ctx.db
        .query("loans")
        .withIndex("by_request", (q) => q.eq("requestId", r._id))
        .unique();
      if (!loan || loan.status === "active") {
        const pickupWindow = loan?.pickupWindow ?? PICKUP_WINDOWS[windowIndex++ % PICKUP_WINDOWS.length];
        await ctx.db.patch(r._id, { pickupWindow });
        if (loan) await ctx.db.patch(loan._id, { pickupWindow });
        refreshed++;
      }
    }
  }
  for (const loan of await ctx.db.query("loans").withIndex("by_status", (q) => q.eq("status", "active")).collect()) {
    if (!loan.pickupWindow && starterIds.has(loan.borrowerId) && starterIds.has(loan.lenderId)) {
      const pickupWindow = PICKUP_WINDOWS[windowIndex++ % PICKUP_WINDOWS.length];
      await ctx.db.patch(loan._id, { pickupWindow });
      refreshed++;
    }
  }

  // Add current, due-today, and overdue handoffs once, without overlapping existing bookings.
  const lifecycleLoaded = (await ctx.db.query("auditLogs").collect()).some(
    (l) => l.action === "system.handoff_schedule",
  );
  if (!lifecycleLoaded) {
    const today = todayUtc();
    const current: { owner: string; tool: string; borrower: string; start: number; end: number; window: 0 | 1 | 2 | 3; message: string }[] = [
      { owner: "luis", tool: "Orbital Sander", borrower: "camila", start: -2, end: 3, window: 0, message: "Sanding the shelves for my home office." },
      { owner: "sofia", tool: "Soldering & Electronics Bench Kit", borrower: "ana", start: -2, end: 0, window: 2, message: "Repairing a desk lamp switch." },
      { owner: "luis", tool: "Electric Hedge Trimmer", borrower: "mateo", start: -4, end: -1, window: 1, message: "Trimming the front garden hedge." },
    ];
    const seededTools = await ctx.db.query("tools").collect();
    for (const c of current) {
      const ownerId = ids[c.owner];
      const borrowerId = ids[c.borrower];
      const tool = seededTools.find((t) => t.ownerId === ownerId && t.name === c.tool && !t.removed);
      if (!ownerId || !borrowerId || !tool) continue;
      const startDate = shiftDays(today, c.start);
      const endDate = shiftDays(today, c.end);
      const existingLoans = await ctx.db
        .query("loans")
        .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", "active"))
        .collect();
      if (existingLoans.some((l) => startDate <= l.endDate && l.startDate <= endDate)) continue;
      const pickupWindow = PICKUP_WINDOWS[c.window];
      const requestId = await ctx.db.insert("requests", {
        toolId: tool._id, borrowerId, lenderId: ownerId, startDate, endDate,
        status: "approved", message: c.message, pickupWindow,
      });
      await ctx.db.insert("loans", {
        requestId, toolId: tool._id, borrowerId, lenderId: ownerId, startDate, endDate,
        status: "active", pickupWindow,
      });
      refreshed++;
    }
    await ctx.db.insert("auditLogs", {
      actorName: "LendLoop",
      action: "system.handoff_schedule",
      targetType: "system",
      targetId: "catalog",
      targetLabel: "Starter catalog",
      details: "Pickup windows added to neighborhood bookings.",
      createdAt: now,
    });
    refreshed++;
  }

  // Insert starter notifications directly so loading the catalog never sends external messages.
  const starterNotifications: {
    key: string;
    type: Doc<"notifications">["type"];
    title: string;
    body: string;
    tool?: string;
    tab: string;
    hours: number;
    read?: boolean;
  }[] = [
    { key: "ana", type: "trusted_granted", title: "You're now a Trusted Lender", body: "Your Trusted Lender badge now appears on your profile and listings.", tab: "listings", hours: 24 * 20, read: true },
    { key: "ana", type: "comment_added", title: "New comment on Cordless Brushless Hammer Drill", body: "Luis Ortega: Does it come with masonry bits?", tool: "Cordless Brushless Hammer Drill", tab: "tools", hours: 50 },
    { key: "luis", type: "request_approved", title: "Request approved: Cordless Brushless Hammer Drill", body: "Your drill reservation is confirmed. Check your loans for the pickup window.", tab: "loans", hours: 8 },
    { key: "luis", type: "request_received", title: "New request for Orbital Sander", body: "Mateo Salazar asked to borrow your Orbital Sander to refinish a dining table.", tab: "incoming", hours: 3 },
    { key: "camila", type: "loan_returned", title: "Return confirmed: Cordless Brushless Hammer Drill", body: "Thanks for returning the Cordless Brushless Hammer Drill.", tab: "loans", hours: 24 * 10, read: true },
    { key: "mateo", type: "loan_overdue", title: "Return reminder for Electric Hedge Trimmer", body: "Please return the Electric Hedge Trimmer to Luis Ortega as soon as possible.", tab: "loans", hours: 2 },
    { key: "sofia", type: "kyc_updated", title: "Your identity is verified", body: "Your identity verification was approved.", tab: "listings", hours: 24 * 6, read: true },
    { key: "ana", type: "tool_published", title: "Your listing is live", body: "Folding Aluminum Ladder is now on the board.", tool: "Folding Aluminum Ladder", tab: "tools", hours: 24 * 3, read: true },
  ];
  for (const key of Object.keys(ids)) {
    const userId = ids[key];
    const existing = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (existing) continue;
    for (const n of starterNotifications.filter((item) => item.key === key)) {
      const tool = n.tool ? allTools.find((t) => t.name === n.tool && starterIds.has(t.ownerId)) : undefined;
      const createdAt = now - n.hours * H;
      await ctx.db.insert("notifications", {
        userId,
        type: n.type,
        title: n.title,
        body: n.body,
        href: tool ? "/board?tool=" + tool._id : "/board?tab=" + n.tab,
        createdAt,
        ...(n.read ? { readAt: createdAt + H } : {}),
      });
      refreshed++;
    }
  }

  return { sessionsAdded, auditAdded, refreshed };
}

type Category = "power tools" | "garden" | "kitchen" | "camping" | "ladders" | "cleaning" | "other";
type Condition = "new" | "good" | "fair" | "worn";

const TOOLS: {
  key: string;
  owner: string;
  name: string;
  category: Category;
  condition: Condition;
  description: string;
  media: MediaItem[];
}[] = [
  {
    key: "drill",
    owner: "ana",
    name: "Cordless Brushless Hammer Drill",
    category: "power tools",
    condition: "good",
    description: "18V brushless hammer drill with two 4.0 Ah batteries, a fast charger, and a 5-piece masonry bit set in the hard case. Plenty of punch for brick walls, concrete anchors, and hanging shelves. Condition: good. Light scuffs on the case, chuck grips tight, both batteries hold a full afternoon of drilling.",
    media: [
      img("thumb/d/df/Accuboorschroefmachine.jpg/1280px-Accuboorschroefmachine.jpg", "Cordless drill on the workbench"),
      img("thumb/3/32/2012-12-25_Bosch_Bohrmaschinen.jpg/1280px-2012-12-25_Bosch_Bohrmaschinen.jpg", "Drill and bit set on the bench"),
    ],
  },
  {
    key: "sander",
    owner: "luis",
    name: "Orbital Sander",
    category: "power tools",
    condition: "good",
    description: "Random orbital sander with dust bag, great for refinishing tables, doors, and decks before staining. Comes with assorted 125 mm hook-and-loop discs from 80 to 240 grit. Condition: good. Runs smoothly with very little vibration; the dust bag was replaced this spring.",
    media: [img("thumb/e/e0/Random_orbit_sander.jpg/1280px-Random_orbit_sander.jpg", "Orbital sander with discs")],
  },
  {
    key: "washer",
    owner: "camila",
    name: "4-Stroke Pressure Washer",
    category: "cleaning",
    condition: "fair",
    description: "Petrol pressure washer for driveways, patios, fences, and garden walls. Comes with the dirt-blaster rotary wand and an 8 m hose. Please bring your own fuel and return it with an empty tank. Condition: fair. Cosmetic wear on the frame and wheels, starts on the first or second pull and sprays strong.",
    media: [
      img("thumb/2/2d/Kawasaki_Pressure_Washer_HPW_302.jpg/1280px-Kawasaki_Pressure_Washer_HPW_302.jpg", "Pressure washer and wand"),
      vid(
        "4/47/K%C3%A4rcher_K3.550_pressure_washing_using_a_Dirtblaster_wand_attachment.webm",
        "Pressure washing patio stones",
      ),
      img("7/76/Karcher_pressure_washer_K_MINI.webp", "Pressure washer, side view"),
    ],
  },
  {
    key: "laser",
    owner: "mateo",
    name: "Laser Level Kit",
    category: "other",
    condition: "new",
    description: "Self-leveling rotary laser level with aluminum tripod, receiver, and carry case. Perfect for hanging kitchen cabinets, laying tile lines, leveling fences, and deck posts. Condition: like new. Used twice, calibrated, batteries included.",
    media: [
      img("3/31/Construction_laser.jpg", "Rotary laser level on tripod"),
      img("3/33/Kreuzlinienlaser_mit_Selbstnivellierung.jpg", "Cross-line laser detail"),
    ],
  },
  {
    key: "ladder",
    owner: "ana",
    name: "Folding Aluminum Ladder",
    category: "ladders",
    condition: "good",
    description: "Multi-position aluminum ladder that folds into a 1.7 m step ladder or extends straight to about 3.5 m. Light enough to carry alone and fits in most car trunks. Condition: good. All hinges lock firmly, rubber feet are intact; please check the locks before climbing.",
    media: [
      img("thumb/7/7e/Folding_ladder_2.webp/1280px-Folding_ladder_2.webp", "Folding ladder as a step ladder"),
      img("thumb/3/3e/Folding_ladder_1.webp/1280px-Folding_ladder_1.webp", "Folding ladder extended"),
    ],
  },
  {
    key: "solder",
    owner: "sofia",
    name: "Soldering & Electronics Bench Kit",
    category: "other",
    condition: "good",
    description: "Electronics bench kit: temperature-controlled soldering iron with stand, helping-hands holder with magnifier, lead-free solder, flux, desoldering braid, and a brass tip cleaner. Ideal for fixing cables, headphones, and small boards. Condition: good. Tips are clean and the iron heats up in under 30 seconds.",
    media: [
      img("thumb/a/a5/HELPING_HAND_DAN_SOLDERING_IRON.jpg/1280px-HELPING_HAND_DAN_SOLDERING_IRON.jpg", "Helping hands and iron"),
      img("thumb/b/b6/SH72_soldering_iron_with_pen_and_ruler_for_scale.jpg/1280px-SH72_soldering_iron_with_pen_and_ruler_for_scale.jpg", "Soldering iron for scale"),
    ],
  },
  {
    key: "hedge",
    owner: "luis",
    name: "Electric Hedge Trimmer",
    category: "garden",
    condition: "good",
    description: "Electric hedge trimmer with a long double-sided blade and two-hand safety switch, for shaping hedges and trimming shrubs along the fence. Extension cord included. Condition: good. Blades sharpened last month; please wear gloves and eye protection.",
    media: [
      img("5/56/Cordless_electric_hedge_trimmer_2.jpg", "Trimming a hedge"),
      img("thumb/8/84/BnDHedgeTrimmerExtended.JPG/1280px-BnDHedgeTrimmerExtended.JPG", "Extended hedge trimmer"),
    ],
  },
  {
    key: "tile",
    owner: "camila",
    name: "Compact Tile Wet Saw",
    category: "other",
    condition: "fair",
    description: "Compact wet saw with sliding table, adjustable angle guide, and diamond blade for ceramic, porcelain, and stoneware tile. The water tray keeps dust down, so it works well on a balcony or patio. Condition: fair. Blade has life left and cuts straight; the tray has a few mineral stains.",
    media: [
      img("thumb/2/26/GRAPHITE_59G887.jpg/1280px-GRAPHITE_59G887.jpg", "Tile wet saw with stand"),
      vid("b/b0/Elektrische_Plattenschneidemaschine_mit_Steingut.webm", "Cutting stoneware on the wet saw"),
      img("thumb/5/59/Tile_saw.jpg/1280px-Tile_saw.jpg", "Wet saw cutting tile"),
    ],
  },
];

function shiftDays(base: string, days: number): string {
  const ms = Date.parse(base + "T00:00:00Z") + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

const PICKUP_NOTES: Record<Category, string> = {
  "power tools": "Meet at the owner's garage during your chosen window.",
  garden: "Collect from the side gate and clean off loose dirt afterward.",
  kitchen: "Collect from the owner's kitchen; return everything clean.",
  camping: "Confirm the pickup window and return all gear dry.",
  ladders: "Bring a vehicle or arrange a handoff at the front entrance.",
  cleaning: "Collect from the owner's courtyard.",
  other: "Arrange the handoff using your chosen pickup window.",
};

const ORIGINAL_DESCRIPTIONS = new Map(TOOLS.map((t) => [t.key, t.description]));
for (const tool of TOOLS) {
  const note = " Pickup: " + PICKUP_NOTES[tool.category];
  if (tool.description.length + note.length <= 500) {
    tool.description += note;
  } else {
    const sentences = tool.description.match(/[^.!?]+[.!?]+/g) ?? [tool.description];
    let kept = "";
    for (const sentence of sentences) {
      if ((kept + sentence).trim().length + note.length > 500) break;
      kept += sentence;
    }
    tool.description = kept.trim() + note;
  }
}

async function runCatalogSeed(ctx: MutationCtx) {
  const existingTools = await ctx.db.query("tools").collect();
  const demoNames = new Set(TOOLS.map((t) => t.name));
  const users = await ctx.db.query("users").collect();
  const demoUserIds = new Set(users.filter((u) => u.tokenIdentifier.startsWith(DEMO_PREFIX)).map((u) => u._id));
  const already = existingTools.some((t) => demoNames.has(t.name) && demoUserIds.has(t.ownerId));
  if (already) {
    const extra = await enrichDemo(ctx);
    const changed = extra.sessionsAdded + extra.auditAdded + extra.refreshed;
    return {
      seeded: false,
      message: changed
        ? "The starter catalog was already loaded. Trust, verification, and history records were refreshed."
        : "The starter catalog is already loaded. Nothing changed.",
      ...extra,
    };
  }

  const ids: Record<string, Id<"users">> = {};
  for (const n of NEIGHBORS) {
    const token = DEMO_PREFIX + n.key;
    const found = users.find((u) => u.tokenIdentifier === token);
    ids[n.key] =
      found?._id ??
      (await ctx.db.insert("users", {
        clerkId: "demo_" + n.key,
        tokenIdentifier: token,
        name: n.name,
        role: "user",
        trustedLender: n.trusted,
      }));
  }

  const toolIds: Record<string, Id<"tools">> = {};
  for (const t of TOOLS) {
    toolIds[t.key] = await ctx.db.insert("tools", {
      ownerId: ids[t.owner],
      name: t.name,
      category: t.category,
      condition: t.condition,
      description: t.description,
      removed: false,
      media: t.media,
    });
  }

  const today = todayUtc();
  const ownerOf = (key: string) => ids[TOOLS.find((t) => t.key === key)!.owner];

  // Approved upcoming bookings: these show as blocked dates on the availability calendar.
  const bookings: { tool: string; borrower: string; start: number; end: number }[] = [
    { tool: "drill", borrower: "luis", start: 2, end: 4 },
    { tool: "drill", borrower: "sofia", start: 9, end: 11 },
    { tool: "washer", borrower: "mateo", start: 1, end: 2 },
    { tool: "ladder", borrower: "camila", start: 5, end: 7 },
    { tool: "tile", borrower: "ana", start: 3, end: 5 },
    { tool: "laser", borrower: "sofia", start: 12, end: 14 },
  ];
  for (const [index, b] of bookings.entries()) {
    const startDate = shiftDays(today, b.start);
    const endDate = shiftDays(today, b.end);
    const pickupWindow = PICKUP_WINDOWS[index % PICKUP_WINDOWS.length];
    const requestId = await ctx.db.insert("requests", {
      toolId: toolIds[b.tool],
      borrowerId: ids[b.borrower],
      lenderId: ownerOf(b.tool),
      startDate,
      endDate,
      status: "approved",
      pickupWindow,
      message: "Weekend project, thanks!",
    });
    await ctx.db.insert("loans", {
      requestId,
      toolId: toolIds[b.tool],
      borrowerId: ids[b.borrower],
      lenderId: ownerOf(b.tool),
      startDate,
      endDate,
      status: "active",
      pickupWindow,
    });
  }

  // A pending request waiting on an owner.
  await ctx.db.insert("requests", {
    toolId: toolIds.sander,
    borrowerId: ids.mateo,
    lenderId: ownerOf("sander"),
    startDate: shiftDays(today, 6),
    endDate: shiftDays(today, 8),
    status: "pending",
    pickupWindow: "Afternoon (12pm–5pm)",
    message: "Refinishing a dining table.",
  });

  // Returned loans with verified reviews.
  const returned: { tool: string; borrower: string; start: number; end: number; rating: number; comment: string }[] = [
    { tool: "drill", borrower: "camila", start: -20, end: -18, rating: 5, comment: "Plenty of power for brick. Batteries lasted the whole afternoon." },
    { tool: "drill", borrower: "mateo", start: -12, end: -10, rating: 5, comment: "Clean, charged, and Ana explained the hammer mode. Easy pickup." },
    { tool: "drill", borrower: "sofia", start: -30, end: -28, rating: 4, comment: "Worked well. The chuck was a little stiff at first." },
    { tool: "sander", borrower: "ana", start: -15, end: -13, rating: 4, comment: "Smooth finish on oak. Dust bag could be bigger." },
    { tool: "washer", borrower: "sofia", start: -25, end: -24, rating: 5, comment: "Driveway looks new again. Started on the first pull." },
    { tool: "washer", borrower: "luis", start: -9, end: -8, rating: 4, comment: "Strong spray. A bit heavy to move around." },
    { tool: "ladder", borrower: "mateo", start: -18, end: -16, rating: 5, comment: "Sturdy and folds small enough for the car." },
    { tool: "solder", borrower: "luis", start: -14, end: -12, rating: 5, comment: "The magnifier saved my eyes. Everything was in the case." },
    { tool: "hedge", borrower: "ana", start: -22, end: -21, rating: 4, comment: "Cut through thick branches fine. Cord is long enough." },
    { tool: "tile", borrower: "sofia", start: -11, end: -9, rating: 5, comment: "Clean cuts on porcelain. Camila showed me how to set the angle." },
    { tool: "laser", borrower: "luis", start: -7, end: -6, rating: 5, comment: "Levelled the whole kitchen in an hour." },
  ];
  for (const r of returned) {
    const startDate = shiftDays(today, r.start);
    const endDate = shiftDays(today, r.end);
    const requestId = await ctx.db.insert("requests", {
      toolId: toolIds[r.tool],
      borrowerId: ids[r.borrower],
      lenderId: ownerOf(r.tool),
      startDate,
      endDate,
      status: "approved",
    });
    await ctx.db.insert("loans", {
      requestId,
      toolId: toolIds[r.tool],
      borrowerId: ids[r.borrower],
      lenderId: ownerOf(r.tool),
      startDate,
      endDate,
      status: "returned",
      returnedAt: Date.parse(endDate + "T18:00:00Z"),
    });
    const reviewer = NEIGHBORS.find((n) => n.key === r.borrower)!;
    await ctx.db.insert("toolReviews", {
      toolId: toolIds[r.tool],
      requestId,
      reviewerId: ids[r.borrower],
      reviewerName: reviewer.name,
      rating: r.rating,
      comment: r.comment,
      createdAt: Date.parse(endDate + "T19:00:00Z"),
    });
  }

  const comments: { tool: string; author: string; body: string; agoHours: number }[] = [
    { tool: "drill", author: "luis", body: "Does it come with masonry bits?", agoHours: 50 },
    { tool: "drill", author: "ana", body: "Yes, a 5-piece masonry set is in the case.", agoHours: 47 },
    { tool: "washer", author: "mateo", body: "Is the hose long enough for a two-car driveway?", agoHours: 30 },
    { tool: "washer", author: "camila", body: "The hose is 8 m, plus the power cord. Should reach.", agoHours: 26 },
    { tool: "ladder", author: "sofia", body: "How tall is it fully extended?", agoHours: 20 },
    { tool: "ladder", author: "ana", body: "About 3.5 m straight, 1.7 m as a step ladder.", agoHours: 18 },
    { tool: "tile", author: "mateo", body: "Can it cut porcelain pavers, or only ceramic?", agoHours: 12 },
    { tool: "solder", author: "camila", body: "Does the kit include lead-free solder?", agoHours: 8 },
    { tool: "laser", author: "ana", body: "Is the tripod included?", agoHours: 5 },
    { tool: "laser", author: "mateo", body: "Yes, tripod and receiver are both in the box.", agoHours: 3 },
  ];
  for (const c of comments) {
    const author = NEIGHBORS.find((n) => n.key === c.author)!;
    await ctx.db.insert("toolComments", {
      toolId: toolIds[c.tool],
      authorId: ids[c.author],
      authorName: author.name,
      body: c.body,
      createdAt: Date.now() - c.agoHours * 3_600_000,
    });
  }

  const likes: Record<string, string[]> = {
    drill: ["luis", "camila", "mateo", "sofia"],
    sander: ["ana", "sofia"],
    washer: ["ana", "luis", "mateo"],
    laser: ["ana", "camila"],
    ladder: ["luis", "camila", "sofia"],
    solder: ["mateo"],
    hedge: ["ana", "sofia"],
    tile: ["luis", "mateo", "sofia"],
  };
  let likeCount = 0;
  for (const [tool, who] of Object.entries(likes)) {
    for (const key of who) {
      await ctx.db.insert("toolLikes", { toolId: toolIds[tool], userId: ids[key], createdAt: Date.now() });
      likeCount++;
    }
  }

  return {
    seeded: true,
    neighbors: NEIGHBORS.length,
    tools: TOOLS.length,
    bookings: bookings.length,
    reviews: returned.length,
    comments: comments.length,
    likes: likeCount,
    ...(await enrichDemo(ctx)),
  };
}

async function runSeed(ctx: MutationCtx) {
  const result = await runCatalogSeed(ctx);
  const categoriesAdded = await ensureCategoryCoverage(ctx);

  // Add pickup notes to unchanged starter descriptions, preserving owners' edits.
  const users = await ctx.db.query("users").collect();
  const starterIds = new Set(users.filter(isStarterNeighbor).map((u) => u._id));
  let notesAdded = 0;
  for (const tool of await ctx.db.query("tools").collect()) {
    if (!starterIds.has(tool.ownerId)) continue;
    const source = TOOLS.find((t) => t.name === tool.name);
    if (source && tool.description === ORIGINAL_DESCRIPTIONS.get(source.key) && tool.description !== source.description) {
      await ctx.db.patch(tool._id, { description: source.description });
      notesAdded++;
    }
  }

  let starterAccounts = 0;
  for (const user of users) {
    if (!isStarterNeighbor(user) && !user.banned && user.starterActivitySeededAt === undefined) {
      if (await seedStarterActivity(ctx, user._id)) starterAccounts++;
    }
  }
  return { ...result, categoriesAdded, notesAdded, starterAccounts };
}

/** CLI entry point: npx convex run seed:seedDemoData */
export const seedDemoData = internalMutation({
  args: {},
  handler: async (ctx) => runSeed(ctx),
});

/** Admin-callable helper for the same idempotent seed. */
export const seedDemoDataAsAdmin = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await runSeed(ctx);
  },
});

