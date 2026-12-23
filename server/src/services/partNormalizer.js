import { identifyPart } from "./partIdentity.js";

const SHORT_SEAL = {
  "sealed both sides": "2RS", "shielded both sides": "ZZ", "sealed one side": "RS", "shielded one side": "Z",
  "low-friction seals": "Low-friction seals", open: "Open",
};

function variantOf({ category, attrs: a }) {
  const coil = a.coilVolts ? `${a.coilVolts}V ${(a.coilSupply || "").toUpperCase()} coil`.replace("  ", " ") : a.coilSupply ? `${a.coilSupply.toUpperCase()} coil` : "";
  const parts = {
    Bearing: [SHORT_SEAL[a.seal], a.clearance, a.bore ? "K" : ""],
    "V-Belt": [a.construction],
    Contactor: [coil],
    Relay: [a.range, coil],
    "Oil Seal": [a.material, a.lips],
    Sensor: [a.output, a.contact],
    Valve: [coil, a.port],
    "Circuit Breaker": [a.poles ? `${a.poles}P` : "", a.curve ? `${a.curve} curve` : ""],
    Chain: [a.strands ? ["simplex", "duplex", "triplex"][a.strands - 1] : ""],
  }[category] || [];
  return parts.filter(Boolean).join(" ");
}

/** What a stock list calls the part when the maker's number is not given: "25 A", "M18", "5/2", "32 A". */
function sizeOf({ category, attrs: a }) {
  if (category === "Contactor" || category === "Circuit Breaker") return a.amps ? `${a.amps}A` : "";
  if (category === "Sensor") return a.thread || "";
  if (category === "Valve") return a.function || "";
  return "";
}

/** Rule-based reading of a part description into the fields the app stores. */
export function normalizePartDeterministic(rawText) {
  const input = String(rawText || "").trim();
  if (!input) {
    return {
      cleanedName: "Unknown Part",
      partKey: { category: "General", code: "", dimensions: "", variant: "", brand: "Generic" },
      confidence: 0.3,
    };
  }

  const identity = identifyPart(input);
  const { category, code } = identity;
  const brand = identity.brand || "Generic";
  const variant = variantOf(identity);
  const size = sizeOf(identity);
  const partKey = {
    category,
    code,
    dimensions: category === "Oil Seal" && code ? `${code} mm` : size,
    variant,
    brand,
  };
  if (category === "General") return { cleanedName: input, partKey, confidence: 0.5 };

  const head = [brand !== "Generic" ? brand : null, code || size || null].filter(Boolean);
  return {
    cleanedName: head.length ? [...head, category, variant ? `(${variant})` : null].filter(Boolean).join(" ") : input,
    partKey,
    confidence: code ? 0.85 : 0.65,
  };
}
