import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { todayUtc } from "./dates";
import { PICKUP_WINDOWS } from "./loanTiming";

const DAY = 86_400_000;
const PREFIX = "demo|lendloop|";

type StarterTool = {
  key: string;
  owner: string;
  name: string;
  category: Doc<"tools">["category"];
  condition: Doc<"tools">["condition"];
  description: string;
  media: { url: string; kind: "image" | "video"; name: string }[];
  question: string;
  answer: string;
  review: string;
};

const CATEGORY_TOOLS: StarterTool[] = [
  {
    "key": "mixer",
    "owner": "sofia",
    "name": "Kitchen Stand Mixer",
    "category": "kitchen",
    "condition": "good",
    "description": "Stand mixer with a stainless steel bowl, whisk, dough hook, and flat beater. Great for bread dough, cake batter, and whipped cream. Condition: good. Pickup: collect from my kitchen entrance; dry all attachments before returning.",
    "media": [
      {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d9/White_KitchenAid_mixer_%28KSM150PSWH%29.jpg/960px-White_KitchenAid_mixer_%28KSM150PSWH%29.jpg",
        "kind": "image",
        "name": "White stand mixer with steel bowl"
      },
      {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4a/KitchenAid_Stand_Mixer.jpg/960px-KitchenAid_Stand_Mixer.jpg",
        "kind": "image",
        "name": "Stand mixer mixing batter"
      }
    ],
    "question": "Does the dough hook come with it?",
    "answer": "Yes, the dough hook, whisk, and beater are all included.",
    "review": "Mixed two batches of bread dough without any trouble. Everything was spotless."
  },
  {
    "key": "waffle",
    "owner": "ana",
    "name": "Belgian Waffle Iron",
    "category": "kitchen",
    "condition": "new",
    "description": "Red nonstick waffle iron with adjustable browning and a ready indicator light. Makes thick waffles in a few minutes. Condition: like new. Pickup: weekends are easiest; wipe the plates clean once they have cooled.",
    "media": [
      {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c3/Un_appareil_%C3%A9lectrique_%C3%A0_gaufres_en_France_en_d%C3%A9cembre_2021.jpg/960px-Un_appareil_%C3%A9lectrique_%C3%A0_gaufres_en_France_en_d%C3%A9cembre_2021.jpg",
        "kind": "image",
        "name": "Waffle iron ready for use"
      },
      {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/2022-04-30_06_39_25_Waffle_batter_ready_for_heating_in_a_waffle_iron_at_the_Wingate_by_Wyndham_hotel_in_Chantilly%2C_Fairfax_County%2C_Virginia.jpg/960px-2022-04-30_06_39_25_Waffle_batter_ready_for_heating_in_a_waffle_iron_at_the_Wingate_by_Wyndham_hotel_in_Chantilly%2C_Fairfax_County%2C_Virginia.jpg",
        "kind": "image",
        "name": "Waffle batter on the iron"
      }
    ],
    "question": "Is it easy to clean?",
    "answer": "Yes. A damp cloth on the cooled plates is usually enough.",
    "review": "Made waffles for a family brunch. It heated evenly and was easy to clean."
  },
  {
    "key": "tent",
    "owner": "mateo",
    "name": "Two-Person Dome Tent",
    "category": "camping",
    "condition": "good",
    "description": "Lightweight dome tent with rainfly, groundsheet, poles, and pegs. Sleeps two and packs into a carry bag. Condition: good. Seams are intact. Pickup: from the building garage; please return the tent completely dry.",
    "media": [
      {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/35/Backpacking_Tent.jpg/960px-Backpacking_Tent.jpg",
        "kind": "image",
        "name": "Yellow dome tent"
      },
      {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a4/Dome_tent.JPG/960px-Dome_tent.JPG",
        "kind": "image",
        "name": "Grey dome tent on grass"
      }
    ],
    "question": "Can one person set this up?",
    "answer": "Yes, it takes about ten minutes on your own.",
    "review": "Stayed dry through a rainy night and was very easy to pack away."
  },
  {
    "key": "lantern",
    "owner": "luis",
    "name": "Camping Lantern and Sleeping Bag",
    "category": "camping",
    "condition": "good",
    "description": "Rechargeable LED camping lantern with adjustable brightness, plus a three-season sleeping bag in a compression sack. Condition: good. Pickup: evening handoff available; lantern comes fully charged.",
    "media": [
      {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/f/ff/BLF_LT1_Lantern.jpg/960px-BLF_LT1_Lantern.jpg",
        "kind": "image",
        "name": "Rechargeable LED camping lantern"
      },
      {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0e/Compactsleepingbag.jpg/960px-Compactsleepingbag.jpg",
        "kind": "image",
        "name": "Packed three-season sleeping bag"
      },
      {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/66/Camping_Equipment_%28542927498%29.jpg/960px-Camping_Equipment_%28542927498%29.jpg",
        "kind": "image",
        "name": "Packed camping equipment"
      }
    ],
    "question": "How long does the lantern battery last?",
    "answer": "Most of two evenings on the medium setting.",
    "review": "Warm sleeping bag and a bright lantern. Exactly what we needed for the weekend."
  },
  {
    "key": "wheelbarrow",
    "owner": "camila",
    "name": "Garden Wheelbarrow",
    "category": "garden",
    "condition": "good",
    "description": "Steel wheelbarrow for moving soil, mulch, stones, and garden waste. The tire holds air well and the handles have comfortable grips. Condition: good. Pickup: at the side gate; rinse off excess dirt before bringing it back.",
    "media": [
      {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1f/2008-07-15_Construction_wheelbarrow_at_Duke.jpg/960px-2008-07-15_Construction_wheelbarrow_at_Duke.jpg",
        "kind": "image",
        "name": "Steel wheelbarrow loaded with soil"
      }
    ],
    "question": "Will it fit in a small car?",
    "answer": "It fits in most hatchbacks with the rear seats folded down.",
    "review": "Moved a whole pile of compost around the yard. Very sturdy."
  }
];

