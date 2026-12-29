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

import { safeWebhookUrl } from "../convex/lib/webhookUrl.ts";

test("webhook URL guard allows https public and local http n8n", () => {
  assert.ok(safeWebhookUrl("https://n8n.example.com/webhook/lendloop-request"));
  assert.ok(safeWebhookUrl("http://host.docker.internal:5678/webhook/lendloop-request"));
  assert.ok(safeWebhookUrl("http://localhost:5678/webhook/lendloop-request"));
  assert.equal(safeWebhookUrl("https://n8n.example.com/webhook/x")?.pathname, "/webhook/x");
});

test("webhook URL guard rejects unsafe targets", () => {
  for (const bad of [
    undefined,
    "",
    "not a url",
    "file:///etc/passwd",
    "ftp://example.com/",
    "http://example.com/webhook",
    "http://169.254.169.254/latest/meta-data",
    "https://169.254.169.254/",
    "https://127.0.0.1/",
    "https://localhost/",
    "https://10.0.0.5/",
    "https://172.16.3.4/",
    "https://192.168.1.10/",
    "https://[::1]/",
    "https://[fd00::1]/",
    "https://[::ffff:127.0.0.1]/",
    "https://2130706433/",
    "https://0x7f000001/",
    "https://metadata.google.internal/",
    "https://user:pass@example.com/",
  ]) {
    assert.equal(safeWebhookUrl(bad), null, String(bad));
  }
});

import { daysInclusive, isBooked, monthGrid, orderRange, rangeHitsBooked, rangeProblem, shiftMonth } from "../lib/calendar.ts";
import { isAllowedExternalMediaUrl, kindForContentType } from "../convex/lib/media.ts";
import { validateMediaFile } from "../lib/media.ts";

test("calendar range helpers", () => {
  assert.deepEqual(orderRange("2026-02-05", "2026-02-01"), { start: "2026-02-01", end: "2026-02-05" });
  assert.equal(daysInclusive("2026-02-01", "2026-02-01"), 1);
  assert.equal(daysInclusive("2026-02-01", "2026-02-03"), 3);
  const booked = [{ startDate: "2026-03-10", endDate: "2026-03-12" }];
  assert.equal(isBooked("2026-03-11", booked), true);
  assert.equal(isBooked("2026-03-13", booked), false);
  assert.equal(rangeHitsBooked("2026-03-08", "2026-03-10", booked), true);
  assert.equal(rangeHitsBooked("2026-03-12", "2026-03-14", booked), true);
  assert.equal(rangeHitsBooked("2026-03-13", "2026-03-14", booked), false);
  assert.equal(rangeHitsBooked("2026-03-01", "2026-03-20", booked), true);
  assert.equal(rangeProblem("2026-03-13", "2026-03-14", booked, "2026-03-01"), null);
  assert.equal(rangeProblem("2026-03-11", "2026-03-14", booked, "2026-03-01"), "booked");
  assert.equal(rangeProblem("2026-02-01", "2026-02-02", booked, "2026-03-01"), "past");
  assert.equal(rangeProblem("2026-04-01", "2026-06-15", booked, "2026-03-01"), "too-long");
});

test("month grid starts on Monday and covers the month", () => {
  const cells = monthGrid(2026, 11); // December 2026 starts on Tuesday
  assert.equal(cells.length % 7, 0);
  assert.equal(cells.filter((c) => c.inMonth).length, 31);
  assert.equal(new Date(cells[0].iso + "T00:00:00Z").getUTCDay(), 1);
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, month: 0 });
});

test("external media URLs must be https on the allowlisted host", () => {
  assert.equal(isAllowedExternalMediaUrl("https://upload.wikimedia.org/wikipedia/commons/8/8f/Orbital_Sander_-_unbranded.jpg", "image"), true);
  assert.equal(isAllowedExternalMediaUrl("https://upload.wikimedia.org/wikipedia/commons/b/b0/Clip.webm", "video"), true);
  assert.equal(isAllowedExternalMediaUrl("http://upload.wikimedia.org/wikipedia/commons/8/8f/a.jpg"), false);
  assert.equal(isAllowedExternalMediaUrl("https://evil.example.com/wikipedia/commons/a.jpg"), false);
  assert.equal(isAllowedExternalMediaUrl("https://upload.wikimedia.org/wikipedia/commons/a.svg"), false);
  assert.equal(isAllowedExternalMediaUrl("https://upload.wikimedia.org/wikipedia/commons/a.jpg", "video"), false);
});

