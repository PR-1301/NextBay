import { SOURCES } from "./partFacts.js";
import { identifyPart, STANDARD_SIZES } from "./partIdentity.js";

/**
 * Decides whether a listed part fits a needed one, and says why.
 * Rules only: no AI, no score, no guess. "Exact" needs every attribute that matters to be known
 * on both sides. When something is missing the answer is "Check first", with the thing to check.
 */

export const TIERS = { 1: "Exact", 2: "Equivalent", 3: "Substitute", 4: "Check first" };

/** Smallest share of the coil's rated voltage at which IEC 60947-4-1 still requires it to close. */
const COIL_MIN = 0.85;
const COIL_MAX = 1.1;

const REJECT = "reject";
const SUBSTITUTE = "substitute";
const CHECK = "check";

/** One line of the explanation. "effect" is what this line does to the verdict; none means it is fine. */
function line(attr, want, have, effect, source) {
  const missing = want === undefined || have === undefined;
  return {
    attr,
    want: want ?? null,
    have: have ?? null,
    result: missing ? "unknown" : effect ? "differs" : "match",
    ...(effect ? { effect } : {}),
    ...(source ? { source: source.url } : {}),
  };
}

/** Both sides must state it. A difference has the given effect; a gap means "check first". */
function must(want, have, attr, onDiffer = REJECT, source) {
  const [w, h] = [want.attrs[attr], have.attrs[attr]];
  if (w === undefined && h === undefined) return line(attr, w, h, CHECK);
  if (w === undefined || h === undefined) return line(attr, w, h, CHECK);
  return line(attr, w, h, w === h ? undefined : onDiffer, source);
}

/** Only looked at when at least one side states it. */
function ifStated(want, have, attr, onDiffer, source) {
  const [w, h] = [want.attrs[attr], have.attrs[attr]];
  if (w === undefined && h === undefined) return null;
  return must(want, have, attr, onDiffer, source);
}

function coil(want, have) {
  const [w, h] = [want.attrs, have.attrs];
  const text = (a) =>
    a.coilVolts === undefined ? undefined : `${a.coilVolts} V${a.coilSupply ? ` ${a.coilSupply.toUpperCase()}` : ""}`;
  const [tw, th] = [text(w), text(h)];
  const supplyClash = w.coilSupply && h.coilSupply && w.coilSupply !== h.coilSupply;
  if (supplyClash) return line("coil", tw || w.coilSupply.toUpperCase(), th || h.coilSupply.toUpperCase(), REJECT);
  if (tw === undefined || th === undefined) return line("coil", tw, th, CHECK);
  const ratio = w.coilVolts / h.coilVolts;
  if (ratio < COIL_MIN || ratio > COIL_MAX) return line("coil", tw, th, REJECT);
  if (!w.coilSupply || !h.coilSupply) return { ...line("coil", tw, th, CHECK), result: "unknown" };
  return line("coil", tw, th, w.coilVolts === h.coilVolts ? undefined : SUBSTITUTE);
}

const RULES = {
  Bearing(w, h) {
    const out = [];
    if ([w, h].some((x) => x.attrs.type === "deep groove")) {
      out.push(must(w, h, "seal", SUBSTITUTE, SOURCES.suffix));
      const m = ifStated(w, h, "sealMaterial", SUBSTITUTE, SOURCES.skf);
      if (m) out.push(m);
    }
    out.push(ifStated(w, h, "clearance", SUBSTITUTE, SOURCES.suffix));
    out.push(ifStated(w, h, "bore", REJECT));
    return out;
  },
  "V-Belt"(w, h) {
    // A plain section letter means the ordinary wrapped belt; the X (BX, XPB) marks the cogged one.
    const kind = (x) => (x.attrs.construction === "cogged" ? "cogged" : "wrapped");
    return [line("construction", kind(w), kind(h), kind(w) === kind(h) ? undefined : SUBSTITUTE)];
  },
  "Oil Seal"(w, h) {
    const out = [];
    const [wm, hm] = [w.attrs.material, h.attrs.material];
    // FKM in place of NBR survives more heat; the other way round may not survive the oil temperature.
    const upgrade = wm === "NBR" && /^(FKM|HNBR)/.test(hm || "");
    out.push(must(w, h, "material", upgrade ? SUBSTITUTE : CHECK, SOURCES.seal));
    out.push(w.attrs.lips && h.attrs.lips ? must(w, h, "lips", SUBSTITUTE) : null);
    if (h.attrs.nonStandard) out.push(line("standardPart", "standard", "made or modified", CHECK));
    return out;
  },
  Chain: (w, h) => [must(w, h, "strands")],
  Contactor(w, h) {
    const [wa, ha] = [w.attrs.amps, h.attrs.amps];
    const sameCode = w.code && w.code === h.code;
    const effect = ha < wa || ha > wa * 2 ? REJECT : ha === wa ? undefined : SUBSTITUTE;
    const amps = wa === undefined || ha === undefined ? line("amps", wa, ha, sameCode ? undefined : CHECK) : line("amps", wa, ha, effect);
    return [sameCode && amps.result === "unknown" ? null : amps, coil(w, h), w.attrs.poles && h.attrs.poles ? must(w, h, "poles") : null];
  },
  Relay: (w, h) => [
    w.attrs.coilVolts || h.attrs.coilVolts ? coil(w, h) : must(w, h, "range"),
  ],
  "Circuit Breaker": (w, h) => [must(w, h, "amps"), must(w, h, "poles"), must(w, h, "curve"), ifStated(w, h, "breaking", CHECK)],
  Sensor(w, h) {
    if (w.code && w.code === h.code) {
      return ["output", "contact", "thread"].map((a) => (w.attrs[a] && h.attrs[a] ? must(w, h, a) : null));
    }
    return [
      must(w, h, "output"), must(w, h, "contact"), must(w, h, "thread"),
      ifStated(w, h, "principle", REJECT), ifStated(w, h, "sensingRange", SUBSTITUTE),
      w.attrs.volts && h.attrs.volts ? must(w, h, "volts", CHECK) : null,
    ];
  },
  Valve(w, h) {
    const sameModel = w.code && w.code === h.code;
    const fn = sameModel && !(w.attrs.function && h.attrs.function) ? null : must(w, h, "function");
    return [fn, coil(w, h), w.attrs.medium && h.attrs.medium ? must(w, h, "medium") : null, ifStated(w, h, "port", SUBSTITUTE)];
  },
};

