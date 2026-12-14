import assert from "node:assert/strict";
import test from "node:test";
import {
  generatePickupCode,
  hashPickupCode,
  sanitizeHandover,
  verifyHandoverCode,
} from "../src/services/handoverService.js";
import handoversRouter from "../src/routes/handovers.js";
import loansRouter from "../src/routes/loans.js";
import metricsRouter from "../src/routes/metrics.js";
import requestsRouter from "../src/routes/requests.js";
import { processLoanStatusesAndReminders } from "../src/services/loanScheduler.js";

test("generatePickupCode returns a 4-digit numeric string", () => {
  for (let i = 0; i < 20; i += 1) {
    const code = generatePickupCode();
    assert.match(code, /^\d{4}$/);
    const n = Number(code);
    assert.ok(n >= 1000 && n <= 9999);
  }
});

test("hashPickupCode is deterministic and non-plaintext", () => {
  const h1 = hashPickupCode("4829");
  const h2 = hashPickupCode("4829");
  const h3 = hashPickupCode("1234");
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.equal(h1.length, 64);
  assert.ok(!h1.includes("4829"));
});

test("sanitizeHandover strips pickup_code_hash and formats fields", () => {
  const sanitized = sanitizeHandover({
    id: "hnd-1234",
    request_id: "req-1",
    winning_holder_id: "unit-dealer-1",
    stock_item_id: "stk-1",
    quantity: 2,
    terms: { type: "sell", price: 520 },
    pickup_code_hash: "secret-hash-value",
    wrong_attempts: 0,
    status: "awaiting_pickup",
    downtime_min: null,
    cost_saved: null,
    created_at: "2026-12-14T00:00:00Z",
    part_name: "SKF 6205-2RS",
  });

  assert.equal("pickup_code_hash" in sanitized, false);
  assert.equal(sanitized.id, "hnd-1234");
  assert.equal(sanitized.partName, "SKF 6205-2RS");
  assert.equal(sanitized.quantity, 2);
  assert.equal(sanitized.status, "awaiting_pickup");
});

test("verifyHandoverCode rejects malformed pickup codes before DB access", async () => {
  const res = await verifyHandoverCode({
    handoverId: "hnd-1",
    actorUnitId: "unit-dealer-1",
    code: "12a4",
  });
  assert.equal(res.ok, false);
  assert.equal(res.statusCode, 400);
});

test("Phase 4 routers and scheduler export valid handlers", () => {
  assert.equal(typeof handoversRouter, "function");
  assert.equal(typeof loansRouter, "function");
  assert.equal(typeof metricsRouter, "function");
  assert.equal(typeof requestsRouter, "function");
  assert.equal(typeof processLoanStatusesAndReminders, "function");
});
