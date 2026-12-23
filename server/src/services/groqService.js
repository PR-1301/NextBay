import { env } from "../config/env.js";
import { normalizePartDeterministic } from "./partNormalizer.js";

const GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";

class GroqError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
    this.expose = true; // these messages are written for the user and safe to show
  }
}

async function callGroq(body, timeoutMs = 30_000) {
  if (!env.groqApiKey) {
    throw new GroqError("Photo and text reading is not set up on this server. Type the part instead.", 503);
  }

  let response;
  try {
    response = await fetch(GROQ_CHAT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.groqApiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const slow = err?.name === "TimeoutError";
    throw new GroqError(slow ? "Reading took too long. Please try again or type the part." : "The reading service could not be reached. Please try again.", 504);
  }

  if (response.status === 429) {
    throw new GroqError("Too many readings at once. Please try again in a few seconds.", 429);
  }

  if (!response.ok) {
    // The provider's own text goes to the server log only.
    const errText = await response.text().catch(() => "");
    console.warn(`[groq] ${response.status}: ${errText.slice(0, 500)}`);
    throw new GroqError("The reading service had a problem. Please try again or type the part.", 502);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new GroqError("Nothing could be read. Please try again.", 502);
  }

  try {
    return JSON.parse(content);
  } catch {
    throw new GroqError("The reading could not be understood. Please try again.", 502);
  }
}

/** One text question, JSON answer. */
export function groqJson({ system, user, timeoutMs }) {
  return callGroq(
    {
      model: env.groqTextModel,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: String(user).slice(0, 500) },
      ],
    },
    timeoutMs
  );
}

/** Reads the marking on one part (label, nameplate, stamped number). Not for registers: that is scanRegisterImage. */
export async function readPartPhoto({ base64, mimeType = "image/jpeg" }) {
  const prompt = `The photo shows ONE spare part or its label, box or nameplate. Copy the markings you can actually read.
Return ONLY JSON: {"marking":"the part number and ratings exactly as printed, on one line","maker":"brand if printed, else empty","kind":"bearing | belt | contactor | oil seal | sensor | valve | relay | circuit breaker | chain | other","unreadable":false}
Do not complete a number that is partly hidden and do not guess from the shape. If no marking is readable, set "unreadable" to true and "marking" to "".`;
  const parsed = await callGroq({
    model: env.groqVisionModel,
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } },
        ],
      },
    ],
  });
  const marking = String(parsed?.marking || "").replace(/\s+/g, " ").trim().slice(0, 150);
  if (parsed?.unreadable || !marking) return { text: "" };
  const maker = String(parsed?.maker || "").trim().slice(0, 30);
  const kind = String(parsed?.kind || "").trim().toLowerCase();
  const extra = [
    maker && !marking.toLowerCase().includes(maker.toLowerCase()) ? maker : "",
    kind && kind !== "other" && !marking.toLowerCase().includes(kind) ? kind : "",
  ].filter(Boolean);
  return { text: [extra[0], marking, extra[1]].filter(Boolean).join(" ") };
}

function sanitizeRow(row) {
  const rawText = String(row?.rawText || row?.cleanedName || "").trim();
  const fallback = normalizePartDeterministic(rawText);
  const pk = row?.partKey || {};

  const confidence =
    typeof row?.confidence === "number"
      ? Math.min(1, Math.max(0, row.confidence))
      : fallback.confidence;

  return {
    rawText: rawText || fallback.cleanedName,
    cleanedName: String(row?.cleanedName || fallback.cleanedName).trim(),
    partKey: {
      category: String(pk.category || fallback.partKey.category || "General").trim(),
      code: String(pk.code || fallback.partKey.code || "").trim(),
      dimensions: String(pk.dimensions || fallback.partKey.dimensions || "").trim(),
      variant: String(pk.variant || fallback.partKey.variant || "").trim(),
      brand: String(pk.brand || fallback.partKey.brand || "Generic").trim(),
    },
    unit: String(row?.unit || "pcs").trim() || "pcs",
    confidence,
  };
}

