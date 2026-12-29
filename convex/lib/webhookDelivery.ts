import { signRequest } from "./signing";
import { safeWebhookUrl } from "./webhookUrl";

/** Shared outbound transport: validates the destination, signs the body, and never follows redirects. */
export async function postWebhook(
  rawUrl: string,
  payload: unknown,
  options: { secret?: string; idempotencyKey: string },
): Promise<{ ok: boolean; rejected: boolean; retryable: boolean; detail: string }> {
  const target = safeWebhookUrl(rawUrl);
  if (!target) return { ok: false, rejected: true, retryable: false, detail: "Webhook URL is not allowed" };

  const body = JSON.stringify(payload);
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "idempotency-key": options.idempotencyKey,
  };
  if (options.secret) {
    const { timestamp, signature } = await signRequest(options.secret, "POST", target.pathname, body);
    headers["x-lendloop-timestamp"] = timestamp;
    headers["x-lendloop-signature"] = signature;
  }
  try {
    const res = await fetch(target.toString(), {
      method: "POST",
      headers,
      body,
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    return {
      ok: res.ok,
      rejected: false,
      retryable: res.status === 408 || res.status === 429 || res.status >= 500,
      detail: "HTTP " + res.status,
    };
  } catch (err) {
    return { ok: false, rejected: false, retryable: true, detail: err instanceof Error ? err.name : "network error" };
  }
}