test("client media validation", () => {
  assert.equal(validateMediaFile({ type: "image/jpeg", name: "a.jpg", size: 1000 }), null);
  assert.ok(validateMediaFile({ type: "image/gif", name: "a.gif", size: 1000 }));
  assert.ok(validateMediaFile({ type: "image/png", name: "a.png", size: 9 * 1024 * 1024 }));
  assert.ok(validateMediaFile({ type: "video/mp4", name: "a.mp4", size: 26 * 1024 * 1024 }));
  assert.equal(validateMediaFile({ type: "video/webm", name: "a.webm", size: 20 * 1024 * 1024 }), null);
});

import { canonicalJson, mapDiditStatus, verifyDiditSignature, hmacSha256Hex } from "../convex/lib/didit.ts";

test("Didit canonical JSON sorts keys recursively and keeps unicode", () => {
  assert.equal(canonicalJson({ b: 1, a: { d: "ñ", c: [2, { z: 1, y: 0 }] } }), '{"a":{"c":[2,{"y":0,"z":1}],"d":"ñ"},"b":1}');
});

test("Didit webhook signatures: V2 canonical and raw body, stale or missing rejected", async () => {
  const s = "didit-test-secret";
  const payload = { status: "Approved", session_id: "abc", webhook_type: "status.updated", vendor_data: "u1" };
  const raw = JSON.stringify(payload);
  const ts = String(Math.floor(Date.now() / 1000));
  const v2 = await hmacSha256Hex(s, canonicalJson(payload));
  const rawSig = await hmacSha256Hex(s, raw);
  assert.equal(await verifyDiditSignature({ secret: s, rawBody: raw, signatureV2: v2, signatureRaw: null, timestamp: ts }), true);
  // Reordered keys still verify with V2.
  const reordered = JSON.stringify({ vendor_data: "u1", webhook_type: "status.updated", session_id: "abc", status: "Approved" });
  assert.equal(await verifyDiditSignature({ secret: s, rawBody: reordered, signatureV2: v2, signatureRaw: null, timestamp: ts }), true);
  assert.equal(await verifyDiditSignature({ secret: s, rawBody: raw, signatureV2: null, signatureRaw: rawSig, timestamp: ts }), true);
  assert.equal(await verifyDiditSignature({ secret: s, rawBody: raw, signatureV2: null, signatureRaw: null, timestamp: ts }), false);
  assert.equal(await verifyDiditSignature({ secret: s, rawBody: raw.replace("Approved", "Declined"), signatureV2: v2, signatureRaw: null, timestamp: ts }), false);
  const stale = String(Math.floor(Date.now() / 1000) - 3600);
  assert.equal(await verifyDiditSignature({ secret: s, rawBody: raw, signatureV2: v2, signatureRaw: rawSig, timestamp: stale }), false);
  assert.equal(await verifyDiditSignature({ secret: "other", rawBody: raw, signatureV2: v2, signatureRaw: rawSig, timestamp: ts }), false);
});

test("Didit statuses map to KYC statuses", () => {
  assert.equal(mapDiditStatus("Approved"), "approved");
  assert.equal(mapDiditStatus("Declined"), "declined");
  assert.equal(mapDiditStatus("In Review"), "in_review");
  assert.equal(mapDiditStatus("In Progress"), "pending");
  assert.equal(mapDiditStatus("Not Started"), "pending");
  assert.equal(mapDiditStatus("Expired"), "unverified");
});

