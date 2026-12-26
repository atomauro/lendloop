import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verifyRequest } from "./lib/signing";

const http = httpRouter();

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

async function authorized(req: Request, body: string): Promise<boolean> {
  const secret = process.env.N8N_SHARED_SECRET;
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
    const body = await req.text();
    if (!(await authorized(req, body))) return json({ error: "unauthorized" }, 401);
    let parsed: { loanId?: unknown; reminderDate?: unknown; status?: unknown; idempotencyKey?: unknown };
    try {
      parsed = JSON.parse(body);
    } catch {
      return json({ error: "invalid json" }, 400);
    }
    if (
      typeof parsed.loanId !== "string" ||
      typeof parsed.reminderDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(parsed.reminderDate) ||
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
    const body = await req.text();
    if (!(await authorized(req, body))) return json({ error: "unauthorized" }, 401);
    let parsed: { workflow?: unknown; executionId?: unknown; message?: unknown; loanId?: unknown };
    try {
      parsed = JSON.parse(body);
    } catch {
      return json({ error: "invalid json" }, 400);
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

export default http;
