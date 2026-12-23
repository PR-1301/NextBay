import { groqJson } from "./groqService.js";
import { identifyPart, tidy } from "./partIdentity.js";

/**
 * AI help for text the rules cannot read, such as "bearing for the 25 mm shaft, rubber both sides".
 * The AI only points at words. A value is kept only if the words it points at are really in the text
 * and every digit of the value is in those words. Whether a part fits is never the AI's decision.
 */

const FIELDS = {
  category: ["Bearing", "V-Belt", "Contactor", "Oil Seal", "Sensor", "Valve", "Relay", "Circuit Breaker", "Chain"],
  seal: ["sealed both sides", "shielded both sides", "open"],
  coilSupply: ["ac", "dc"],
  coilVolts: "number",
  amps: "number",
  output: ["PNP", "NPN"],
  contact: ["NO", "NC"],
  thread: ["M5", "M8", "M12", "M18", "M30"],
  function: ["2/2", "3/2", "4/2", "4/3", "5/2", "5/3"],
  material: ["NBR", "FKM (Viton)", "Silicone", "PTFE", "HNBR"],
  code: "text",
};

const PROMPT = `You read one spare-part description from an Indian factory. It may be in Hindi, Marathi, English or a mix.
Return ONLY JSON: {"fields":[{"name":"category","value":"Bearing","quote":"the exact words from the text that say this"}]}
Allowed names and values:
${Object.entries(FIELDS).map(([k, v]) => `- ${k}: ${Array.isArray(v) ? v.join(" | ") : v === "number" ? "a number" : "the maker's part number, copied exactly"}`).join("\n")}
Leave a field out unless the text states it. Never infer a value from what is usual. "quote" must be copied from the text.`;

/** Exported for tests: keeps only what the text supports. */
export function acceptFields(text, fields) {
  const source = tidy(text);
  const accepted = {};
  for (const f of Array.isArray(fields) ? fields : []) {
    const rule = FIELDS[f?.name];
    const quote = tidy(f?.quote || "").trim();
    if (!rule || !quote || !source.includes(quote)) continue;
    let value = f.value;
    if (rule === "number") {
      value = Number(value);
      if (!Number.isFinite(value) || value <= 0) continue;
    } else if (Array.isArray(rule)) {
      value = rule.find((v) => v.toLowerCase() === String(value).toLowerCase());
      if (!value) continue;
    } else {
      value = String(value || "").trim().slice(0, 40);
      if (!value) continue;
    }
    // Digits must be in the quoted words. A sealing word such as "2RS" is a name, so it is exempt.
    const digits = f.name === "seal" ? [] : String(value).match(/\d+/g) || [];
    if (!digits.every((d) => quote.includes(d))) continue;
    accepted[f.name] = value;
  }
  const { category, code, ...attrs } = accepted;
  return { category, code, attrs };
}

/** @returns a part key with the AI's accepted fields, or null when it adds nothing or is unavailable. */
export async function readPartWithAi(text, ask = groqJson) {
  const known = identifyPart(text);
  if (known.category !== "General" && (known.code || Object.keys(known.attrs).length > 1)) return null;
  let answer;
  try {
    answer = await ask({ system: PROMPT, user: text, timeoutMs: 6000 });
  } catch (err) {
    console.warn("[reader] AI unavailable, using rules only:", err.message);
    return null;
  }
  const { category, code, attrs } = acceptFields(text, answer?.fields);
  if (!category && !code && !Object.keys(attrs).length) return null;
  return { category: known.category !== "General" ? known.category : category || "General", code: code || "", attrs, readBy: "ai" };
}
