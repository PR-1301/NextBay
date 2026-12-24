import crypto from "node:crypto";
import { env } from "../config/env.js";

/**
 * Private document storage on Supabase Storage (REST API, service role key).
 * Optional: when SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set, nothing is stored
 * and callers carry on without a document.
 */

export function isStorageConfigured() {
  return Boolean(env.supabaseUrl && env.supabaseServiceKey && env.supabaseBucket);
}

function authHeaders(extra = {}) {
  return {
    apikey: env.supabaseServiceKey,
    Authorization: `Bearer ${env.supabaseServiceKey}`,
    ...extra,
  };
}

const EXTENSIONS = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

/** Stores a document in the private bucket and returns its object path. */
export async function uploadDocument({ unitId, buffer, mimeType }, fetchFn = fetch) {
  if (!isStorageConfigured()) return null;
  const ext = EXTENSIONS[mimeType] || "bin";
  const objectPath = `${unitId}/${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;

  const res = await fetchFn(
    `${env.supabaseUrl}/storage/v1/object/${encodeURIComponent(env.supabaseBucket)}/${objectPath}`,
    {
      method: "POST",
      headers: authHeaders({ "Content-Type": mimeType, "x-upsert": "false" }),
      body: buffer,
    }
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Document storage failed (${res.status}) ${detail.slice(0, 200)}`);
  }
  return objectPath;
}

/** Short-lived link an admin can open to view a stored document. */
export async function createDocumentLink(objectPath, expiresInSeconds = 300, fetchFn = fetch) {
  if (!isStorageConfigured() || !objectPath) return null;
  const res = await fetchFn(
    `${env.supabaseUrl}/storage/v1/object/sign/${encodeURIComponent(env.supabaseBucket)}/${objectPath}`,
    {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ expiresIn: expiresInSeconds }),
    }
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Could not create document link (${res.status}) ${detail.slice(0, 200)}`);
  }
  const data = await res.json();
  const signed = data.signedURL || data.signedUrl;
  if (!signed) throw new Error("Storage did not return a signed link");
  if (/^https?:\/\//i.test(signed)) return signed;
  // Storage returns a path such as /object/sign/<bucket>/<file>?token=...
  const withPrefix = signed.startsWith("/storage/v1") ? signed : `/storage/v1${signed.startsWith("/") ? "" : "/"}${signed}`;
  return `${env.supabaseUrl}${withPrefix}`;
}

/** File type from the first bytes, so a renamed .exe cannot pass as a PDF. */
export function sniffDocumentType(buffer) {
  if (!buffer || buffer.length < 4) return null;
  if (buffer.subarray(0, 4).toString("latin1") === "%PDF") return "application/pdf";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer[0] === 0x89 && buffer.subarray(1, 4).toString("latin1") === "PNG") return "image/png";
  return null;
}
