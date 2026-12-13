import test from "node:test";
import assert from "node:assert/strict";
import {
  createSessionToken,
  sanitizeNextPath,
  validatePassword,
  validateUsername,
  verifySessionToken,
} from "../auth";
import { checkRateLimit } from "../rate-limit";

test("validateUsername normalizes and validates rules", () => {
  const ok = validateUsername("  JP_Dev.01  ");
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, "jp_dev.01");

  assert.equal(validateUsername("ab").valid, false);
  assert.equal(validateUsername("bad user!").valid, false);
});

test("validatePassword enforces minimum length", () => {
  assert.equal(validatePassword("12345").valid, false);
  assert.equal(validatePassword("secret123").valid, true);
});

test("sanitizeNextPath prevents open redirects and auth loops", () => {
  assert.equal(sanitizeNextPath(null), "/");
  assert.equal(sanitizeNextPath("https://evil.com"), "/");
  assert.equal(sanitizeNextPath("//evil.com"), "/");
  assert.equal(sanitizeNextPath("/login"), "/");
  assert.equal(sanitizeNextPath("/register"), "/");
  assert.equal(sanitizeNextPath("/notes/new?client=123"), "/notes/new?client=123");
});

test("createSessionToken and verifySessionToken roundtrip, reject tampering and expiry", async () => {
  process.env.AUTH_SESSION_SECRET = "test-secret-with-at-least-32-chars-12345";
  const now = 1_700_000_000;
  const token = await createSessionToken(
    { id: "u-1", username: "jp", displayName: "JP" },
    3600,
    now
  );

  const verified = await verifySessionToken(token, now + 60);
  assert.deepEqual(verified, { id: "u-1", username: "jp", displayName: "JP" });

  // Expired
  assert.equal(await verifySessionToken(token, now + 4000), null);

  // Tampered
  const [payload, sig] = token.split(".");
  assert.equal(await verifySessionToken(`${payload}x.${sig}`, now + 60), null);
  assert.equal(await verifySessionToken("invalid", now + 60), null);
});

test("checkRateLimit enforces limit within window and resets after expiry", () => {
  const key = "test:limit";
  const t0 = 1_700_000_000_000;
  assert.equal(checkRateLimit(key, 2, 10_000, t0).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000, t0 + 1000).allowed, true);

  const blocked = checkRateLimit(key, 2, 10_000, t0 + 2000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 8);

  const afterWindow = checkRateLimit(key, 2, 10_000, t0 + 11_000);
  assert.equal(afterWindow.allowed, true);
});