/** Categories where the number already fixes the size, so without it there is nothing to compare. */
const NEEDS_CODE = STANDARD_SIZES;
/** Categories whose parts can be compared by rating when the numbers differ. */
const COMPARE_BY_RATING = new Set(["Contactor", "Sensor", "Valve"]);

function words(text) {
  return String(text || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length >= 3);
}

/**
 * @returns {{ fits: boolean, tier?: number, tierLabel?: string, reasons: object[], related: boolean }}
 *   related = close enough that a person could confuse the two, so a rejection is worth explaining.
 */
export function compareParts(want, have, { wantText = "", haveText = "" } = {}) {
  const no = (reasons = [], related = false) => ({ fits: false, reasons, related });
  if (want.category !== "General" && have.category !== "General" && want.category !== have.category) return no();
  const category = want.category !== "General" ? want.category : have.category;

  // Nothing is known about the needed part except its words.
  if (want.category === "General" || have.category === "General" || !RULES[category]) {
    const [a, b] = [want.code, have.code].map((c) => String(c || "").toLowerCase().replace(/[^a-z0-9]/g, ""));
    const sameBrand = !want.brand || !have.brand || want.brand === have.brand;
    if (a.length >= 3 && a === b && want.category === have.category) {
      const reasons = [line("code", want.code, have.code)];
      if (!sameBrand) reasons.push(line("brand", want.brand, have.brand, SUBSTITUTE));
      return verdict(reasons, want, have);
    }
    if (a && b && a !== b) return no();
    const list = words(wantText);
    const hay = String(haveText).toLowerCase();
    if (!list.length || !list.every((x) => hay.includes(x))) return no();
    return verdict([line("description", wantText, haveText, CHECK)], want, have);
  }

  if (NEEDS_CODE.has(category)) {
    if (!want.code || !have.code || want.code !== have.code) return no();
  } else if (want.code && have.code && want.code !== have.code && !COMPARE_BY_RATING.has(category)) {
    return no();
  }

  const sameCode = Boolean(want.code) && want.code === have.code;
  const reasons = [];
  if (sameCode) reasons.push(line(STANDARD_SIZES.has(category) ? "size" : "code", want.code, have.code));
  else if (want.code && have.code) reasons.push(line("code", want.code, have.code, SUBSTITUTE));
  reasons.push(...RULES[category](want, have).filter(Boolean));

  // Something must actually agree. "contactor" alone is not a match for every contactor in the city.
  const agrees = reasons.some((r) => r.result === "match" || (r.attr === "amps" && r.effect === SUBSTITUTE));
  if (reasons.some((r) => r.effect === REJECT)) return no(reasons, agrees || sameCode);
  if (!agrees) return no(reasons);
  // Two sensors with the same rating can still differ in size, range and fixing. Only the same model number is Exact.
  if (COMPARE_BY_RATING.has(category) ? !sameCode && !(want.code && have.code) : !want.code !== !have.code) {
    reasons.push(line("code", want.code || undefined, have.code || undefined, SUBSTITUTE));
  }

  if (want.brand && have.brand && want.brand !== have.brand) {
    reasons.push(line("brand", want.brand, have.brand, STANDARD_SIZES.has(category) ? "equivalent" : SUBSTITUTE));
  }
  return verdict(reasons, want, have);
}