function day(offset: number): string {
  return new Date(Date.parse(todayUtc() + "T00:00:00Z") + offset * DAY).toISOString().slice(0, 10);
}

export function isStarterNeighbor(user: Pick<Doc<"users">, "tokenIdentifier" | "clerkId">): boolean {
  return user.tokenIdentifier.startsWith(PREFIX) || user.clerkId.startsWith("demo_");
}

const NEIGHBOR_NAMES: Record<string, string> = {
  ana: "Ana Restrepo",
  luis: "Luis Ortega",
  camila: "Camila Duarte",
  mateo: "Mateo Salazar",
  sofia: "Sofía Cárdenas",
};

async function neighbors(ctx: MutationCtx): Promise<Doc<"users">[]> {
  const result: Doc<"users">[] = [];
  for (const [key, name] of Object.entries(NEIGHBOR_NAMES)) {
    let user = await ctx.db.query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", PREFIX + key)).unique();
    if (!user) {
      const trusted = key === "ana" || key === "camila" || key === "sofia";
      const id = await ctx.db.insert("users", {
        clerkId: "demo_" + key,
        tokenIdentifier: PREFIX + key,
        name,
        role: "user",
        trustedLender: trusted,
        ...(trusted ? { kycStatus: "approved" as const } : {}),
      });
      user = await ctx.db.get(id);
    }
    if (user && !user.banned) result.push(user);
  }
  if (result.length === 0) throw new Error("No available neighbors for starter activity.");
  return result;
}

type Range = { startDate: string; endDate: string };

/** Check active loans and pending or approved requests before allocating starter dates. */
async function isFree(ctx: MutationCtx, toolId: Id<"tools">, range: Range): Promise<boolean> {
  const today = day(0);
  const [loans, requests] = await Promise.all([
    ctx.db.query("loans").withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "active")).collect(),
    ctx.db.query("requests").withIndex("by_tool", (q) => q.eq("toolId", toolId)).collect(),
  ]);
  const occupied: Range[] = [
    ...loans.map((l) => ({ startDate: l.startDate, endDate: l.endDate < today ? today : l.endDate })),
    ...requests.filter((r) => r.status === "pending" || r.status === "approved"),
  ];
  return !occupied.some((r) => range.startDate <= r.endDate && r.startDate <= range.endDate);
}

async function findRange(ctx: MutationCtx, toolId: Id<"tools">, start: number, length = 2): Promise<Range | null> {
  // Requests in this app can span at most 60 days; keep every future booking within the next two months.
  for (let offset = start; offset + length - 1 <= 59; offset++) {
    const range = { startDate: day(offset), endDate: day(offset + length - 1) };
    if (await isFree(ctx, toolId, range)) return range;
  }
  return null;
}

