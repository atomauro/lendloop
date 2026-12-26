import { test } from "node:test";
import assert from "node:assert/strict";
import { signRequest, verifyRequest } from "../convex/lib/signing.ts";
import { rangesOverlap, validateRange, isOverdue } from "../convex/lib/dates.ts";

const secret = "test-secret-not-used-anywhere";

test("valid signature verifies", async () => {
  const body = JSON.stringify({ hello: "world" });
  const { timestamp, signature } = await signRequest(secret, "POST", "/webhook/lendloop-request", body);
  assert.equal(await verifyRequest(secret, "POST", "/webhook/lendloop-request", body, timestamp, signature), true);
});

test("tampered body, wrong secret, wrong path are rejected", async () => {
  const body = "{}";
  const { timestamp, signature } = await signRequest(secret, "POST", "/automation/reminders", body);
  assert.equal(await verifyRequest(secret, "POST", "/automation/reminders", "{\"x\":1}", timestamp, signature), false);
  assert.equal(await verifyRequest("other", "POST", "/automation/reminders", body, timestamp, signature), false);
  assert.equal(await verifyRequest(secret, "POST", "/automation/failures", body, timestamp, signature), false);
  assert.equal(await verifyRequest(secret, "GET", "/automation/reminders", body, timestamp, signature), false);
});

test("stale timestamps are rejected (replay protection)", async () => {
  const old = String(Math.floor(Date.now() / 1000) - 3600);
  const { signature } = await signRequest(secret, "GET", "/automation/overdue-loans", "", old);
  assert.equal(await verifyRequest(secret, "GET", "/automation/overdue-loans", "", old, signature), false);
  assert.equal(await verifyRequest(secret, "GET", "/automation/overdue-loans", "", null, signature), false);
});

test("date ranges", () => {
  assert.equal(rangesOverlap("2026-01-01", "2026-01-05", "2026-01-05", "2026-01-07"), true);
  assert.equal(rangesOverlap("2026-01-01", "2026-01-04", "2026-01-05", "2026-01-07"), false);
  assert.equal(isOverdue("2026-01-01", "2026-01-02"), true);
  assert.equal(isOverdue("2026-01-02", "2026-01-02"), false);
  assert.throws(() => validateRange("2026-02-30", "2026-03-01"));
  assert.throws(() => validateRange("2999-01-05", "2999-01-01"));
  assert.throws(() => validateRange("2999-01-01", "2999-06-01"));
  validateRange("2999-01-01", "2999-01-10");
});