test("external media rejects SVG/XSS/SSRF payloads, credentials, and private hosts", () => {
  const bad = [
    "javascript:alert(1)",
    "data:image/svg+xml,<svg onload=alert(1)>",
    "http://upload.wikimedia.org/wikipedia/commons/a.jpg",
    "https://upload.wikimedia.org/wikipedia/commons/logo.svg",
    "https://upload.wikimedia.org/wikipedia/commons/logo.svgz",
    "https://upload.wikimedia.org/wikipedia/commons/page.html",
    "https://upload.wikimedia.org/wikipedia/commons/x.js",
    "https://upload.wikimedia.org/wikipedia/commons/a%2Esvg",
    "https://user:pass@upload.wikimedia.org/wikipedia/commons/a.jpg",
    "https://upload.wikimedia.org:8443/wikipedia/commons/a.jpg",
    "https://upload.wikimedia.org.evil.example/wikipedia/commons/a.jpg",
    "https://127.0.0.1/wikipedia/commons/a.jpg",
    "https://169.254.169.254/wikipedia/commons/a.jpg",
    "https://10.0.0.1/wikipedia/commons/a.jpg",
    "https://localhost/wikipedia/commons/a.jpg",
    "https://[::1]/wikipedia/commons/a.jpg",
    "https://upload.wikimedia.org/wikipedia/commons/../../etc/passwd.jpg",
    "https://upload.wikimedia.org/wikipedia/en/a.jpg",
    " https://upload.wikimedia.org/wikipedia/commons/a.jpg",
  ];
  for (const url of bad) assert.equal(isAllowedExternalMediaUrl(url), false, url);
  assert.equal(isAllowedExternalMediaUrl("https://upload.wikimedia.org/wikipedia/commons/3/31/Construction_laser.jpg", "image"), true);
});

test("stored media content types are limited to JPG, PNG, WebP, MP4, WebM", () => {
  assert.equal(kindForContentType("image/jpeg"), "image");
  assert.equal(kindForContentType("image/png; charset=binary"), "image");
  assert.equal(kindForContentType("IMAGE/WEBP"), "image");
  assert.equal(kindForContentType("video/mp4"), "video");
  assert.equal(kindForContentType("video/webm"), "video");
  for (const t of ["image/svg+xml", "text/html", "application/javascript", "text/javascript", "image/gif", "application/pdf", "", null, undefined]) {
    assert.equal(kindForContentType(t), null, String(t));
  }
});

import { escapeHtml, isInternalPath, renderBrandedNotificationTemplate } from "../convex/lib/notificationTemplates.ts";
import { getLoanTimingState, reminderAvailableAt } from "../convex/lib/loanTiming.ts";

