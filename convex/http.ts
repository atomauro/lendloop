import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verifyRequest } from "./lib/signing";
import { verifyDiditSignature } from "./lib/didit";

const http = httpRouter();

const MAX_BODY_BYTES = 16_384;

async function readBody(req: Request): Promise<string | null> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return null;
  const body = await req.text();
  if (body.length > MAX_BODY_BYTES) return null;
  return body;
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(value + "T00:00:00Z");
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

async function authorized(req: Request, body: string): Promise<boolean> {
  const secret = process.env.N8N_SHARED_SECRET?.trim();
  if (!secret) return false;
  const url = new URL(req.url);
  return await verifyRequest(
    secret,
    req.method,
    url.pathname,
    body,
    req.headers.get(TIMESTAMP_HEADER),
    req.headers.get(SIGNATURE_HEADER),
  );
}

/** n8n daily job: list active loans whose end date has passed. */
http.route({
  path: "/automation/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    if (!(await authorized(req, ""))) return json({ error: "unauthorized" }, 401);
    const loans = await ctx.runQuery(internal.automationHttp.overdueLoans, {});
    return json({ loans });
  }),
});

/** n8n writes back the result of a reminder. Idempotent on idempotencyKey. */
http.route({
  path: "/automation/reminders",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const body = await readBody(req);
    if (body === null) return json({ error: "payload too large" }, 413);
    if (!(await authorized(req, body))) return json({ error: "unauthorized" }, 401);
    let parsed: { loanId?: unknown; reminderDate?: unknown; status?: unknown; idempotencyKey?: unknown };
    try {
      parsed = JSON.parse(body);
    } catch {
      return json({ error: "invalid json" }, 400);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ error: "invalid payload" }, 400);
    }
    if (
      typeof parsed.loanId !== "string" ||
      parsed.loanId.length > 64 ||
      typeof parsed.reminderDate !== "string" ||
      !isIsoDate(parsed.reminderDate) ||
      (parsed.status !== "sent" && parsed.status !== "failed")
    ) {
      return json({ error: "invalid payload" }, 400);
    }
    const expectedKey = `overdue:${parsed.loanId}:${parsed.reminderDate}`;
    if (parsed.idempotencyKey !== undefined && parsed.idempotencyKey !== expectedKey) {
      return json({ error: "idempotency key mismatch" }, 400);
    }
    const result = await ctx.runMutation(internal.automationHttp.recordReminder, {
      loanId: parsed.loanId,
      reminderDate: parsed.reminderDate,
      status: parsed.status,
      idempotencyKey: expectedKey,
    });
    if (result === "not_found") return json({ error: "loan not found" }, 404);
    return json({ result });
  }),
});

/** n8n error workflow reports a failed run so it is visible in the app. */
http.route({
  path: "/automation/failures",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const body = await readBody(req);
    if (body === null) return json({ error: "payload too large" }, 413);
    if (!(await authorized(req, body))) return json({ error: "unauthorized" }, 401);
    let parsed: { workflow?: unknown; executionId?: unknown; message?: unknown; loanId?: unknown };
    try {
      parsed = JSON.parse(body);
    } catch {
      return json({ error: "invalid json" }, 400);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ error: "invalid payload" }, 400);
    }
    const workflow = typeof parsed.workflow === "string" ? parsed.workflow.slice(0, 80) : "unknown workflow";
    const executionId = typeof parsed.executionId === "string" ? parsed.executionId.slice(0, 40) : String(Date.now());
    const message = typeof parsed.message === "string" ? parsed.message.slice(0, 200) : "Workflow failed";
    await ctx.runMutation(internal.automationHttp.recordFailure, {
      workflow,
      executionId,
      message,
      loanId: typeof parsed.loanId === "string" ? parsed.loanId : undefined,
    });
    return json({ ok: true });
  }),
});

const DIDIT_MAX_BODY_BYTES = 262_144;

function documentTypeFrom(decision: unknown): string | undefined {
  if (!decision || typeof decision !== "object") return undefined;
  const ids = (decision as { id_verifications?: unknown }).id_verifications;
  if (!Array.isArray(ids) || ids.length === 0) return undefined;
  const first = ids[0] as Record<string, unknown>;
  const doc = first.document_type ?? first.documentType;
  return typeof doc === "string" ? doc : undefined;
}

/**
 * Didit KYC webhook. Requires a valid HMAC-SHA256 signature
 * (X-Signature-V2 over canonical JSON, or X-Signature over the raw body) and a fresh X-Timestamp.
 */
http.route({
  path: "/didit/webhook",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const secret = process.env.DIDIT_WEBHOOK_SECRET?.trim();
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > DIDIT_MAX_BODY_BYTES) return json({ error: "payload too large" }, 413);
    const body = await req.text();
    if (body.length > DIDIT_MAX_BODY_BYTES) return json({ error: "payload too large" }, 413);
    if (!secret) return json({ error: "unauthorized" }, 401);
    const verified = await verifyDiditSignature({
      secret,
      rawBody: body,
      signatureV2: req.headers.get("x-signature-v2"),
      signatureRaw: req.headers.get("x-signature"),
      timestamp: req.headers.get("x-timestamp"),
    });
    if (!verified) return json({ error: "unauthorized" }, 401);

    let parsed: Record<string, unknown>;
    try {
      const value = JSON.parse(body);
      if (!value || typeof value !== "object" || Array.isArray(value)) return json({ error: "invalid payload" }, 400);
      parsed = value as Record<string, unknown>;
    } catch {
      return json({ error: "invalid json" }, 400);
    }
    const type = typeof parsed.webhook_type === "string" ? parsed.webhook_type : "status.updated";
    if (type !== "status.updated" && type !== "data.updated") return json({ ok: true, ignored: type });
    if (typeof parsed.session_id !== "string" || typeof parsed.status !== "string") {
      return json({ error: "invalid payload" }, 400);
    }
    const result = await ctx.runMutation(internal.kyc.applyWebhookStatus, {
      sessionId: parsed.session_id.slice(0, 120),
      status: parsed.status.slice(0, 40),
      vendorData: typeof parsed.vendor_data === "string" ? parsed.vendor_data.slice(0, 120) : undefined,
      workflowId: typeof parsed.workflow_id === "string" ? parsed.workflow_id.slice(0, 120) : undefined,
      documentType: documentTypeFrom(parsed.decision),
    });
    return json({ ok: true, result });
  }),
});

export default http;
