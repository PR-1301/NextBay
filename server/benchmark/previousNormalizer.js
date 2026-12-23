const BRAND_PATTERNS = [
  { regex: /\bskf\b/i, brand: "SKF" },
  { regex: /\bfag\b/i, brand: "FAG" },
  { regex: /\bntn\b/i, brand: "NTN" },
  { regex: /\bnbc\b/i, brand: "NBC" },
  { regex: /\btimken\b/i, brand: "Timken" },
  { regex: /\bfenner\b/i, brand: "Fenner" },
  { regex: /\bgates\b/i, brand: "Gates" },
  { regex: /\bpix\b/i, brand: "Pix" },
  { regex: /\bschneider\b|\btesys\b/i, brand: "Schneider" },
  { regex: /\bsiemens\b/i, brand: "Siemens" },
  { regex: /\bl\s*&\s*t\b|\blarsen\b/i, brand: "L&T" },
  { regex: /\babb\b/i, brand: "ABB" },
  { regex: /\bcfw\b/i, brand: "CFW" },
  { regex: /\bnok\b/i, brand: "NOK" },
  { regex: /\bomron\b/i, brand: "Omron" },
  { regex: /\bsick\b/i, brand: "Sick" },
  { regex: /\bautonics\b/i, brand: "Autonics" },
  { regex: /\bfesto\b/i, brand: "Festo" },
  { regex: /\bsmc\b/i, brand: "SMC" },
  { regex: /\brexroth\b/i, brand: "Rexroth" },
];

const CATEGORY_RULES = [
  {
    category: "Bearing",
    test: /\b(brg|bearing|bearings|6[023]\d{2}|uc\d{3}|nu\d{3}|32\d{3})\b/i,
    codeRegex: /\b((?:6[023]\d{2}|uc\d{3}|nu\d{3}|32\d{3})(?:[- ]?(?:2rs|zz|2z|rs|z))?)\b/i,
    variantRegex: /\b(2rs|zz|2z|open|sealed|shielded)\b/i,
  },
  {
    category: "V-Belt",
    test: /\b(v[- ]?belt|vbelt|belt|sp[abcz]|a-\d+|b-\d+|c-\d+)\b/i,
    codeRegex: /\b([abc]-?\d{2,3}|sp[abcz]-?\d{3,4})\b/i,
    variantRegex: /\b(classical|wrapped|cogged|raw edge)\b/i,
  },
  {
    category: "Contactor",
    test: /\b(contactor|relay|lc1d\d+|mnx\d*|overload)\b/i,
    codeRegex: /\b(lc1d\d+[a-z0-9]*|mnx[- ]?\d+)\b/i,
    variantRegex: /\b(230v|24v|415v|ac coil|dc coil)\b/i,
  },
  {
    category: "Oil Seal",
    test: /\b(oil\s*seal|seal|\d+\s*[x×*]\s*\d+\s*[x×*]\s*\d+)\b/i,
    codeRegex: /\b(\d{1,3}\s*[x×*]\s*\d{1,3}\s*[x×*]\s*\d{1,3})\b/i,
    variantRegex: /\b(viton|nbr|tc|double lip|silicone)\b/i,
  },
  {
    category: "Sensor",
    test: /\b(sensor|prox|proximity|inductive|photoelectric|limit switch|m12|m18)\b/i,
    codeRegex: /\b(m(?:8|12|18|30)|e2[a-z0-9-]+)\b/i,
    variantRegex: /\b(pnp|npn|no|nc|24vdc)\b/i,
  },
  {
    category: "Valve",
    test: /\b(valve|solenoid|5\/2|4\/2|3\/2|pneumatic|hydraulic)\b/i,
    codeRegex: /\b([345]\/2|4we\d+|dsg-\d+)\b/i,
    variantRegex: /\b(24vdc|230vac|pilot|direct)\b/i,
  },
];

function detectBrand(text) {
  for (const { regex, brand } of BRAND_PATTERNS) {
    if (regex.test(text)) return brand;
  }
  return "Generic";
}

export function normalizePartDeterministic(rawText) {
  const input = String(rawText || "").trim();
  if (!input) {
    return {
      cleanedName: "Unknown Part",
      partKey: {
        category: "General",
        code: "",
        dimensions: "",
        variant: "",
        brand: "Generic",
      },
      confidence: 0.3,
    };
  }

  const brand = detectBrand(input);

  for (const rule of CATEGORY_RULES) {
    if (!rule.test.test(input)) continue;

    const codeMatch = input.match(rule.codeRegex);
    const variantMatch = input.match(rule.variantRegex);
    const code = codeMatch ? codeMatch[1].toUpperCase().replace(/\s+/g, "").replace(/[*x]/gi, "×") : "";
    const variant = variantMatch ? variantMatch[1].toUpperCase() : "";

    const parts = [brand !== "Generic" ? brand : null, code || null, rule.category, variant ? `(${variant})` : null]
      .filter(Boolean);

    return {
      cleanedName: parts.length >= 2 ? parts.join(" ") : input,
      partKey: {
        category: rule.category,
        code,
        dimensions: rule.category === "Oil Seal" && code ? `${code} mm` : "",
        variant,
        brand,
      },
      confidence: code ? 0.85 : 0.65,
    };
  }

  return {
    cleanedName: input,
    partKey: {
      category: "General",
      code: "",
      dimensions: "",
      variant: "",
      brand,
    },
    confidence: 0.5,
  };
}
