import { MNX_AMPS, SIEMENS_AMPS, SIEMENS_COIL, TESYS_AMPS, TESYS_COIL } from "./partFacts.js";

/**
 * Reads what a part *is* from messy text: category, part number, maker, and the attributes that
 * decide whether it fits. It never fills a gap: what the text does not say stays undefined.
 */

const BRANDS = [
  [/\bskf\b/, "SKF"], [/\bfag\b/, "FAG"], [/\bntn\b/, "NTN"], [/\bnsk\b/, "NSK"], [/\bnbc\b/, "NBC"],
  [/\bkoyo\b/, "KOYO"], [/\btimken\b/, "Timken"], [/\bnachi\b/, "NACHI"], [/\bzkl\b/, "ZKL"], [/\burb\b/, "URB"],
  [/\bfenner\b/, "Fenner"], [/\bgates\b/, "Gates"], [/\bpix\b/, "Pix"], [/\bmitsuboshi\b/, "Mitsuboshi"], [/\bcontitech\b/, "ContiTech"],
  [/\bschneider\b|\btesys\b|\btelemecanique\b/, "Schneider"], [/\bsiemens\b|\bsirius\b/, "Siemens"],
  [/\bl\s*(?:&|and|n)\s*t\b|\blarsen\b/, "L&T"], [/\babb\b/, "ABB"], [/\bhavells\b/, "Havells"], [/\blegrand\b/, "Legrand"], [/\bbch\b/, "BCH"],
  [/\bcfw\b/, "CFW"], [/\bnok\b/, "NOK"], [/\bnational\b/, "National"], [/\bcorteco\b/, "Corteco"], [/\bnak\b/, "NAK"],
  [/\bomron\b/, "Omron"], [/\bsick\b/, "Sick"], [/\bautonics\b/, "Autonics"], [/\bifm\b/, "ifm"], [/\bpepperl\b|\bp\s*\+\s*f\b/, "Pepperl+Fuchs"],
  [/\bfesto\b/, "Festo"], [/\bsmc\b/, "SMC"], [/\brexroth\b/, "Rexroth"], [/\bjanatics\b/, "Janatics"], [/\byuken\b/, "Yuken"],
  [/\bparker\b/, "Parker"], [/\blovejoy\b/, "Lovejoy"], [/\bdiamond\b/, "Diamond"], [/\brolon\b/, "Rolon"],
];
const BEARING_BRANDS = new Set(["SKF", "FAG", "NTN", "NSK", "NBC", "KOYO", "Timken", "NACHI", "ZKL", "URB"]);
const BELT_BRANDS = new Set(["Fenner", "Gates", "Pix", "Mitsuboshi", "ContiTech"]);

const HINDI = [
  [/बेयरिंग|बियरिंग|बेरिंग/g, " bearing "], [/बेल्ट/g, " v-belt "], [/कॉन्टैक्टर|कॉन्टेक्टर|कांटेक्टर/g, " contactor "],
  [/ऑयल\s*सील|तेल\s*सील|सील/g, " oil seal "], [/सेंसर|सेन्सर/g, " sensor "], [/वाल्व|वॉल्व/g, " valve "], [/चेन/g, " chain "],
];

/** Lower-case, one spelling per symbol, and the usual register slips (62O5, "2 RS", "24 V D.C."). */
export function tidy(value) {
  let t = ` ${String(value ?? "").normalize("NFKC").toLowerCase()} `;
  for (const [re, word] of HINDI) t = t.replace(re, word);
  return t
    .replace(/[×✕*]/g, "x")
    .replace(/[–—]/g, "-")
    .replace(/(?<=\d)o(?=\d)/g, "0")
    .replace(/\bd\.\s?c\.?/g, "dc")
    .replace(/\ba\.\s?c\.?/g, "ac")
    .replace(/\bn\.\s?o\.?(?=\W)/g, "no-contact")
    .replace(/\bn\.\s?c\.?(?=\W)/g, "nc-contact")
    .replace(/\b(\d)\s+(rsr|rsh|rs1|rs|z)\b/g, "$1$2")
    .replace(/\bz\s+z\b/g, "zz")
    // "62052rs" is 6205 with 2rs written without a gap.
    .replace(/\b(6[0-4]\d\d)(?=2(?:rs|rz|z|ls))/g, "$1 ")
    .replace(/\s+/g, " ");
}