async function addToolHistory(
  ctx: MutationCtx,
  toolId: Id<"tools">,
  ownerId: Id<"users">,
  people: Doc<"users">[],
  content: Pick<StarterTool, "name" | "question" | "answer" | "review">,
): Promise<void> {
  const others = people.filter((p) => p._id !== ownerId);
  const first = others[0];
  const second = others[1] ?? others[0];
  if (!first) return;
  const owner = await ctx.db.get(ownerId);
  if (!owner) return;
  const now = Date.now();

  const range = { startDate: day(-9), endDate: day(-7) };
  const requestId = await ctx.db.insert("requests", {
    toolId, borrowerId: first._id, lenderId: ownerId, ...range,
    status: "approved", message: "Could I borrow this for the weekend?", pickupWindow: PICKUP_WINDOWS[0],
  });
  const loanId = await ctx.db.insert("loans", {
    requestId, toolId, borrowerId: first._id, lenderId: ownerId, ...range,
    status: "returned", returnedAt: Date.parse(range.endDate + "T18:00:00Z"), pickupWindow: PICKUP_WINDOWS[0],
  });
  await ctx.db.insert("toolReviews", {
    toolId, requestId, reviewerId: first._id, reviewerName: first.name,
    rating: 5, comment: content.review, createdAt: Date.parse(range.endDate + "T19:00:00Z"),
  });
  await ctx.db.insert("toolComments", {
    toolId, authorId: second._id, authorName: second.name, body: content.question, createdAt: now - 5 * 3_600_000,
  });
  await ctx.db.insert("toolComments", {
    toolId, authorId: ownerId, authorName: owner.name, body: content.answer, createdAt: now - 4 * 3_600_000,
  });
  for (const person of others.slice(0, 2)) {
    await ctx.db.insert("toolLikes", { toolId, userId: person._id, createdAt: now - 3 * 3_600_000 });
  }
  await ctx.db.insert("auditLogs", {
    actorId: ownerId, actorName: owner.name, action: "tool.create", targetType: "tool",
    targetId: toolId, targetLabel: content.name, details: "Starter listing added.", createdAt: now - 10 * DAY,
  });
  await ctx.db.insert("auditLogs", {
    actorId: ownerId, actorName: owner.name, action: "loan.return", targetType: "loan",
    targetId: loanId, targetLabel: content.name, details: "Returned after a completed loan.",
    createdAt: Date.parse(range.endDate + "T18:00:00Z"),
  });
}

/** Adds missing category listings without duplicating or overwriting existing catalog entries. */
export async function ensureCategoryCoverage(ctx: MutationCtx): Promise<number> {
  const people = await neighbors(ctx);
  let changed = 0;
  let all = await ctx.db.query("tools").collect();

  for (const item of CATEGORY_TOOLS) {
    const preferred = people.find((p) => p.tokenIdentifier === PREFIX + item.owner) ?? people[0];
    const neighborIds = new Set(people.map((p) => p._id));
    const found = all.find((t) => t.name === item.name && neighborIds.has(t.ownerId));
    if (found) continue;
    const id = await ctx.db.insert("tools", {
      ownerId: preferred._id, name: item.name, category: item.category,
      condition: item.condition, description: item.description, removed: false, media: item.media,
    });
    await addToolHistory(ctx, id, preferred._id, people, item);
    changed++;
  }

  all = await ctx.db.query("tools").collect();
  const categories: Doc<"tools">["category"][] = ["power tools", "garden", "kitchen", "camping", "ladders", "cleaning", "other"];
  const neighborIds = new Set(people.map((p) => p._id));
  for (const category of categories) {
    if (all.some((t) => t.category === category && !t.removed)) continue;
    const candidate = all.find((t) => t.category === category && neighborIds.has(t.ownerId) && !t.removedByAdmin);
    if (candidate) {
      await ctx.db.patch(candidate._id, { removed: false });
      changed++;
    } else {
      const fallback = CATEGORY_TOOLS.find((t) => t.category === category);
      // Create a fresh listing only if no restorable starter listing remains.
      const replacement = fallback ?? RESTORE_FALLBACKS[category];
      const owner = people[0];
      const id = await ctx.db.insert("tools", {
        ownerId: owner._id, name: replacement.name, category,
        condition: replacement.condition, description: replacement.description,
        removed: false, media: replacement.media,
      });
      await addToolHistory(ctx, id, owner._id, people, replacement);
      changed++;
    }
  }
  return changed;
}

