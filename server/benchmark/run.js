import { pathToFileURL } from "node:url";
import { compareParts, identifyRequest, identifyStock, TIERS } from "../src/services/compatibility.js";
import { normalizePartDeterministic } from "../src/services/partNormalizer.js";
import { PAIRS } from "./cases.js";
import { classifyMatchTier as previousTier } from "./previousMatcher.js";
import { normalizePartDeterministic as previousNormalize } from "./previousNormalizer.js";

const LABEL = { 1: "exact", 2: "equivalent", 3: "substitute", 4: "check" };
const FITS = new Set(["exact", "equivalent", "substitute"]);

function row(normalize, text) {
  const { cleanedName, partKey: k } = normalize(text);
  return { raw_text: text, cleaned_name: cleanedName, category: k.category, part_code: k.code, dimensions: k.dimensions, variant: k.variant, brand: k.brand };
}

export const METHODS = {
  /** Every word of the request must appear in the listing. It has no idea of fit, so a hit is shown as a plain match. */
  "Plain text search": ({ want, have }) => {
    const hay = have.toLowerCase();
    return want.toLowerCase().split(/\s+/).every((w) => hay.includes(w)) ? "exact" : "no";
  },
  "Previous NextBay matcher": ({ want, have }) => {
    const m = previousTier(previousNormalize(want).partKey, row(previousNormalize, have), want);
    return m ? LABEL[m.tier] : "no";
  },
  "NextBay now": ({ want, have }) => {
    const w = identifyRequest(want, normalizePartDeterministic(want).partKey);
    const h = identifyStock(row(normalizePartDeterministic, have));
    const r = compareParts(w.identity, h.identity, { wantText: w.text, haveText: h.text });
    return r.fits ? LABEL[r.tier] : "no";
  },
};

export function score(method) {
  const results = PAIRS.map((p) => ({ ...p, got: method(p) }));
  const count = (list, test) => ({ n: list.filter(test).length, of: list.length });
  const claimedSure = results.filter((r) => r.got === "exact" || r.got === "equivalent");
  return {
    results,
    // The dangerous mistake: told "this is the part" when it is not.
    falseExact: count(claimedSure, (r) => r.expected !== "exact" && r.expected !== "equivalent"),
    wrongPartOffered: count(results.filter((r) => r.expected === "no"), (r) => FITS.has(r.got)),
    fittingPartFound: count(results.filter((r) => FITS.has(r.expected)), (r) => FITS.has(r.got)),
    sameLabel: count(results, (r) => r.got === r.expected),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pct = ({ n, of }) => `${n} of ${of} (${of ? Math.round((n / of) * 100) : 0}%)`;
  console.log(`${PAIRS.length} labelled pairs, written by the team. Not field data.\n`);
  for (const [name, method] of Object.entries(METHODS)) {
    const s = score(method);
    console.log(name);
    console.log(`  Wrongly called ${TIERS[1]} or ${TIERS[2]}   ${pct(s.falseExact)}`);
    console.log(`  Wrong part offered as usable     ${pct(s.wrongPartOffered)}`);
    console.log(`  Fitting part found               ${pct(s.fittingPartFound)}`);
    console.log(`  Same label as the team           ${pct(s.sameLabel)}\n`);
  }
  const misses = score(METHODS["NextBay now"]).results.filter((r) => r.got !== r.expected);
  if (misses.length) console.log("Where NextBay now disagrees with the team's label:");
  for (const m of misses) console.log(`  "${m.want}" vs "${m.have}": expected ${m.expected}, got ${m.got}`);
}
