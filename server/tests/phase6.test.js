import assert from "node:assert/strict";
import test from "node:test";
import { signAuthToken } from "../src/middleware/auth.js";
import { emitUnitEvent, subscribeUnitEvents } from "../src/services/eventBus.js";
import { normalizePartDeterministic } from "../src/services/partNormalizer.js";
import { normalizePartsBatch } from "../src/services/groqService.js";

test("normalizePartDeterministic handles bearings, belts, contactors, seals, sensors, valves", () => {
  const b = normalizePartDeterministic("6205-2RS SKF brg");
  assert.equal(b.partKey.category, "Bearing");
  assert.equal(b.partKey.brand, "SKF");
  assert.ok(b.partKey.code.includes("6205"));
  assert.ok(b.confidence >= 0.8);

  const belt = normalizePartDeterministic("Fenner B-56 V-belt");
  assert.equal(belt.partKey.category, "V-Belt");
  assert.equal(belt.partKey.brand, "Fenner");
  assert.equal(belt.partKey.code, "B-56");

  const contactor = normalizePartDeterministic("LC1D18 Schneider contactor");
  assert.equal(contactor.partKey.category, "Contactor");
  assert.equal(contactor.partKey.brand, "Schneider");
  assert.equal(contactor.partKey.code, "LC1D18");

  const seal = normalizePartDeterministic("Oil seal 25x40x7 Viton");
  assert.equal(seal.partKey.category, "Oil Seal");
  assert.equal(seal.partKey.code, "25×40×7");

  const sensor = normalizePartDeterministic("Omron M12 PNP proximity sensor");
  assert.equal(sensor.partKey.category, "Sensor");
  assert.equal(sensor.partKey.brand, "Omron");

  const valve = normalizePartDeterministic("SMC 5/2 solenoid valve 24VDC");
  assert.equal(valve.partKey.category, "Valve");
  assert.equal(valve.partKey.brand, "SMC");
});

test("eventBus emits and unsubscribes unit-scoped SSE payloads", () => {
  const received = [];
  const off = subscribeUnitEvents("unit-b", (payload) => received.push(payload));

  emitUnitEvent("unit-b", "wave:updated", { status: "yes" });
  emitUnitEvent("unit-other", "wave:updated", { status: "no" });
  off();
  emitUnitEvent("unit-b", "wave:updated", { status: "after-off" });

  assert.equal(received.length, 1);
  assert.equal(received[0].event, "wave:updated");
  assert.equal(received[0].data.status, "yes");
});

test("signAuthToken generates a 3-segment JWT for a unit user", () => {
  const token = signAuthToken({ id: "usr-1", unit_id: "unit-b", name: "Rajesh" });
  assert.equal(token.split(".").length, 3);
});

test("normalizePartsBatch handles empty array without network call", async () => {
  const rows = await normalizePartsBatch([]);
  assert.deepEqual(rows, []);
});
