/** The matcher this project used before the rules in src/services/compatibility.js. Kept only to measure against. */

function compact(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function baseCode(code, category) {
  const c = compact(code);
  if (category === "bearing") return c.replace(/(2rs1?|zz|2z|rs|z)$/, "");
  return c;
}

/** Seal / shield type of a bearing, or "" when the text does not say. */
function bearingVariant(...texts) {
  const t = texts.map((x) => String(x || "").toLowerCase()).join(" ");
  if (/(2rs|\brs\b|\d\s*rs\b|sealed|rubber)/.test(t)) return "sealed";
  if (/(zz|2z|\bz\b|\dz\b|shield)/.test(t)) return "shielded";
  if (/\bopen\b/.test(t)) return "open";
  return "";
}

export function classifyMatchTier(targetKey, candidate, rawQuery = "") {
  const tCatRaw = String(targetKey.category || "").toLowerCase();
  const tCat = tCatRaw === "general" ? "" : compact(tCatRaw);
  const cCatRaw = String(candidate.category || "").toLowerCase();
  const cCat = cCatRaw === "general" ? "" : compact(cCatRaw);

  // A valve is never a belt, whatever their codes look like.
  if (tCat && cCat && tCat !== cCat) return null;

  const category = tCat || cCat;
  const tCode = baseCode(targetKey.code, category);
  const cCode = baseCode(candidate.part_code, category);

  if (tCode && cCode) {
    if (tCode !== cCode) return null;
    if (category === "bearing") {
      const tVar = bearingVariant(targetKey.variant, targetKey.code, rawQuery);
      const cVar = bearingVariant(candidate.variant, candidate.part_code, candidate.cleaned_name);
      if (tVar && cVar && tVar !== cVar) return { tier: 3, tierLabel: "Substitute" };
    }
    const tBrand = String(targetKey.brand || "").toLowerCase();
    const cBrand = String(candidate.brand || "").toLowerCase();
    if (!tBrand || tBrand === "generic" || cBrand === tBrand) return { tier: 1, tierLabel: "Exact" };
    return { tier: 2, tierLabel: "Equivalent" };
  }

  // No usable code in the query: offer same-category stock as a substitute.
  if (!tCode && tCat && tCat === cCat) return { tier: 3, tierLabel: "Substitute" };

  // Uncategorised query: every meaningful word must appear in the listed part.
  if (!tCode && !tCat) {
    const words = String(rawQuery || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
    const hay = `${candidate.cleaned_name || ""} ${candidate.raw_text || ""}`.toLowerCase();
    if (words.length > 0 && words.every((w) => hay.includes(w))) return { tier: 3, tierLabel: "Substitute" };
  }
  return null;
}