/** Everything that is not a letter or digit removed, for comparing part numbers. */
export function compactCode(value) {
  return tidy(value).replace(/[^a-z0-9]/g, "").toUpperCase();
}

const CATEGORY_ALIASES = [
  [/^(circuit ?breaker|mcb|mccb)$/, "Circuit Breaker"], [/^(relay|overload relay|overload)$/, "Relay"], [/^contactor$/, "Contactor"],
  [/^(sensor|proximity sensor|switch)$/, "Sensor"], [/^(valve|solenoid valve|solenoid)$/, "Valve"], [/^(oil ?seal|seal|shaft seal)$/, "Oil Seal"],
  [/^(v[- ]?belt|belt)$/, "V-Belt"], [/^(timing ?belt)$/, "Timing Belt"], [/^bearings?$/, "Bearing"], [/^(lubricant|grease)$/, "Lubricant"],
  [/^chain$/, "Chain"], [/^coupling$/, "Coupling"], [/^cylinder$/, "Cylinder"], [/^o[- ]?ring$/, "O-Ring"],
];
export function canonicalCategory(value) {
  const t = String(value || "").trim().toLowerCase();
  if (!t || t === "general") return "General";
  return CATEGORY_ALIASES.find(([re]) => re.test(t))?.[1] || String(value).trim();
}

const DIMS = /(?<![\d.])(\d{1,3}(?:\.\d+)?)\s*x\s*(\d{1,3}(?:\.\d+)?)\s*x\s*(\d{1,3}(?:\.\d+)?)(?![\d.])/;
const SEAL_WORDS = /\boil ?seals?\b|\bshaft ?seals?\b|\brotary seals?\b|\blip seals?\b/;
// Metric rolling bearing numbers. The bare-number form needs no other hint: these series are unmistakable.
const BEARING_SURE = /(?<![\d./x-])(6[0234]\d{2}|16\d{3}|6[89]\d{2}|61[89]\d{2}|30[23]\d{2}|31[13]\d{2}|32[0239]\d{2}|33[012]\d{2}|2[1234][0123]\d{2}|7[0234]\d{2}|5[1234][1234]\d{2})(?=$|[^\d.]|\.\s)/;
const BEARING_PREFIXED = /(?<![a-z0-9])(ucfl|ucfc|ucp|ucf|uct|uc|nup|nu|nj|nf|na|hk|bk)\s*-?\s*(\d{3,4})(?!\d)/;
const BEARING_CONTEXT = /(?<![\d./x])(\d{4,5}|60[789]|62[2-9]|63[0-9]|68[0-9]|69[0-9])(?=$|[^\d.])/;
const BEARING_INCH = /(?<![a-z0-9])((?:lm|hm|jl|jm)\d{5,6}(?:\s*\/\s*(?:lm|hm)?\d{2,6})?)(?![a-z0-9])/;

function detectCategory(t, brand) {
  if (/\bmcbs?\b|\bmccb\b|circuit breaker/.test(t)) return "Circuit Breaker";
  if (/\bgrease\b|\blubricant\b|\blgmt\b/.test(t)) return "Lubricant";
  if (/\boverload\b|\bolr\b|\blrd\s?\d|\bmn\s?2\b/.test(t)) return "Relay";
  if (/\bcontactors?\b|\blc1[- ]?d\s?\d|\b3rt[12]\d{3}|\bmnx\b|\bmnx\d|\baf\d{2}-\d/.test(t)) return "Contactor";
  if (/\bproxi?(?:mity)?\b|\bsensors?\b|photo ?electric|\be2[a-z]{1,2}-|limit switch|\breed switch\b/.test(t)) return "Sensor";
  if (/\bsolenoid\b|\bvalves?\b|(?<![\d/])[2345]\/[23](?![\d/])/.test(t)) return "Valve";
  if (/\btiming ?belt\b|\bhtd\b/.test(t)) return "Timing Belt";
  if (SEAL_WORDS.test(t)) return "Oil Seal";
  if (/\bo-?rings?\b/.test(t)) return "O-Ring";
  if (/\bv[- ]?belts?\b|\bbelts?\b|\b[sx]p[zabc][- ]?\d{3,4}\b/.test(t) || BELT_BRANDS.has(brand)) return "V-Belt";
  if (/\bbrgs?\b|\bbearings?\b|\bpillow ?block\b/.test(t) || BEARING_BRANDS.has(brand)) return "Bearing";
  if (/\bchains?\b/.test(t)) return "Chain";
  if (/\bcouplings?\b/.test(t)) return "Coupling";
  if (/\bcylinders?\b/.test(t)) return "Cylinder";
  if (/\brelays?\b/.test(t)) return "Relay";
  if (BEARING_SURE.test(t) || BEARING_PREFIXED.test(t) || BEARING_INCH.test(t)) return "Bearing";
  if (DIMS.test(t) && !/\bmm\b.*\b(bore|stroke)\b/.test(t)) return "Oil Seal";
  if (/(?<![a-z0-9])[abcd]x?-\d{2,3}(?!\d)/.test(t)) return "V-Belt";
  if (/\bm(?:8|12|18|30)\b/.test(t) && /\b(pnp|npn|inductive)\b/.test(t)) return "Sensor";
  return "General";
}