const RESTORE_FALLBACKS: Record<Doc<"tools">["category"], StarterTool> = {
  "power tools": {
    key: "restore-power", owner: "ana", name: "Cordless Screwdriver Set", category: "power tools", condition: "good",
    description: "Compact cordless screwdriver with assorted bits and a charger. Pickup: arrange a time with the owner.",
    media: [{ url: "https://upload.wikimedia.org/wikipedia/commons/thumb/d/df/Accuboorschroefmachine.jpg/960px-Accuboorschroefmachine.jpg", kind: "image", name: "Cordless power drill" }],
    question: "Does it include a set of bits?", answer: "Yes, a full set of bits is included.", review: "Worked well for assembling a bookcase.",
  },
  garden: CATEGORY_TOOLS[4],
  kitchen: CATEGORY_TOOLS[0],
  camping: CATEGORY_TOOLS[2],
  ladders: {
    key: "restore-ladder", owner: "ana", name: "Aluminum Extension Ladder", category: "ladders", condition: "good",
    description: "Foldable aluminum ladder with locking hinges and nonslip feet. Pickup: from the owner's garage.",
    media: [{ url: "https://upload.wikimedia.org/wikipedia/commons/thumb/7/7e/Folding_ladder_2.webp/960px-Folding_ladder_2.webp", kind: "image", name: "Folding aluminum ladder" }],
    question: "Is it suitable for indoor painting?", answer: "Yes, use it in the folded step-ladder position.", review: "Stable and easy to carry.",
  },
  cleaning: {
    key: "restore-cleaning", owner: "camila", name: "Compact Pressure Washer", category: "cleaning", condition: "good",
    description: "Compact pressure washer for patios and outdoor furniture. Pickup: morning or afternoon.",
    media: [{ url: "https://upload.wikimedia.org/wikipedia/commons/thumb/7/76/Karcher_pressure_washer_K_MINI.webp/500px-Karcher_pressure_washer_K_MINI.webp", kind: "image", name: "Compact pressure washer" }],
    question: "Is the hose included?", answer: "Yes, the hose and spray wand are included.", review: "Cleaned the patio tiles quickly.",
  },
  other: {
    ...CATEGORY_TOOLS[0],
    key: "restore-other",
    owner: "ana",
    name: "Household Sewing Machine",
    category: "other",
    description: "Household sewing machine for mending clothes and small repairs. Pickup: coordinate a handoff with the owner.",
    media: [{ url: "https://upload.wikimedia.org/wikipedia/commons/thumb/b/bc/Vesta_sewing_machine_IMGP0718.jpg/960px-Vesta_sewing_machine_IMGP0718.jpg", kind: "image", name: "Household sewing machine" }],
    question: "Does it come with needles and thread?", answer: "Yes, there is a basic set of needles and spools.", review: "Helped me repair a jacket in an afternoon.",
  },
};

