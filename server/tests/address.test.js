import assert from "node:assert/strict";
import test from "node:test";
import { env } from "../src/config/env.js";
import { haversineKm } from "../src/services/matcher.js";
import {
  cityMatchesOffices,
  formatAddress,
  geocodeAddress,
  sameState,
  slugify,
  validateAddressFields,
  verifyAddress,
} from "../src/services/address.js";

const good = { addressLine: "Plot 12, Phase 2", city: "Pune", state: "Maharashtra", pincode: "411019" };

test("address fields: shape rules", () => {
  assert.equal(validateAddressFields(good).ok, true);
  assert.equal(validateAddressFields({ ...good, pincode: "01234" }).ok, false, "pincode cannot start with 0");
  assert.equal(validateAddressFields({ ...good, pincode: "4110" }).ok, false, "pincode needs 6 digits");
  assert.equal(validateAddressFields({ ...good, state: "Atlantis" }).ok, false);
  assert.equal(validateAddressFields({ ...good, addressLine: "x" }).ok, false);
  assert.equal(validateAddressFields({ ...good, city: "" }).ok, false);
  assert.equal(validateAddressFields({ ...good, state: "orissa" }).value.state, "Odisha", "old state name is accepted");
  assert.equal(formatAddress(good), "Plot 12, Phase 2, Pune, Maharashtra 411019");
});

test("state names compare across spellings; slugs are tidy", () => {
  assert.ok(sameState("NCT of Delhi", "Delhi"));
  assert.ok(sameState("Jammu & Kashmir", "Jammu and Kashmir"));
  assert.ok(sameState("Daman and Diu", "Dadra and Nagar Haveli and Daman and Diu"));
  assert.ok(!sameState("Kerala", "Karnataka"));
  assert.equal(slugify("Tamil Nadu Coimbatore"), "tamil-nadu-coimbatore");
});

test("city is matched against the post offices of the pincode", () => {
  const offices = [{ District: "Pune", Block: "Haveli", Division: "Pune City East", Region: "Pune", Name: "Chakan" }];
  assert.ok(cityMatchesOffices("Pune", offices));
  assert.ok(cityMatchesOffices("chakan", offices));
  assert.ok(!cityMatchesOffices("Chennai", offices));
});

const postal = (state, district) => async (url) => {
  assert.ok(url.includes("postalpincode"));
  return { ok: true, json: async () => [{ Status: "Success", PostOffice: [{ State: state, District: district, Block: district, Division: district, Region: district, Name: district }] }] };
};
const noGeo = async () => ({ precision: "none" });
const geo = (precision) => async () => ({ precision, lat: 18.6, lng: 73.8 });

test("verifyAddress: wrong state and unknown pincode are rejected", async () => {
  const wrongState = await verifyAddress(good, { fetchFn: postal("Gujarat", "Surat"), geocode: noGeo });
  assert.match(wrongState.rejected, /belongs to Gujarat/);

  const unknown = await verifyAddress(good, {
    fetchFn: async () => ({ ok: true, json: async () => [{ Status: "Error", PostOffice: null }] }),
    geocode: noGeo,
  });
  assert.match(unknown.rejected, /does not exist/);
});

test("verifyAddress: a good address gets a cluster, coordinates and passing checks", async () => {
  const r = await verifyAddress(good, { fetchFn: postal("Maharashtra", "Pune"), geocode: geo("address") });
  assert.equal(r.rejected, undefined);
  assert.equal(r.clusterId, "maharashtra-pune");
  assert.equal(r.district, "Pune");
  assert.deepEqual([r.lat, r.lng], [18.6, 73.8]);
  assert.equal(r.check.pincode.status, "pass");
  assert.equal(r.check.location.status, "pass");
});

test("verifyAddress: odd city or area-only location is a warning for the admin, not a rejection", async () => {
  const r = await verifyAddress({ ...good, city: "Mumbai" }, { fetchFn: postal("Maharashtra", "Pune"), geocode: geo("area") });
  assert.equal(r.rejected, undefined);
  assert.equal(r.check.pincode.status, "warn");
  assert.equal(r.check.location.status, "warn");
  assert.equal(r.geoPrecision, "area");
});

test("verifyAddress: when public services are down, signup still goes through unchecked", async () => {
  const down = async () => { throw new Error("offline"); };
  const r = await verifyAddress(good, { fetchFn: down, geocode: async () => ({ precision: "unavailable" }) });
  assert.equal(r.rejected, undefined);
  assert.equal(r.check.pincode.status, "skipped");
  assert.equal(r.check.location.status, "skipped");
  assert.equal(r.lat, null);
  assert.equal(r.clusterId, "maharashtra-pune", "falls back to the city for the cluster");
});

test("geocode: a result in the wrong state or outside India is ignored", async () => {
  const hit = (extra) => async () => ({ ok: true, json: async () => [{ lat: "18.6", lon: "73.8", display_name: "x", address: { country_code: "in", state: "Maharashtra", ...extra } }] });
  assert.equal((await geocodeAddress(good, hit({}))).precision, "address");
  const wrong = await geocodeAddress({ ...good, state: "Kerala" }, hit({}));
  assert.equal(wrong.precision, "none");
  const abroad = async () => ({ ok: true, json: async () => [{ lat: "51.5", lon: "-0.1", address: { country_code: "gb" } }] });
  assert.equal((await geocodeAddress(good, abroad)).precision, "none");
});

test("distance: unknown location is null and the radius is a setting", () => {
  assert.equal(haversineKm(null, 1, 2, 3), null);
  const km = haversineKm(18.52, 73.86, 18.62, 73.8);
  assert.ok(km > 10 && km < 15);
  assert.ok(env.matchRadiusKm >= 1);
});
