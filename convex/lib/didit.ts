/**
 * Didit webhook signature verification (Web Crypto, runs in Convex HTTP actions).
 *
 * - X-Signature-V2: HMAC-SHA256 over Didit's canonical JSON (keys sorted recursively,
 *   compact separators, Unicode preserved, whole-valued floats shortened to ints).
 * - X-Signature: HMAC-SHA256 over the exact raw request body.
 * Both are checked against X-Timestamp (Unix seconds) with a 300 second freshness window.
 */
export const DIDIT_MAX_SKEW_SECONDS = 300;

const encoder = new TextEncoder();

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function shortenFloats(data: unknown): unknown {
  if (Array.isArray(data)) return data.map(shortenFloats);
  if (data !== null && typeof data === "object") {
    return Object.fromEntries(Object.entries(data as Record<string, unknown>).map(([k, val]) => [k, shortenFloats(val)]));
  }
  return data;
}

function sortKeys(obj: unknown): unknown {
  if (Array.isArray(obj)) return obj.map(sortKeys);
  if (obj !== null && typeof obj === "object") {
    return Object.keys(obj as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((acc, key) => {
        acc[key] = sortKeys((obj as Record<string, unknown>)[key]);
        return acc;
      }, {});
  }
  return obj;
}

export function canonicalJson(parsed: unknown): string {
  return JSON.stringify(sortKeys(shortenFloats(parsed)));
}

export function freshTimestamp(timestamp: string | null, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  if (!timestamp) return false;
  const ts = Number(timestamp);
  return Number.isFinite(ts) && Math.abs(nowSeconds - ts) <= DIDIT_MAX_SKEW_SECONDS;
}

function normalize(sig: string): string {
  const s = sig.trim();
  return (s.startsWith("sha256=") ? s.slice(7) : s).toLowerCase();
}

export async function verifyDiditSignature(input: {
  secret: string;
  rawBody: string;
  signatureV2: string | null;
  signatureRaw: string | null;
  timestamp: string | null;
  nowSeconds?: number;
}): Promise<boolean> {
  const { secret, rawBody, signatureV2, signatureRaw, timestamp } = input;
  if (!secret) return false;
  if (!signatureV2 && !signatureRaw) return false;
  if (!freshTimestamp(timestamp, input.nowSeconds)) return false;

  if (signatureV2) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return false;
    }
    const expected = await hmacSha256Hex(secret, canonicalJson(parsed));
    if (timingSafeEqual(expected, normalize(signatureV2))) return true;
  }
  if (signatureRaw) {
    const expected = await hmacSha256Hex(secret, rawBody);
    if (timingSafeEqual(expected, normalize(signatureRaw))) return true;
  }
  return false;
}

export type KycStatus = "unverified" | "pending" | "approved" | "declined" | "in_review";

/** Maps Didit's case-sensitive session statuses to LendLoop KYC statuses. */
export function mapDiditStatus(status: string): KycStatus {
  switch (status.trim().toLowerCase()) {
    case "approved":
      return "approved";
    case "declined":
      return "declined";
    case "in review":
      return "in_review";
    case "in progress":
    case "not started":
    case "awaiting user":
    case "resubmitted":
      return "pending";
    case "abandoned":
    case "expired":
    case "kyc expired":
      return "unverified";
    default:
      return "pending";
  }
}