function verdict(reasons) {
  const has = (effect) => reasons.some((r) => r.effect === effect);
  const tier = has(CHECK) ? 4 : has(SUBSTITUTE) ? 3 : has("equivalent") ? 2 : 1;
  return { fits: true, tier, tierLabel: TIERS[tier], reasons, related: true };
}

/** Name of a part in the compatibility graph: what it is, without who owns it. */
export function graphName(identity) {
  if (!identity.code) return null;
  if (!STANDARD_SIZES.has(identity.category)) return identity.code;
  const detail = identity.attrs.seal || identity.attrs.material || identity.attrs.construction || "";
  return [identity.brand || null, identity.code, detail || null].filter(Boolean).join(" ");
}

export function findLink(links, want, have) {
  const [a, b] = [graphName(want), graphName(have)];
  if (!a || !b || a === b) return null;
  return links.find((l) => (l.part_a === a && l.part_b === b) || (l.part_a === b && l.part_b === a)) || null;
}

const COIL_OPTIONS = [
  ["230 V AC", { coilVolts: 230, coilSupply: "ac" }],
  ["110 V AC", { coilVolts: 110, coilSupply: "ac" }],
  ["415 V AC", { coilVolts: 415, coilSupply: "ac" }],
  ["24 V AC", { coilVolts: 24, coilSupply: "ac" }],
  ["24 V DC", { coilVolts: 24, coilSupply: "dc" }],
];
const choices = (attr, list) => list.map(([label, value = label]) => ({ label, attrs: { [attr]: value } }));

/** The single most useful missing fact about the needed part, or null when nothing important is missing. */
export function missingQuestion({ category, code, attrs }) {
  if (category === "General") return null;
  if (NEEDS_CODE.has(category) && !code) return { attr: "code", options: [] };
  const coilQuestion = () => {
    if (attrs.coilVolts !== undefined && attrs.coilSupply) return null;
    const list = attrs.coilVolts !== undefined
      ? ["ac", "dc"].map((s) => [`${attrs.coilVolts} V ${s.toUpperCase()}`, { coilVolts: attrs.coilVolts, coilSupply: s }])
      : COIL_OPTIONS.filter(([, a]) => !attrs.coilSupply || a.coilSupply === attrs.coilSupply);
    return { attr: "coil", options: list.map(([label, a]) => ({ label, attrs: a })) };
  };
  switch (category) {
    case "Bearing":
      return attrs.type === "deep groove" && !attrs.seal
        ? { attr: "seal", options: choices("seal", [["2RS", "sealed both sides"], ["ZZ", "shielded both sides"], ["Open", "open"]]) }
        : null;
    case "Contactor":
      if (attrs.amps === undefined && !code) return { attr: "amps", options: choices("amps", [9, 12, 18, 25, 32].map((n) => [`${n} A`, n])) };
      return coilQuestion();
    case "Valve":
      if (!attrs.function && !code) return { attr: "function", options: choices("function", [["3/2"], ["5/2"], ["5/3"]]) };
      return coilQuestion();
    case "Sensor":
      if (code) return null;
      if (!attrs.output) return { attr: "output", options: choices("output", [["PNP"], ["NPN"]]) };
      if (!attrs.contact) return { attr: "contact", options: choices("contact", [["NO"], ["NC"]]) };
      return attrs.thread ? null : { attr: "thread", options: choices("thread", [["M8"], ["M12"], ["M18"], ["M30"]]) };
    case "Oil Seal":
      return attrs.material ? null : { attr: "material", options: choices("material", [["NBR"], ["Viton / FKM", "FKM (Viton)"]]) };
    case "Chain":
      return attrs.strands ? null : { attr: "strands", options: choices("strands", [["Simplex", 1], ["Duplex", 2], ["Triplex", 3]]) };
    case "Circuit Breaker":
      if (attrs.amps === undefined) return { attr: "amps", options: choices("amps", [16, 25, 32, 63].map((n) => [`${n} A`, n])) };
      if (!attrs.poles) return { attr: "poles", options: choices("poles", [1, 2, 3, 4].map((n) => [`${n}P`, n])) };
      return attrs.curve ? null : { attr: "curve", options: choices("curve", [["B"], ["C"], ["D"]]) };
    default:
      return null;
  }
}

/** Everything a stock row says about itself. */
export function identifyStock(row) {
  const text = [row.raw_text, row.cleaned_name, row.dimensions, row.variant, row.brand === "Generic" ? "" : row.brand].filter(Boolean).join(" | ");
  return { identity: identifyPart(text, { category: row.category, code: row.part_code, brand: row.brand }), text };
}

/** What the person needs: their own words first, plus what they picked from a list or answered. */
export function identifyRequest(rawQuery, partKey = {}) {
  const key = partKey || {};
  const text = [rawQuery, key.dimensions, key.variant, key.brand === "Generic" ? "" : key.brand].filter(Boolean).join(" | ");
  return { identity: identifyPart(text, key), text: String(rawQuery || "") };
}
