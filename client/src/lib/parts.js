import { fmt } from "./format";

export const TIER_COLORS = { Exact: "#51BD83", Equivalent: "#55B9EF", Substitute: "#A69AE8", "Check first": "#f59e0b" };

/** One plain sentence for one line of a match explanation, for the buyer or for the supplier. */
export function reasonText(r, u, forSupplier = false) {
  const name = u.attrs[r.attr] || r.attr;
  const unit = r.attr === "amps" ? " A" : "";
  if (r.result === "match") return `${name}: ${r.have}${unit} (${u.same})`;
  const say = forSupplier ? u.supplierSide : u;
  const line = r.want == null ? (r.have == null ? say.bothUnknown : say.needUnknown) : r.have == null ? say.haveUnknown : say.needHave;
  return `${name}: ${fmt(line, { want: `${r.want}${unit}`, have: `${r.have}${unit}` })}`;
}

/** What NextBay understood, on one line. */
export function identityText(identity) {
  if (!identity) return "";
  const attrs = Object.entries(identity.attrs || {})
    .filter(([k, v]) => !["type", "nonStandard", "coilSupply"].includes(k) && v !== "" && v !== null)
    .map(([k, v]) => {
      if (k === "amps") return `${v} A`;
      if (k === "coilVolts") return `${v} V${identity.attrs.coilSupply ? ` ${identity.attrs.coilSupply.toUpperCase()}` : ""}`;
      return String(v);
    });
  return [identity.category !== "General" ? identity.category : null, identity.code, identity.brand, ...attrs].filter(Boolean).join(" · ");
}

export function replyText(h, u) {
  return h.rank?.alertsSeen > 0 ? fmt(u.replyKnown, { n: h.rank.replyMin, k: h.rank.alertsSeen }) : u.replyNew;
}

/** Where to order the part new. Opens only when the person clicks. */
export function buyLinks(text) {
  const q = encodeURIComponent(text);
  return [
    { site: "IndiaMART", url: `https://dir.indiamart.com/search.mp?ss=${q}` },
    { site: "Google", url: `https://www.google.com/search?q=${q}+buy+India` },
  ];
}
