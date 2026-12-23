/**
 * Address checks for companies anywhere in India.
 *
 * 1. The pincode is looked up in India Post's public directory. A pincode that does not exist, or
 *    one that belongs to a different state than the one entered, is rejected at signup.
 * 2. The address is turned into map coordinates with OpenStreetMap (Nominatim). The result is kept
 *    only when it is in India and in the entered state. If the street cannot be found, the area
 *    (pincode / city) is used and marked as "area" precision.
 * 3. The cluster (the company's local area) comes from the verified district.
 *
 * When one of the public services is down, signup is not blocked: that check is marked "not run"
 * and the admin looks at the address by hand.
 */

export const INDIA_STATES = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

const PINCODE_PATTERN = /^[1-9][0-9]{5}$/;
const REQUEST_TIMEOUT_MS = 6000;
const GEOCODE_GAP_MS = 1100; // Nominatim allows about one request per second

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function plain(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** One comparable key per state, tolerant of the common spelling variants. */
export function stateKey(name) {
  const p = plain(name);
  if (p.includes("dadra") || p.includes("daman")) return "dnhdd";
  if (p === "orissa") return "odisha";
  if (p === "pondicherry") return "puducherry";
  if (p.includes("nct") && p.includes("delhi")) return "delhi";
  if (p === "jammu and kashmir" || p === "jammu kashmir") return "jammu and kashmir";
  return p;
}

export function sameState(a, b) {
  const ka = stateKey(a);
  const kb = stateKey(b);
  return Boolean(ka) && ka === kb;
}

export function slugify(value) {
  return plain(value).replace(/\s+/g, "-").slice(0, 60);
}

export function normalizePincode(raw) {
  return String(raw || "").replace(/\s+/g, "");
}

/** Shape check of what the person typed. Network checks come later. */
export function validateAddressFields({ addressLine, city, state, pincode }) {
  const line = String(addressLine || "").trim().replace(/\s+/g, " ");
  const cityName = String(city || "").trim().replace(/\s+/g, " ");
  const pin = normalizePincode(pincode);
  const stateName = INDIA_STATES.find((s) => sameState(s, state));

  if (line.length < 5 || line.length > 200) {
    return { ok: false, reason: "Enter the street, plot or building (5 to 200 characters)." };
  }
  if (cityName.length < 2 || cityName.length > 80) {
    return { ok: false, reason: "Enter the city or town." };
  }
  if (!stateName) {
    return { ok: false, reason: "Choose a state or union territory from the list." };
  }
  if (!PINCODE_PATTERN.test(pin)) {
    return { ok: false, reason: "A pincode has 6 digits and does not start with 0." };
  }
  return { ok: true, value: { addressLine: line, city: cityName, state: stateName, pincode: pin } };
}

export function formatAddress({ addressLine, city, state, pincode }) {
  return `${addressLine}, ${city}, ${state} ${pincode}`;
}

async function getJson(url, fetchFn, headers = {}) {
  const res = await fetchFn(url, { headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** India Post directory lookup. status: ok | not_found | unavailable */
export async function lookupPincode(pincode, fetchFn = fetch) {
  try {
    const data = await getJson(`https://api.postalpincode.in/pincode/${pincode}`, fetchFn);
    const entry = Array.isArray(data) ? data[0] : null;
    const offices = Array.isArray(entry?.PostOffice) ? entry.PostOffice : [];
    if (entry?.Status === "Success" && offices.length > 0) return { status: "ok", offices };
    if (entry?.Status === "Error" || entry?.Status === "404") return { status: "not_found", offices: [] };
    return { status: "unavailable", offices: [] };
  } catch {
    return { status: "unavailable", offices: [] };
  }
}

function mostCommon(values) {
  const counts = new Map();
  for (const v of values.filter(Boolean)) counts.set(v, (counts.get(v) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

/** Does the typed city appear in the post offices' district, block, division or place names? */
export function cityMatchesOffices(city, offices) {
  const c = plain(city);
  if (!c) return false;
  return offices.some((o) =>
    [o.District, o.Block, o.Division, o.Region, o.Name].some((field) => {
      const f = plain(field);
      return f && (f === c || f.includes(c) || c.includes(f));
    })
  );
}

export function isInIndia(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= 6 && lat <= 37.5 && lng >= 68 && lng <= 98;
}

async function nominatim(params, fetchFn) {
  const qs = new URLSearchParams({ format: "jsonv2", addressdetails: "1", limit: "1", countrycodes: "in", ...params });
  const data = await getJson(`https://nominatim.openstreetmap.org/search?${qs}`, fetchFn, {
    "User-Agent": "NextBay-address-check/1.0",
    "Accept-Language": "en",
  });
  return Array.isArray(data) ? data[0] || null : null;
}

function acceptable(hit, state) {
  if (!hit) return null;
  const lat = Number(hit.lat);
  const lng = Number(hit.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  // rough bounding box of India, including the islands
  if (!isInIndia(lat, lng)) return null;
  if (hit.address?.country_code && hit.address.country_code !== "in") return null;
  if (hit.address?.state && !sameState(hit.address.state, state)) return null;
  return { lat, lng, label: hit.display_name || "" };
}

/** Coordinates for the address. precision: address | area | none | unavailable */
export async function geocodeAddress({ addressLine, city, state, pincode }, fetchFn = fetch) {
  const attempts = [
    { precision: "address", params: { street: addressLine, city, state, postalcode: pincode, country: "India" } },
    { precision: "area", params: { city, state, postalcode: pincode, country: "India" } },
    { precision: "area", params: { postalcode: pincode, country: "India" } },
  ];
  let failures = 0;
  for (let i = 0; i < attempts.length; i += 1) {
    if (i > 0) await sleep(GEOCODE_GAP_MS);
    try {
      const hit = acceptable(await nominatim(attempts[i].params, fetchFn), state);
      if (hit) return { precision: attempts[i].precision, ...hit };
    } catch {
      failures += 1;
    }
  }
  return failures === attempts.length ? { precision: "unavailable" } : { precision: "none" };
}

/**
 * Full address verification used at signup.
 * Returns { rejected: reason } for an address that is clearly wrong, otherwise the saved result.
 */
export async function verifyAddress(fields, { fetchFn = fetch, geocode = geocodeAddress } = {}) {
  const pin = await lookupPincode(fields.pincode, fetchFn);

  if (pin.status === "not_found") {
    return { rejected: "This pincode does not exist. Please check it and try again." };
  }

  let pincodeCheck;
  let district = null;
  if (pin.status === "ok") {
    const officeState = mostCommon(pin.offices.map((o) => o.State));
    if (officeState && !sameState(officeState, fields.state)) {
      return { rejected: `Pincode ${fields.pincode} belongs to ${officeState}, not ${fields.state}. Please check the state and pincode.` };
    }
    district = mostCommon(pin.offices.map((o) => o.District));
    pincodeCheck = cityMatchesOffices(fields.city, pin.offices)
      ? { status: "pass", detail: `Pincode ${fields.pincode} is in ${district}, ${officeState}.` }
      : { status: "warn", detail: `Pincode ${fields.pincode} is in ${district}, ${officeState}, which does not clearly match the city "${fields.city}".` };
  } else {
    pincodeCheck = { status: "skipped", detail: "The pincode directory could not be reached, so the pincode was not checked." };
  }

  const geo = await geocode(fields, fetchFn);
  let locationCheck;
  if (geo.precision === "address") {
    locationCheck = { status: "pass", detail: "The address was found on the map." };
  } else if (geo.precision === "area") {
    locationCheck = { status: "warn", detail: "Only the area (pincode or city) was found on the map, not the exact street." };
  } else if (geo.precision === "none") {
    locationCheck = { status: "warn", detail: "The address could not be found on the map. Check it by hand." };
  } else {
    locationCheck = { status: "skipped", detail: "The map service could not be reached, so the location was not checked." };
  }

  const located = geo.precision === "address" || geo.precision === "area";
  const clusterId = slugify(`${fields.state} ${district || fields.city}`) || "unassigned";

  return {
    district,
    clusterId,
    lat: located ? geo.lat : null,
    lng: located ? geo.lng : null,
    geoPrecision: geo.precision,
    check: { pincode: pincodeCheck, location: locationCheck, checkedAt: new Date().toISOString() },
  };
}