test("branded notification templates escape user content and unsafe links", () => {
  const attack = '<script>alert("xss")</script><img src=x onerror=\'alert(1)\'>';
  const rendered = renderBrandedNotificationTemplate({
    type: "comment_added",
    title: "Comment on " + attack,
    body: "Ana & Luis: " + attack + "\nSecond line",
    recipientName: '<b>Ana</b>',
    href: "/board?tab=tools&tool=abc",
    appUrl: "https://lendloop.example.com",
  });
  assert.equal(rendered.html.includes("<script>"), false);
  assert.equal(rendered.html.includes("<img"), false);
  assert.equal(rendered.html.includes("<b>Ana</b>"), false);
  assert.match(rendered.html, /&lt;script&gt;alert\(&quot;xss&quot;\)&lt;\/script&gt;/);
  assert.match(rendered.html, /Ana &amp; Luis/);
  assert.match(rendered.html, /<br \/>Second line/);
  assert.equal((rendered.html.match(/<a /g) ?? []).length, 4); // one CTA and three legal links
  assert.equal((rendered.html.match(/<h1 /g) ?? []).length, 1);
  assert.match(rendered.html, /^<!DOCTYPE html>/);
  assert.match(rendered.html, /DM Sans/);
  assert.match(rendered.html, /LendLoop/);
  assert.match(rendered.html, /New comment/);
  assert.equal(rendered.url, "https://lendloop.example.com/board?tab=tools&tool=abc");
  assert.ok(rendered.html.includes('href="https://lendloop.example.com/board?tab=tools&amp;tool=abc"'));
  assert.ok(rendered.html.includes("/terms"));
  assert.ok(rendered.html.includes("/privacy"));
  assert.ok(rendered.text.includes("Ana & Luis"));
  assert.ok(rendered.text.includes(rendered.url));
  assert.equal(escapeHtml('"\'<>&'), "&quot;&#39;&lt;&gt;&amp;");

  for (const href of ["javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "//evil.example", "/\\evil.example", "https://user:pass@evil.example"]) {
    const unsafe = renderBrandedNotificationTemplate({
      type: "loan_overdue",
      title: "Late\r\nInjected header",
      body: "Please return the tool.",
      href,
      appUrl: "https://lendloop.example.com",
    });
    assert.equal(unsafe.url, "https://lendloop.example.com/board");
    assert.equal(/[\r\n]/.test(unsafe.subject), false);
  }
  assert.equal(isInternalPath("/board?tab=loans"), true);
  assert.equal(isInternalPath("//evil.example"), false);
});

test("loan timing covers upcoming, active, due today, overdue, and returned", () => {
  const start = "2026-12-10";
  const end = "2026-12-13";

  const upcoming = getLoanTimingState(start, end, "active", new Date("2026-12-08T15:00:00Z"));
  assert.deepEqual(upcoming, {
    phase: "upcoming",
    label: "Starts in 2 days",
    progressPct: 0,
    daysRemaining: 5,
    daysOverdue: 0,
    totalDays: 4,
  });

  const mid = getLoanTimingState(start, end, "active", new Date("2026-12-11T12:00:00Z"));
  assert.deepEqual(mid, {
    phase: "active",
    label: "Day 2 of 4 · 2 days left",
    progressPct: 50,
    daysRemaining: 2,
    daysOverdue: 0,
    totalDays: 4,
  });

  const due = getLoanTimingState(start, end, "active", new Date("2026-12-13T23:59:59Z"));
  assert.equal(due.phase, "due_today");
  assert.equal(due.label, "Due today");
  assert.equal(due.daysRemaining, 0);
  assert.equal(due.daysOverdue, 0);

  const late = getLoanTimingState(start, end, "active", new Date("2026-12-14T00:00:00Z"));
  assert.equal(late.phase, "overdue");
  assert.equal(late.label, "Overdue by 1 day");
  assert.equal(late.progressPct, 100);
  assert.equal(late.daysOverdue, 1);
  assert.equal(late.daysRemaining, 0);

  const returned = getLoanTimingState(start, end, "returned", new Date("2026-12-20T00:00:00Z"));
  assert.equal(returned.phase, "returned");
  assert.equal(returned.label, "Returned");
  assert.equal(returned.progressPct, 100);
  assert.equal(returned.daysOverdue, 0);

  const oneDay = getLoanTimingState(start, start, "active", start);
  assert.equal(oneDay.phase, "due_today");
  assert.equal(oneDay.totalDays, 1);
  assert.equal(getLoanTimingState("2026-12-31", "2027-01-02", "active", "2026-12-30").label, "Starts tomorrow");
  assert.equal(reminderAvailableAt(1000), 1000 + 12 * 60 * 60 * 1000);
});


import {
  wikimediaThumbnail, responsiveImage, videoPoster, optimizedVideo,
  compressedDimensions, compressionSavings, compressedFileName,
  swipeDelta, shouldDismiss, adjacentIndices, compressMediaFile,
} from "../lib/media.ts";

test("Wikimedia helpers use supported thumbnail widths for originals and existing thumbnails", () => {
  const base = "https://upload.wikimedia.org/wikipedia/commons/";
  const original = base + "a/a5/HELPING_HAND_DAN_SOLDERING_IRON.jpg";
  const thumb = (w: number) => base + "thumb/a/a5/HELPING_HAND_DAN_SOLDERING_IRON.jpg/" + w + "px-HELPING_HAND_DAN_SOLDERING_IRON.jpg";
  assert.equal(wikimediaThumbnail(original, 480), thumb(500));
  assert.equal(wikimediaThumbnail(thumb(1280), 900), thumb(960));
  assert.equal(wikimediaThumbnail(original, 1600), thumb(1920));

  const image = responsiveImage(thumb(1280), { sizes: "100vw" });
  assert.equal(image.src, thumb(960));
  assert.equal(image.srcSet, thumb(500) + " 500w, " + thumb(960) + " 960w, " + thumb(1920) + " 1920w");
  assert.equal(image.sizes, "100vw");

  const small = responsiveImage(base + "3/31/Construction_laser.jpg");
  assert.equal(small.srcSet, base + "thumb/3/31/Construction_laser.jpg/500px-Construction_laser.jpg 500w");

  for (const url of [
    "", "/local/photo.jpg", "blob:https://lendloop.test/123",
    "https://example.com/photo.jpg",
    "https://happy-animal.convex.cloud/api/storage/abc",
    "https://upload.wikimedia.org.evil.example/wikipedia/commons/a/a5/a.jpg",
    base + "thumb/a/a5/a.jpg/custom-a.jpg",
    base + "thumb/a/a5/a.jpg/1280px-b.jpg",
    base + "a/a5/a.svg",
    original + "?signature=abc",
    base + "a/a5/clip.webm",
  ]) {
    assert.equal(wikimediaThumbnail(url, 480), url, url);
    assert.deepEqual(responsiveImage(url), { src: url }, url);
  }
});

test("video poster and transcode helpers preserve unknown videos", () => {
  const base = "https://upload.wikimedia.org/wikipedia/commons/";
  const file = "b/b0/Elektrische_Plattenschneidemaschine_mit_Steingut.webm";
  const converted = optimizedVideo(base + file);
  assert.equal(converted, base + "transcoded/" + file + "/Elektrische_Plattenschneidemaschine_mit_Steingut.webm.480p.vp9.webm");
  assert.equal(isAllowedExternalMediaUrl(converted, "video"), true);
  assert.equal(videoPoster(converted), base + "thumb/" + file + "/500px-Elektrische_Plattenschneidemaschine_mit_Steingut.webm.jpg");
  assert.equal(optimizedVideo("blob:local-video"), "blob:local-video");
  assert.equal(videoPoster("blob:local-video"), undefined);
});

test("image compression dimensions, savings, and validation", async () => {
  assert.deepEqual(compressedDimensions(4000, 3000), { width: 1600, height: 1200 });
  assert.deepEqual(compressedDimensions(2000, 4000), { width: 800, height: 1600 });
  assert.deepEqual(compressedDimensions(800, 600), { width: 800, height: 600 });
  assert.throws(() => compressedDimensions(0, 600));
  assert.equal(compressionSavings(1000, 250), 75);
  assert.equal(compressionSavings(1000, 1000), 0);
  assert.equal(compressionSavings(0, 0), 0);
  assert.equal(compressedFileName("garage.photo.png", "image/webp"), "garage.photo.webp");
  assert.equal(compressedFileName("garage.png", "image/jpeg"), "garage.jpg");
  assert.ok(compressedFileName("a".repeat(200) + ".png", "image/webp").length <= 120);
  await assert.rejects(() => compressMediaFile(new File(["x"], "bad.gif", { type: "image/gif" })));
  await assert.rejects(() => compressMediaFile(new File([new Uint8Array(8 * 1024 * 1024 + 1)], "big.jpg", { type: "image/jpeg" })));
  const video = new File(["video"], "clip.mp4", { type: "video/mp4" });
  assert.equal(await compressMediaFile(video), video);
});

test("swipe gestures use distance, velocity, and direction", () => {
  assert.equal(swipeDelta(-100, 5), 1);
  assert.equal(swipeDelta(100, 5), -1);
  assert.equal(swipeDelta(-20, 0), 0);
  assert.equal(swipeDelta(-25, 0, -700), 1);
  assert.equal(swipeDelta(-25, 0, 700), 0);
  assert.equal(swipeDelta(-100, 150), 0);
  assert.equal(swipeDelta(5, 0, 900), 0);
  assert.equal(shouldDismiss(5, 120), true);
  assert.equal(shouldDismiss(5, 40, 800), true);
  assert.equal(shouldDismiss(5, -120), false);
  assert.equal(shouldDismiss(150, 120), false);
  assert.deepEqual(adjacentIndices(0, 4), [3, 1]);
  assert.deepEqual(adjacentIndices(0, 2), [1]);
  assert.deepEqual(adjacentIndices(0, 1), []);
});