export async function scanRegisterImage({ base64, mimeType = "image/jpeg" }) {
  const dataUrl = base64.startsWith("data:") ? base64 : `data:${mimeType};base64,${base64}`;

  const prompt = `You are an industrial spare-parts inventory digitizer for Indian factories (bearings, V-belts, contactors, oil seals, sensors, valves).
Ignore all quantity / count / balance columns; only identify the parts. Read every line item from this handwritten or printed stock register photo and return ONLY valid JSON with this exact shape:
{
  "rows": [
    {
      "rawText": "exact text written on register",
      "cleanedName": "standardized part name",
      "partKey": {
        "category": "Bearing | V-Belt | Contactor | Oil Seal | Sensor | Valve | General",
        "code": "part code e.g. 6205 or B-56",
        "dimensions": "e.g. 25 x 52 x 15 mm or empty string",
        "variant": "e.g. 2RS or empty string",
        "brand": "e.g. SKF, Fenner, Schneider, or Generic"
      },
      "unit": "pcs | nos | m | set",
      "confidence": 0.92
    }
  ]
}
If a number or code is blurry or ambiguous, give your best reading and set confidence below 0.8.`;

  const parsed = await callGroq({
    model: env.groqVisionModel,
    temperature: 0.1,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ],
  });

  const rawRows = Array.isArray(parsed?.rows) ? parsed.rows : [];
  return rawRows.map(sanitizeRow);
}

/**
 * Reads a business registration document (GST certificate, Udyam certificate, licence).
 * Returns only what is printed on it; the caller compares it with what the company typed.
 */
export async function readRegistrationDocument({ base64, mimeType = "image/jpeg" }) {
  const dataUrl = base64.startsWith("data:") ? base64 : `data:${mimeType};base64,${base64}`;
  const prompt = `You are reading an Indian business registration document (GST registration certificate, Udyam certificate, factory or shop licence).
Return ONLY valid JSON with this exact shape and never guess:
{
  "documentType": "GST certificate | Udyam certificate | Factory licence | Shop licence | Other | Unreadable",
  "legalName": "legal or trade name of the business exactly as printed, or empty string",
  "registrationNumber": "the GSTIN, Udyam number or licence number exactly as printed, or empty string"
}
If the image is not a registration document, use documentType "Other" and leave the other fields empty.`;

  const parsed = await callGroq({
    model: env.groqVisionModel,
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ],
  });

  return {
    documentType: String(parsed?.documentType || "").slice(0, 60),
    legalName: String(parsed?.legalName || "").trim().slice(0, 200),
    registrationNumber: String(parsed?.registrationNumber || "").trim().slice(0, 60),
  };
}

export async function normalizePartsBatch(rawStrings) {
  if (!Array.isArray(rawStrings) || rawStrings.length === 0) return [];

  if (!env.groqApiKey) {
    return rawStrings.map((s) => normalizePartDeterministic(s));
  }

  try {
    const parsed = await callGroq({
      model: env.groqTextModel,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "Normalize messy industrial spare-part descriptions into JSON: { \"items\": [{ \"rawText\", \"cleanedName\", \"partKey\": { \"category\", \"code\", \"dimensions\", \"variant\", \"brand\" }, \"confidence\" }] }.",
        },
        {
          role: "user",
          content: JSON.stringify({ parts: rawStrings }),
        },
      ],
    });

    const items = Array.isArray(parsed?.items) ? parsed.items : [];
    if (items.length === rawStrings.length) {
      return items.map((item, idx) =>
        sanitizeRow({ ...item, rawText: item?.rawText || rawStrings[idx] })
      );
    }
  } catch (err) {
    console.warn("[groq] Batch normalization failed, falling back to deterministic:", err.message);
  }

  return rawStrings.map((s) => normalizePartDeterministic(s));
}
