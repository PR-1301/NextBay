import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyMatchTier } from "../src/services/matcher.js";
import { normalizePartDeterministic } from "../src/services/partNormalizer.js";
import { sanitizeOfferedTerms } from "../src/services/alertService.js";
import {
  createLinkToken,
  escapeHtml,
  isLinkTokenValid,
  parseLinkToken,
} from "../src/services/telegramBot.js";

const match = (query, candidate) =>
  classifyMatchTier(normalizePartDeterministic(query).partKey, candidate, query);

const skfSealed = {
  part_code: "6205-2RS",
  category: "Bearing",
  brand: "SKF",
  variant: "2RS",
  cleaned_name: "SKF 6205 2RS bearing",
};

test("a part from another category never matches", () => {
  const belt = { part_code: "B-52", category: "V-Belt", brand: "Fenner", cleaned_name: "Fenner B-52 V-belt" };
  assert.equal(match("5/2 solenoid valve", belt), null);
});

test("a different size in the same category never matches", () => {
  const belt = { part_code: "B-52", category: "V-Belt", brand: "Fenner", cleaned_name: "Fenner B-52 V-belt" };
  assert.equal(match("B-56 v-belt", belt), null);
});

test("a different bearing seal type is only a substitute", () => {
  assert.equal(match("6205 ZZ bearing", skfSealed)?.tierLabel, "Substitute");
});

test("the same bearing and seal type is an exact match", () => {
  assert.equal(match("6205 2RS bearing", skfSealed)?.tierLabel, "Exact");
});

test("link tokens fit Telegram's start parameter and verify once", () => {
  const unitId = "unit-hingna-dealer-2";
  const token = createLinkToken(unitId, null);
  assert.ok(token.length <= 64);
  assert.match(token, /^[A-Za-z0-9_-]+$/);
  const parsed = parseLinkToken(token);
  assert.equal(parsed.unitId, unitId);
  assert.equal(isLinkTokenValid(parsed, null), true);
  // once a chat is linked, the same token is dead
  assert.equal(isLinkTokenValid(parsed, "12345"), false);
});

test("link tokens expire and cannot be retargeted or guessed", () => {
  const old = parseLinkToken(createLinkToken("unit-b", null, Date.now() - 60 * 60 * 1000));
  assert.equal(isLinkTokenValid(old, null), false);
  const good = parseLinkToken(createLinkToken("unit-b", null));
  assert.equal(isLinkTokenValid({ ...good, unitId: "unit-a" }, null), false);
  assert.equal(parseLinkToken("unit-b"), null);
});

test("Telegram text is HTML-escaped", () => {
  assert.equal(escapeHtml('<a href="x">A & B</a>'), '&lt;a href="x"&gt;A &amp; B&lt;/a&gt;');
});

test("offered terms keep only known, non-negative fields", () => {
  assert.deepEqual(
    sanitizeOfferedTerms({ type: "lend", returnDays: "5", fallbackPrice: 450, price: -1, evil: "x" }),
    { type: "lend", returnDays: 5, fallbackPrice: 450 }
  );
  assert.equal(sanitizeOfferedTerms("nope"), null);
});