const PERSONAL_TOOLS: Pick<StarterTool, "name" | "category" | "condition" | "description" | "media" | "question" | "answer" | "review">[] = [
  {
    name: "Floor Bicycle Pump",
    category: "other",
    condition: "good",
    description: "Floor pump with a pressure gauge and adapters for Presta and Schrader valves. Use it for bicycles, sports balls, and air mattresses. Condition: good. Pickup: available at the front entrance; keep the adapters in the clip on the hose.",
    media: [
      { url: "https://upload.wikimedia.org/wikipedia/commons/thumb/f/f0/Bike_pump.jpg/960px-Bike_pump.jpg", kind: "image", name: "Floor bicycle pump with gauge" },
      { url: "https://upload.wikimedia.org/wikipedia/commons/thumb/0/00/Bicycle_Pump_foot_operated.jpg/960px-Bicycle_Pump_foot_operated.jpg", kind: "image", name: "Foot pump pressure gauge" },
    ],
    question: "Does this work with road bike valves?",
    answer: "Yes, both Presta and Schrader adapters are included.",
    review: "Quick to use and the pressure gauge was accurate. Thanks!",
  },
  {
    name: "Countertop Kitchen Blender",
    category: "kitchen",
    condition: "good",
    description: "Countertop blender with a glass jug, locking lid, and pulse setting. Good for smoothies, soups, and sauces. Condition: good. Pickup: afternoons work best; rinse the jug and let the parts dry before returning it.",
    media: [
      { url: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/24/2023030201_KOENIC-Mixer_Hochformat_2023.jpg/960px-2023030201_KOENIC-Mixer_Hochformat_2023.jpg", kind: "image", name: "Countertop blender with glass jug" },
    ],
    question: "Can it blend frozen fruit?",
    answer: "Yes, add a little liquid and start with the pulse setting.",
    review: "Blended smooth soup in a minute and was simple to wash.",
  },
];

async function notify(
  ctx: MutationCtx, userId: Id<"users">, type: Doc<"notifications">["type"],
  title: string, body: string, href: string, hoursAgo: number,
) {
  // Store in-app only. Initializing starter activity must not send external messages.
  await ctx.db.insert("notifications", { userId, type, title, body, href, createdAt: Date.now() - hoursAgo * 3_600_000 });
}

/**
 * Gives a real account a one-time set of listings and borrowing activity.
 * All records are ordinary database rows, shared by personal and admin views.
 */
export async function seedStarterActivity(
  ctx: MutationCtx,
  userId: Id<"users">,
  options: { onlyIfEmpty?: boolean } = {},
): Promise<boolean> {
  const user = await ctx.db.get(userId);
  if (!user || isStarterNeighbor(user) || user.banned || user.starterActivitySeededAt !== undefined) return false;

  if (options.onlyIfEmpty) {
    const [tools, sent, received, lent, borrowed] = await Promise.all([
      ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", userId)).first(),
      ctx.db.query("requests").withIndex("by_borrower", (q) => q.eq("borrowerId", userId)).first(),
      ctx.db.query("requests").withIndex("by_lender", (q) => q.eq("lenderId", userId)).first(),
      ctx.db.query("loans").withIndex("by_lender", (q) => q.eq("lenderId", userId)).first(),
      ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", userId)).first(),
    ]);
    if (tools || sent || received || lent || borrowed) return false;
  }

  await ensureCategoryCoverage(ctx);
  const people = await neighbors(ctx);
  const person = (i: number) => people[i % people.length];
  const now = Date.now();

  const personalIds: Id<"tools">[] = [];
  for (const item of PERSONAL_TOOLS) {
    const id = await ctx.db.insert("tools", {
      ownerId: userId, name: item.name, category: item.category,
      condition: item.condition, description: item.description, removed: false,
      media: item.media,
    });
    personalIds.push(id);
    await addToolHistory(ctx, id, userId, people, item);
  }
  const [pumpId, blenderId] = personalIds;

  async function record(
    toolId: Id<"tools">, borrowerId: Id<"users">, lenderId: Id<"users">,
    range: Range, status: Doc<"requests">["status"], window: number, message: string,
    returned = false,
  ): Promise<Id<"requests">> {
    const pickupWindow = PICKUP_WINDOWS[window % PICKUP_WINDOWS.length];
    const requestId = await ctx.db.insert("requests", {
      toolId, borrowerId, lenderId, ...range, status, message, pickupWindow,
    });
    const tool = await ctx.db.get(toolId);
    const borrower = await ctx.db.get(borrowerId);
    await ctx.db.insert("auditLogs", {
      actorId: borrowerId, actorName: borrower?.name ?? "Neighbor",
      action: status === "approved" ? "request.approve" : "request.create",
      targetType: "tool", targetId: toolId, targetLabel: tool?.name ?? "Tool",
      details: range.startDate + " to " + range.endDate + " · " + status, createdAt: now,
    });
    if (status === "approved") {
      const loanId = await ctx.db.insert("loans", {
        requestId, toolId, borrowerId, lenderId, ...range, pickupWindow,
        status: returned ? "returned" : "active",
        ...(returned ? { returnedAt: Date.parse(range.endDate + "T18:00:00Z") } : {}),
      });
      if (returned) {
        const lender = await ctx.db.get(lenderId);
        await ctx.db.insert("auditLogs", {
          actorId: lenderId, actorName: lender?.name ?? "Neighbor", action: "loan.return",
          targetType: "loan", targetId: loanId, targetLabel: tool?.name ?? "Tool",
          details: "Returned after a completed loan.", createdAt: Date.parse(range.endDate + "T18:00:00Z"),
        });
      }
    }
    return requestId;
  }

  // The user is currently lending their pump, so the return reminder can be used.
  await record(pumpId, person(0)._id, userId, { startDate: day(-1), endDate: day(2) },
    "approved", 1, "I'll use it to inflate the tires before a family bike ride.");

  const incoming1 = await findRange(ctx, pumpId, 5);
  const incoming2 = await findRange(ctx, blenderId, 3);
  if (!incoming1 || !incoming2) throw new Error("Could not allocate starter request dates.");
  await record(pumpId, person(1)._id, userId, incoming1, "pending", 0, "I could use the pump for my kids' bikes this week.");
  await record(blenderId, person(2)._id, userId, incoming2, "pending", 2, "Making gazpacho for a birthday lunch.");

  // Borrow from seeded neighbors only, never from the user's own listings.
  const neighborIds = new Set(people.map((n) => n._id));
  const all = (await ctx.db.query("tools").collect()).filter((t) => !t.removed && neighborIds.has(t.ownerId));
  const preferred = ["Two-Person Dome Tent", "Kitchen Stand Mixer", "Garden Wheelbarrow", "Belgian Waffle Iron"];
  all.sort((a, b) => {
    const ai = preferred.indexOf(a.name), bi = preferred.indexOf(b.name);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
  if (all.length === 0) throw new Error("No available listings for starter activity.");

  const used = new Set<Id<"tools">>();
  async function borrow(status: "pending" | "approved", start: number, window: number, message: string) {
    const candidates = [...all.filter((t) => !used.has(t._id)), ...all.filter((t) => used.has(t._id))];
    for (const tool of candidates) {
      const range = await findRange(ctx, tool._id, start);
      if (!range) continue;
      used.add(tool._id);
      await record(tool._id, userId, tool.ownerId, range, status, window, message);
      return { tool, range };
    }
    throw new Error("Could not allocate dates for a starter borrowing request.");
  }

  const approved = await borrow("approved", 4, 1, "Planning a weekend trip and would like to borrow this.");
  const pending = await borrow("pending", 8, 3, "I'd like to borrow this for a family gathering.");

  // Prefer a different listing for the unreviewed completed loan.
  const returnedTool = all.find((t) => t.name === "Garden Wheelbarrow") ?? all[all.length - 1];
  let past: Range | null = null;
  const pastLoans = await ctx.db.query("loans").withIndex("by_tool_status",
    (q) => q.eq("toolId", returnedTool._id).eq("status", "returned")).collect();
  const pastActive = await ctx.db.query("loans").withIndex("by_tool_status",
    (q) => q.eq("toolId", returnedTool._id).eq("status", "active")).collect();
  for (let offset = -5; offset >= -180; offset -= 3) {
    const candidate = { startDate: day(offset - 1), endDate: day(offset) };
    if (![...pastLoans, ...pastActive].some((l) => candidate.startDate <= l.endDate && l.startDate <= candidate.endDate)) {
      past = candidate;
      break;
    }
  }
  if (!past) throw new Error("Could not allocate a completed starter loan.");
  await record(returnedTool._id, userId, returnedTool.ownerId, past, "approved", 0, "Using it to clear leaves from the backyard.", true);

  await notify(ctx, userId, "request_received", "New request for " + PERSONAL_TOOLS[0].name,
    person(1).name + " asked to borrow your " + PERSONAL_TOOLS[0].name + ".", "/board?tab=incoming", 2);
  await notify(ctx, userId, "request_received", "New request for " + PERSONAL_TOOLS[1].name,
    person(2).name + " asked to borrow your " + PERSONAL_TOOLS[1].name + ".", "/board?tab=incoming", 1);
  await notify(ctx, userId, "request_approved", "Request approved: " + approved.tool.name,
    "Your reservation starts on " + approved.range.startDate + ".", "/board?tab=requests", 6);
  await notify(ctx, pendingOwner(all, pending.tool._id), "request_received", "New request for " + pending.tool.name,
    user.name + " asked to borrow " + pending.tool.name + ".", "/board?tab=incoming", 3);
  await notify(ctx, userId, "loan_returned", "Return confirmed: " + returnedTool.name,
    "Your return is confirmed. You can now leave a verified review.", "/board?tab=loans", 24 * 4);
  await notify(ctx, userId, "comment_added", "New comment on " + PERSONAL_TOOLS[0].name,
    person(1).name + ": " + PERSONAL_TOOLS[0].question, "/board?tool=" + pumpId, 5);

  await ctx.db.insert("auditLogs", {
    actorId: userId, actorName: user.name, action: "system.starter_activity",
    targetType: "user", targetId: userId, targetLabel: user.name,
    details: "Starter listings, requests, and loans added to the account.", createdAt: now,
  });
  await ctx.db.patch(userId, { starterActivitySeededAt: now });
  return true;
}

function pendingOwner(tools: Doc<"tools">[], id: Id<"tools">): Id<"users"> {
  return tools.find((t) => t._id === id)!.ownerId;
}
