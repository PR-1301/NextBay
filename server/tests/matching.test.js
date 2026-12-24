import test from "node:test";
import assert from "node:assert/strict";
import { METHODS, score } from "../benchmark/run.js";
import { compareParts, identifyRequest, identifyStock, missingQuestion } from "../src/services/compatibility.js";
import { rankSupplier } from "../src/services/dispatch.js";
import { savedRupees } from "../src/services/handoverService.js";
import { normalizePartDeterministic } from "../src/services/partNormalizer.js";
import { acceptFields, readPartWithAi } from "../src/services/partReader.js";
import { blurPosition, holderRef, publicAlert, publicHolders, requesterNameFor } from "../src/services/privacy.js";
import { riskLevel } from "../src/services/riskService.js";
import { alertText, ALERT_LANGUAGES } from "../src/services/telegramText.js";

function compare(want, have, partKey) {
  const { cleanedName, partKey: k } = normalizePartDeterministic(have);
  const w = identifyRequest(want, partKey || normalizePartDeterministic(want).partKey);
  const h = identifyStock({ raw_text: have, cleaned_name: cleanedName, category: k.category, part_code: k.code, dimensions: k.dimensions, variant: k.variant, brand: k.brand });
  return compareParts(w.identity, h.identity, { wantText: w.text, haveText: h.text });
}

test("the benchmark never calls a wrong part Exact or Equivalent, and never offers one", () => {
  const s = score(METHODS["NextBay now"]);
  assert.deepEqual(s.results.filter((r) => ["exact", "equivalent"].includes(r.got) && !["exact", "equivalent"].includes(r.expected)), []);
  assert.equal(s.wrongPartOffered.n, 0);
  assert.ok(s.fittingPartFound.n / s.fittingPartFound.of >= 0.95, "fitting parts are still found");
});

test("a contactor with the wrong coil is refused and the reason names the coil", () => {
  const r = compare("LC1D25 contactor 230V AC coil", "Schneider LC1D25BD");
  assert.equal(r.fits, false);
  assert.equal(r.related, true);
  const coil = r.reasons.find((x) => x.effect === "reject");
  assert.equal(coil.attr, "coil");
  assert.match(coil.want, /230/);
  assert.match(coil.have, /24/);
});

test("when a fact is missing NextBay asks for it, and the answer changes the result", () => {
  const { identity } = identifyRequest("6205 bearing", {});
  const q = missingQuestion(identity);
  assert.equal(q.attr, "seal");
  assert.equal(compare("6205 bearing", "SKF 6205-2RS1").tierLabel, "Check first");
  const key = { ...normalizePartDeterministic("6205 bearing").partKey, attrs: q.options[0].attrs };
  assert.equal(compare("6205 bearing", "SKF 6205-2RS1", key).tierLabel, "Exact");
});

test("AI output is used only when the text really says it", async () => {
  const text = "bearing for blower, rubber on both sides, 25 mm shaft";
  const kept = acceptFields(text, [
    { name: "category", value: "Bearing", quote: "bearing" },
    { name: "seal", value: "sealed both sides", quote: "rubber on both sides" },
    { name: "code", value: "6205", quote: "25 mm shaft" },
    { name: "amps", value: 25, quote: "25 amp" },
    { name: "price", value: "1", quote: "bearing" },
  ]);
  assert.equal(kept.category, "Bearing");
  assert.deepEqual(kept.attrs, { seal: "sealed both sides" });
  assert.equal(kept.code, undefined, "a guessed part number is dropped");

  assert.equal(await readPartWithAi(text, async () => { throw new Error("down"); }), null, "an AI outage is not an error");
  let asked = false;
  await readPartWithAi("SKF 6205-2RS", async () => { asked = true; return {}; });
  assert.equal(asked, false, "text the rules can read is not sent to the AI");
});

