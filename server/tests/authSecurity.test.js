import assert from "node:assert/strict";
import test from "node:test";
import {
  AUTH_COOKIE_NAME,
  extractAuthToken,
  hashPassword,
  parseCookies,
  verifyPassword,
} from "../src/middleware/auth.js";
import { createRateLimiter, securityHeaders } from "../src/middleware/security.js";

test("hashPassword and verifyPassword use salted scrypt hashes", () => {
  const hash1 = hashPassword("super-secret-123");
  const hash2 = hashPassword("super-secret-123");
  assert.notEqual(hash1, hash2);
  assert.ok(!hash1.includes("super-secret-123"));
  assert.equal(verifyPassword("super-secret-123", hash1), true);
  assert.equal(verifyPassword("wrong-password", hash1), false);
  assert.equal(verifyPassword("super-secret-123", "malformed"), false);
});

test("extractAuthToken reads HttpOnly cookie or Bearer header, never query strings", () => {
  const fromCookie = extractAuthToken({
    headers: { cookie: `other=1; ${AUTH_COOKIE_NAME}=jwt-cookie-val` },
    query: { token: "query-should-be-ignored" },
  });
  assert.equal(fromCookie, "jwt-cookie-val");

  const fromHeader = extractAuthToken({
    headers: { authorization: "Bearer jwt-header-val" },
  });
  assert.equal(fromHeader, "jwt-header-val");

  const fromQueryOnly = extractAuthToken({
    headers: {},
    query: { token: "query-should-be-ignored" },
  });
  assert.equal(fromQueryOnly, null);
  assert.deepEqual(parseCookies("a=1; b=hello%20world"), { a: "1", b: "hello world" });
});

test("securityHeaders sets expected defensive headers", () => {
  const headers = {};
  let called = false;
  securityHeaders(
    {},
    { setHeader: (k, v) => { headers[k] = v; } },
    () => { called = true; }
  );
  assert.equal(called, true);
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["X-Frame-Options"], "DENY");
});

test("createRateLimiter blocks requests exceeding max in window", () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 2 });
  const makeRes = () => ({
    statusCode: 200,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  });

  let nextCount = 0;
  limiter({ ip: "127.0.0.1" }, makeRes(), () => { nextCount += 1; });
  limiter({ ip: "127.0.0.1" }, makeRes(), () => { nextCount += 1; });
  assert.equal(nextCount, 2);

  const blockedRes = makeRes();
  limiter({ ip: "127.0.0.1" }, blockedRes, () => { nextCount += 1; });
  assert.equal(nextCount, 2);
  assert.equal(blockedRes.statusCode, 429);
});