/** All voltages in the text as { v, supply, coil }. "supply" is undefined when AC or DC is not stated. */
function voltages(t) {
  const out = [];
  const re = /(?:\b(ac|dc)\s*)?(?<![\d.])(\d{2,3})\s*v(?:olts?)?\s*-?\s*(ac|dc)?(?![a-z]*\d)/g;
  for (const m of t.matchAll(re)) {
    const around = t.slice(Math.max(0, m.index - 14), m.index + m[0].length + 14);
    out.push({ v: Number(m[2]), supply: m[3] || m[1], coil: /coil/.test(around) });
  }
  return out;
}

function coilSupply(t) {
  const all = voltages(t);
  let pick = all.filter((x) => x.coil);
  // Without the word "coil", 380 V and above is normally the motor supply, not the coil.
  if (pick.length !== 1) pick = (pick.length ? pick : all).filter((x) => x.v < 380);
  const values = new Set(pick.map((x) => x.v));
  const word = t.match(/\b(ac|dc) coil\b/)?.[1];
  if (values.size !== 1) return { supply: word };
  return { volts: pick[0].v, supply: pick.find((x) => x.supply)?.supply || word };
}

const READERS = {
  Bearing(t, a) {
    const prefixed = t.match(BEARING_PREFIXED);
    const plain = t.match(BEARING_SURE) || t.match(BEARING_CONTEXT);
    const inch = t.match(BEARING_INCH);
    const hit = prefixed || plain || inch;
    if (!hit) return "";
    const code = prefixed ? `${prefixed[1]}${prefixed[2]}`.toUpperCase() : hit[1].replace(/\s+/g, "").toUpperCase();
    const n = code;
    a.type = /^UC/.test(n) ? "insert" : /^N/.test(n) ? "cylindrical roller" : /^(HK|BK)/.test(n) ? "needle"
      : /^(LM|HM|JL|JM)/.test(n) || /^3[0-3]\d{3}$/.test(n) ? "taper roller"
      : /^2[1-4]\d{3}$/.test(n) ? "spherical roller" : /^5[1-4]\d{3}$/.test(n) ? "thrust"
      : /^7\d{3}$/.test(n) ? "angular contact" : /^(6|16)\d+$/.test(n) ? "deep groove" : undefined;

    const s = t.replace(/[\s/_,()|-]+/g, " ");
    const near = `${t.slice(hit.index + hit[0].length, hit.index + hit[0].length + 14)}`.replace(/[\s/_,()|-]+/g, " ");
    const has = (re) => re.test(s) || re.test(` ${near}`);
    // Seal letters may be glued to the number (6205llu) or stand alone (6205 LLU).
    const E = "(?:^|[\\s\\d])";
    const suffix = (list) => has(new RegExp(`${E}(?:${list})(?=$|[\\s]|c[2-5m]|cm)`));
    if (a.type === "deep groove") {
      if (suffix("2rsl|llb|vv|2rz") || /non ?contact seal/.test(s)) a.seal = "low-friction seals";
      else if (suffix("2rs[12fr]?|2rsh2?|2rsr|llu|ddu?|dd|ee|2ls") || /rubber seal|both sides? seal|double seal|\bsealed\b/.test(s)) a.seal = "sealed both sides";
      else if (suffix("2z[rs]?|zz[a-z]?|2zr") || /metal shield|\bshielded\b|double shield/.test(s)) a.seal = "shielded both sides";
      else if (suffix("rs[1hr]?|rsr|lu|du")) a.seal = "sealed one side";
      else if (suffix("z[r]?")) a.seal = "shielded one side";
      else if (/\bopen\b/.test(s)) a.seal = "open";
      if (suffix("2rs2|2rsh2") || /\b(viton|fkm)\b/.test(s)) a.sealMaterial = "FKM";
    }
    const clearance = s.match(/(?:^|[\s\d]|rs[1hr]?|z|llu|ddu?)(c[2345]|cn|cm)(?=$|\s)/)?.[1];
    if (clearance) a.clearance = clearance.toUpperCase();
    if (a.type === "spherical roller" && (/^\s?(?:e1?a?|cck?|ca|cj|m)?\s?k\b/.test(near) || /taper(?:ed)? bore/.test(s))) a.bore = "tapered (K)";
    return code;
  },

  "V-Belt"(t, a) {
    const narrow = t.match(/(?<![a-z0-9])([sx]p[zabc])\s*-?\s*(\d{3,4})(?!\d)/);
    if (narrow) {
      a.construction = narrow[1][0] === "x" ? "cogged" : /cogged|raw edge/.test(t) ? "cogged" : undefined;
      return `S${narrow[1].slice(1)}${narrow[2]}`.toUpperCase();
    }
    const classic = t.match(/(?<![a-z0-9])([abcde])(x)?\s*-?\s*(\d{2,3})(?![\dv.])/);
    if (!classic) return "";
    a.construction = classic[2] || /cogged|raw edge|notched/.test(t) ? "cogged" : /wrapped/.test(t) ? "wrapped" : undefined;
    return `${classic[1]}-${Number(classic[3])}`.toUpperCase();
  },

  Contactor(t, a) {
    let code = "";
    const tesys = t.match(/\blc1[- ]?d\s?(\d{2,3})(a)?(?:3)?([a-z]{1,2}7|[jbcensfgmu][dl])?(?![a-z0-9])/);
    const sirius = t.match(/\b3rt(\d{4})(?:\s?-?\s?(\d)([ab][a-z]\d)\d?)?/);
    const mnx = t.match(/\bmnx[- ]?(\d{1,3})(?!\d)/);
    const abb = t.match(/\baf(\d{2,3})(?:-\d{2}[-\d]*)?/);
    if (tesys) {
      const amps = Number(tesys[1]);
      code = `LC1D${tesys[1]}`;
      a.maker = "Schneider";
      if (TESYS_AMPS.includes(amps)) a.amps = amps;
      const coil = TESYS_COIL[(tesys[3] || "").toUpperCase()];
      if (coil) [a.coilVolts, a.coilSupply] = coil;
    } else if (sirius) {
      code = `3RT${sirius[1]}`;
      a.maker = "Siemens";
      a.amps = SIEMENS_AMPS[sirius[1]];
      const coil = SIEMENS_COIL[(sirius[3] || "").toUpperCase()];
      if (coil) [a.coilVolts, a.coilSupply] = coil;
    } else if (mnx) {
      code = `MNX${Number(mnx[1])}`;
      a.maker = "L&T";
      if (MNX_AMPS.includes(Number(mnx[1]))) a.amps = Number(mnx[1]);
    } else if (abb) {
      code = `AF${abb[1]}`;
      a.maker = "ABB";
    }
    if (a.amps === undefined && !code) {
      const amps = t.match(/(?<![\d.])(\d{1,3})\s*(?:a|amps?)\b/);
      if (amps) a.amps = Number(amps[1]);
    }
    const coil = coilSupply(t);
    if (a.coilVolts === undefined && coil.volts) a.coilVolts = coil.volts;
    if (a.coilSupply === undefined && coil.supply) a.coilSupply = coil.supply;
    const poles = t.match(/\b([234])\s*-?\s*(?:p|poles?)\b/);
    if (poles) a.poles = Number(poles[1]);
    return code;
  },

  Relay(t, a) {
    const range = t.match(/(?<![\d.])(\d{1,3}(?:\.\d+)?)\s*(?:-|to)\s*(\d{1,3}(?:\.\d+)?)\s*a(?:mps?)?\b/);
    if (range) a.range = `${Number(range[1])}-${Number(range[2])} A`;
    const coil = coilSupply(t);
    if (!/overload|\bmn\s?2\b|lrd/.test(t) && coil.volts) [a.coilVolts, a.coilSupply] = [coil.volts, coil.supply];
    const code = t.match(/\b(mn\s?2|lrd\s?\d{2,3}|3ru\d{4}|my[24]n?|ly[24]n?)\b/)?.[1];
    return code ? compactCode(code) : "";
  },

  "Circuit Breaker"(t, a) {
    const curve = t.match(/(?<![a-z0-9])([bcd])[- ]?(\d{1,3})(?!\d)\s*a?\b/);
    const amps = t.match(/(?<![\d.])(\d{1,3})\s*(?:a|amps?)\b/);
    if (curve) [a.curve, a.amps] = [curve[1].toUpperCase(), Number(curve[2])];
    else if (amps) a.amps = Number(amps[1]);
    const word = t.match(/\b([bcd])[- ]curve\b/);
    if (word) a.curve = word[1].toUpperCase();
    const p = t.match(/\b([1234])\s*-?\s*p(?:oles?)?\b/);
    a.poles = p ? Number(p[1]) : /triple|\btp\b|three pole/.test(t) ? 3 : /double|\bdp\b/.test(t) ? 2 : /single|\bsp\b/.test(t) ? 1 : /four|\bfp\b|\btpn\b/.test(t) ? 4 : undefined;
    const ka = t.match(/(\d{1,2}(?:\.\d)?)\s*ka\b/);
    if (ka) a.breaking = `${ka[1]} kA`;
    return "";
  },

  "Oil Seal"(t, a) {
    const dims = t.match(DIMS) || t.match(/(?<![\d.])(\d{1,3})\s*[-/ ]\s*(\d{2,3})\s*[-/ ]\s*(\d{1,2})(?![\d.])/);
    a.material = /\bviton\b|\bfkm\b|\bfpm\b/.test(t) ? "FKM (Viton)" : /\bnbr\b|\bnitrile\b|\bbuna\b/.test(t) ? "NBR"
      : /\bsilicone\b|\bvmq\b/.test(t) ? "Silicone" : /\bptfe\b|\bteflon\b/.test(t) ? "PTFE" : /\bhnbr\b/.test(t) ? "HNBR" : undefined;
    const lip = t.match(/(?<![a-z])(tc|tb|ta|sc|sb|sa)(?![a-z])/)?.[1];
    a.lips = lip ? (lip[0] === "t" ? "double lip" : "single lip") : /double lip|dual lip/.test(t) ? "double lip" : /single lip/.test(t) ? "single lip" : undefined;
    if (/\b(custom|fabricated|sleeve|repair|modified)\b/.test(t)) a.nonStandard = true;
    return dims ? dims.slice(1, 4).map(Number).join("×") : "";
  },

  Sensor(t, a) {
    a.thread = t.match(/\bm(5|8|12|18|30)\b/)?.[0].toUpperCase();
    a.output = t.match(/\b(pnp|npn)\b/)?.[1].toUpperCase();
    const contact = t.match(/\b(?:pnp|npn)[\s/,-]*(no|nc)\b/)?.[1] || t.match(/\b(no|nc)[\s/,-]*(?:pnp|npn|contact|type|output)\b/)?.[1]
      || (/normally open/.test(t) ? "no" : /normally closed/.test(t) ? "nc" : undefined);
    if (contact) a.contact = contact.toUpperCase();
    a.principle = /photo ?electric|\bretro/.test(t) ? "photoelectric" : /capacitive/.test(t) ? "capacitive" : /limit switch/.test(t) ? "limit switch"
      : /magnetic|reed/.test(t) ? "magnetic" : /inductive|\bprox|\be2[eab]-/.test(t) ? "inductive" : undefined;
    const range = t.match(/(?<![\d.x])(\d{1,3}(?:\.\d)?)\s*mm\b/);
    if (range) a.sensingRange = `${Number(range[1])} mm`;
    const v = voltages(t)[0];
    if (v) [a.volts, a.supply] = [v.v, v.supply];
    return modelCode(t);
  },

  Valve(t, a) {
    a.function = t.match(/(?<![\d/])([2345]\/[23])(?![\d/])/)?.[1];
    const coil = coilSupply(t);
    if (coil.volts) a.coilVolts = coil.volts;
    if (coil.supply) a.coilSupply = coil.supply;
    a.port = t.match(/(?<![\d/])(1\/8|1\/4|3\/8|1\/2|3\/4)(?![\d/])/)?.[1];
    a.medium = /hydraulic/.test(t) ? "hydraulic" : /pneumatic|\bair\b/.test(t) ? "pneumatic" : undefined;
    return modelCode(t);
  },

  Chain(t, a) {
    const iso = t.match(/(?<!\d)(\d{2})\s?([ab])(?:\s?-\s?([123]))?(?![a-z0-9])/);
    const ansi = t.match(/\b(?:ansi|asa|rs)\s*-?\s*(\d{2,3})(?:-([123]))?\b/);
    a.strands = Number(iso?.[3] || ansi?.[2]) || (/duplex/.test(t) ? 2 : /triplex/.test(t) ? 3 : /simplex/.test(t) ? 1 : undefined);
    // ISO 606 A-series pitch numbers for the common ANSI sizes.
    const ANSI = { 35: "06C", 40: "08A", 50: "10A", 60: "12A", 80: "16A", 100: "20A" };
    return iso ? `${iso[1]}${iso[2].toUpperCase()}` : ansi ? ANSI[ansi[1]] || "" : "";
  },
};