test("a supplier who never replies sinks, and one lucky reply does not make a favourite", () => {
  const base = { km: 5, tier: 1, ageDays: 0 };
  const unknown = rankSupplier(base).expectedMin;
  const good = rankSupplier({ ...base, history: { alerts: 12, yes: 11, withdrawn: 0, replyMin: 2 } }).expectedMin;
  const silent = rankSupplier({ ...base, history: { alerts: 12, yes: 0, withdrawn: 0, replyMin: null } }).expectedMin;
  const lucky = rankSupplier({ ...base, history: { alerts: 1, yes: 1, withdrawn: 0, replyMin: 1 } }).expectedMin;
  assert.ok(good < unknown && unknown < silent);
  assert.ok(good < lucky && lucky <= unknown);
});

test("supplier names stay hidden until that supplier says yes", () => {
  const holder = (unitId, companyName) => ({ unitId, stockId: "s", companyName, unitName: companyName, unitType: "factory", address: "Plot 1", phone: "123", lat: 21.11012, lng: 78.99391, trustScore: 91, distanceKm: 3.27, partListed: "SKF 6205" });
  const [a, b] = publicHolders("req-1", [holder("u1", "Secret One"), holder("u2", "Open Two")], new Set(["u2"]));
  const hidden = JSON.stringify(a);
  for (const secret of ["Secret One", "Plot 1", "123\"", "u1\"", "21.11012", "78.99391", "3.27"]) assert.ok(!hidden.includes(secret), `leaks ${secret}`);
  assert.equal(b.companyName, "Open Two");
  assert.notEqual(holderRef("req-1", "u1"), holderRef("req-2", "u1"));
  assert.deepEqual(blurPosition(21.11, 78.99, "u1"), blurPosition(21.11, 78.99, "u1"), "asking again gives nothing new to average");

  const alert = { id: "a", request_id: "req-1", holder_unit_id: "u1", company_name: "Secret One", unit_name: "Secret One", status: "sent", offered_terms: { price: 1 } };
  assert.ok(!JSON.stringify(publicAlert(alert)).includes("Secret One"));
  assert.equal(publicAlert({ ...alert, status: "yes" }).company_name, "Secret One");
  assert.equal(requesterNameFor({ holderType: "factory", alertStatus: "sent", companyName: "Rival" }), "A nearby factory");
  assert.equal(requesterNameFor({ holderType: "dealer", alertStatus: "sent", companyName: "Rival" }), "Rival");
});

test("a saving is shown only from the company's own figures", () => {
  assert.equal(savedRupees({ usualWaitMin: null, downtimeMin: 30, hourlyCost: 18000 }), null);
  assert.equal(savedRupees({ usualWaitMin: 240, downtimeMin: 60, hourlyCost: 0 }), null);
  assert.equal(savedRupees({ usualWaitMin: 240, downtimeMin: 60, hourlyCost: 18000 }), 54000);
  assert.equal(savedRupees({ usualWaitMin: 30, downtimeMin: 60, hourlyCost: 18000 }), 0);
  assert.equal(savedRupees({ usualWaitMin: 240, downtimeMin: 60, hourlyCost: 18000, solvedByPart: false }), 0);
});

test("spare risk does not count a supplier that still has to be checked", () => {
  assert.equal(riskLevel({ onShelf: false, holders: 0, checkFirst: 3 }), "unclear");
  assert.equal(riskLevel({ onShelf: false, holders: 0, checkFirst: 0 }), "none");
  assert.equal(riskLevel({ onShelf: false, holders: 1, checkFirst: 4 }), "one");
  assert.equal(riskLevel({ onShelf: true, holders: 0, checkFirst: 0 }), "shelf");
});

test("every alert language has every message", () => {
  const keys = (o) => Object.keys(o).sort();
  for (const l of ALERT_LANGUAGES) {
    assert.deepEqual(keys(alertText(l)), keys(alertText("en")));
    assert.deepEqual(keys(alertText(l).tiers), ["1", "2", "3", "4"]);
  }
});
