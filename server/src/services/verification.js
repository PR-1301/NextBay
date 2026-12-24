import { query } from "../db/pool.js";
import { env } from "../config/env.js";
import { readRegistrationDocument } from "./groqService.js";
import { runAutoChecks } from "./registration.js";
import { sniffDocumentType, uploadDocument } from "./storage.js";

export const REAPPLY_WAIT_DAYS = 7;
export const MAX_REAPPLICATIONS = 1;
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

export class VerificationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function reapplyState(row, now = new Date()) {
  const denied = row.approval_status === "denied";
  const count = Number(row.reapply_count || 0);
  const finalDenial = denied && count >= MAX_REAPPLICATIONS;
  const after = row.reapply_after ? new Date(row.reapply_after) : null;
  const canReapply = denied && !finalDenial && Boolean(after) && now >= after;
  return { canReapply, finalDenial };
}

/** What a company is allowed to see about its own approval. */
export function approvalView(row, now = new Date()) {
  const { canReapply, finalDenial } = reapplyState(row, now);
  return {
    approvalStatus: row.approval_status,
    decisionReason: row.approval_status === "denied" ? row.decision_reason || null : null,
    reapplyAfter: row.approval_status === "denied" && !finalDenial ? row.reapply_after || null : null,
    canReapply,
    finalDenial,
    hasDocument: Boolean(row.doc_path) || Boolean(row.auto_checks?.documentUploaded),
    regType: row.reg_type || null,
    regNumber: row.reg_number || null,
    email: row.email || null,
    addressLine: row.address_line || null,
    city: row.city || null,
    state: row.state || null,
    pincode: row.pincode || null,
  };
}

/**
 * Validates, stores and (for images) reads an uploaded registration document.
 * Storage and reading are both optional; a failure of either never blocks the upload.
 */
export async function processDocumentUpload(unitId, file) {
  if (!file?.buffer?.length) throw new VerificationError("Please choose a document to upload.");
  if (file.buffer.length > MAX_DOCUMENT_BYTES) throw new VerificationError("The document must be 5 MB or smaller.", 413);

  const mimeType = sniffDocumentType(file.buffer);
  if (!mimeType) throw new VerificationError("Only PDF, JPG or PNG documents are accepted.", 415);

  let docPath = null;
  try {
    docPath = await uploadDocument({ unitId, buffer: file.buffer, mimeType });
  } catch (err) {
    console.warn(`[verification] document storage failed for ${unitId}: ${err.message}`);
  }

  let extracted = null;
  if (mimeType.startsWith("image/") && env.groqApiKey) {
    try {
      extracted = await readRegistrationDocument({ base64: file.buffer.toString("base64"), mimeType });
    } catch (err) {
      console.warn(`[verification] document reading failed for ${unitId}: ${err.message}`);
    }
  }
  return { docPath, extracted, mimeType, fileName: String(file.originalname || "document").slice(0, 120) };
}

/** Re-runs the checklist for a unit and saves it. Pass `upload` right after a new document. */
export async function refreshChecks(unitId, { upload = null } = {}, queryFn = query) {
  const { rows } = await queryFn(
    `SELECT id, company_name, email, phone, reg_type, reg_number, doc_path, auto_checks, address_check FROM units WHERE id = $1`,
    [unitId]
  );
  const unit = rows[0];
  if (!unit) return null;

  const previous = unit.auto_checks || {};
  const documentUploaded = upload ? true : Boolean(previous.documentUploaded || unit.doc_path);
  const document = upload ? upload.extracted : previous.document || null;

  const result = await runAutoChecks(
    {
      unitId,
      companyName: unit.company_name,
      regType: unit.reg_type,
      regNumber: unit.reg_number,
      email: unit.email,
      phone: unit.phone,
      addressCheck: unit.address_check || null,
      document,
      hasDocument: documentUploaded,
    },
    queryFn
  );
  const saved = {
    ...result,
    documentUploaded,
    documentName: upload ? upload.fileName : previous.documentName || null,
    documentStored: upload ? Boolean(upload.docPath) : Boolean(unit.doc_path),
  };

  if (upload?.docPath) {
    await queryFn(`UPDATE units SET auto_checks = $2::jsonb, doc_path = $3 WHERE id = $1`, [unitId, JSON.stringify(saved), upload.docPath]);
  } else {
    await queryFn(`UPDATE units SET auto_checks = $2::jsonb WHERE id = $1`, [unitId, JSON.stringify(saved)]);
  }
  return saved;
}

export async function logVerification(unitId, action, actor, reason = null, queryFn = query) {
  await queryFn(`INSERT INTO verification_log (unit_id, action, actor, reason) VALUES ($1, $2, $3, $4)`, [unitId, action, actor, reason]);
}