/** A maker's model number: letters and digits mixed, at least 5 characters, not a plain spec such as M18 or 24VDC. */
function modelCode(t) {
  for (const raw of t.match(/[a-z0-9]+(?:[-/][a-z0-9]+)*/g) || []) {
    const c = raw.replace(/[^a-z0-9]/g, "");
    if (c.length < 5 || !/[a-z]/.test(c) || !/\d/.test(c)) continue;
    if (/^m?\d+(?:x\d+)*(?:mm|vdc|vac|dc|ac|v|a|w|hz|kw|bar|pin|wire|p|m)*$/.test(c)) continue;
    if (/^\d+(?:vdc|vac)$/.test(c) || /^(?:pnp|npn|no|nc|m\d+|\d+mm|\d+vdc|\d+v|dc|ac)+$/.test(c)) continue;
    return c.toUpperCase();
  }
  return "";
}

/** Categories whose number is an international size, so any maker's part of that number has the same dimensions. */
export const STANDARD_SIZES = new Set(["Bearing", "V-Belt", "Oil Seal", "Chain"]);

/**
 * @param {string} text free text: what the person typed, or everything stored about a stock item
 * @param {object} key  optional structured fields { category, code, brand, attrs }
 */
export function identifyPart(text, key = {}) {
  const codeText = String(key?.code || "");
  const t = tidy(`${text || ""} | ${codeText}`);
  let brand = BRANDS.find(([re]) => re.test(t))?.[1] || "";
  if (!brand && key?.brand && key.brand !== "Generic") brand = String(key.brand);

  const given = canonicalCategory(key?.category);
  const category = given !== "General" ? given : detectCategory(t, brand);
  const attrs = {};
  let code = READERS[category]?.(t, attrs) || "";
  if (!code && codeText && !READERS[category]) code = codeText.trim().toUpperCase();
  if (!code && ["Sensor", "Valve", "Relay"].includes(category) && codeText && !/^m\d+$|^\d\/\d$/i.test(codeText)) code = compactCode(codeText);

  // Answers the person gave to "which coil voltage?" and similar questions.
  if (key?.attrs && typeof key.attrs === "object") {
    for (const [name, value] of Object.entries(key.attrs)) {
      if (attrs[name] === undefined && value !== "" && value !== null && value !== undefined) attrs[name] = value;
    }
  }
  for (const name of Object.keys(attrs)) if (attrs[name] === undefined) delete attrs[name];
  if (!brand && attrs.maker) brand = attrs.maker;
  delete attrs.maker;
  return { category, code, brand, attrs };
}
