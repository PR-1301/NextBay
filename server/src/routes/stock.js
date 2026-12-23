import crypto from "node:crypto";
import { parse as parseCsv } from "csv-parse/sync";
import express from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import { pool, query } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { normalizePartsBatch, scanRegisterImage } from "../services/groqService.js";
import { cleanText } from "../services/input.js";
import { normalizePartDeterministic } from "../services/partNormalizer.js";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

router.use(requireAuth);

const SCAN_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMPORT_ROWS = 500;

function formatStockRow(row) {
  return {
    id: row.id,
    unitId: row.unit_id,
    rawText: row.raw_text,
    cleanedName: row.cleaned_name,
    partKey: {
      category: row.category || "General",
      code: row.part_code || "",
      dimensions: row.dimensions || "",
      variant: row.variant || "",
      brand: row.brand || "Generic",
    },
    unit: row.unit_measure,
    shared: row.shared,
    updatedAt: row.updated_at,
  };
}

function pickField(record, candidates) {
  for (const key of Object.keys(record)) {
    const norm = key.trim().toLowerCase();
    if (candidates.includes(norm)) return record[key];
  }
  return undefined;
}

export function parseSpreadsheetBuffer(buffer, originalName = "") {
  const lower = originalName.toLowerCase();
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    const wb = XLSX.read(buffer, { type: "buffer" });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) return [];
    return XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: "" });
  }
  return parseCsv(buffer.toString("utf8"), {
    bom: true,
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });
}

// GET /api/stock?q=...
router.get("/", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    const params = [req.auth.unitId];
    let sql = `SELECT * FROM stock_items WHERE unit_id = $1`;

    if (q) {
      params.push(`%${q}%`);
      sql += ` AND (cleaned_name ILIKE $2 OR raw_text ILIKE $2 OR part_code ILIKE $2 OR category ILIKE $2 OR brand ILIKE $2)`;
    }
    sql += ` ORDER BY updated_at DESC, id ASC`;

    const { rows } = await query(sql, params);
    return res.json({ items: rows.map(formatStockRow) });
  } catch (err) {
    return next(err);
  }
});

// GET /api/stock/catalog — every part other units are sharing, for search suggestions.
// Deliberately names and codes only: no owner, no counts of pieces.
router.get("/catalog", async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT MIN(cleaned_name) AS name,
              MIN(category) AS category,
              MIN(part_code) AS code,
              MIN(brand) AS brand,
              MIN(dimensions) AS dimensions,
              MIN(variant) AS variant,
              COUNT(DISTINCT unit_id)::int AS units
       FROM stock_items si
       JOIN units un ON un.id = si.unit_id AND un.approval_status = 'approved'
        AND un.sandbox_id IS NOT DISTINCT FROM (SELECT sandbox_id FROM units WHERE id = $1)
       WHERE si.shared = TRUE AND si.unit_id <> $1
       GROUP BY LOWER(TRIM(cleaned_name))
       ORDER BY units DESC, name ASC
       LIMIT 3000`,
      [req.auth.unitId]
    );
    return res.json({ items: rows });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/stock/share-all
router.patch("/share-all", async (req, res, next) => {
  try {
    const shared = Boolean(req.body?.shared);
    const { rows } = await query(
      `UPDATE stock_items
       SET shared = $1, updated_at = NOW()
       WHERE unit_id = $2
       RETURNING *`,
      [shared, req.auth.unitId]
    );
    return res.json({ items: rows.map(formatStockRow) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/stock/scan — Groq Vision OCR for paper register photos
router.post("/scan", upload.single("file"), async (req, res, next) => {
  try {
    let base64 = req.body?.imageBase64;
    let mimeType = req.body?.mimeType || "image/jpeg";

    if (req.file) {
      base64 = req.file.buffer.toString("base64");
      mimeType = req.file.mimetype || "image/jpeg";
    }

    if (!base64 || typeof base64 !== "string") {
      return res.status(400).json({ error: "Provide an image file or imageBase64" });
    }
    if (!SCAN_MIME_TYPES.includes(mimeType)) {
      return res.status(415).json({ error: "The register photo must be a JPG, PNG or WebP image" });
    }

    const rows = await scanRegisterImage({ base64, mimeType });
    const lowConfidenceCount = rows.filter((r) => r.confidence < 0.8).length;

    return res.json({ rows, lowConfidenceCount });
  } catch (err) {
    return next(err);
  }
});

// POST /api/stock/import — deterministic CSV/XLSX parse + batch normalization
router.post("/import", upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file && !req.body?.csvText) {
      return res.status(400).json({ error: "Provide a .csv/.xlsx file or csvText" });
    }
    let records = [];
    try {
      records = req.file
        ? parseSpreadsheetBuffer(req.file.buffer, req.file.originalname)
        : parseCsv(String(req.body.csvText), { bom: true, columns: true, skip_empty_lines: true, trim: true });
    } catch {
      // The file is at fault, not the server: say so.
      return res.status(400).json({ error: "The file could not be read. Check that it is a valid CSV or Excel file." });
    }

    if (records.length === 0) {
      return res.json({ rows: [], lowConfidenceCount: 0 });
    }
    if (records.length > MAX_IMPORT_ROWS) {
      return res.status(413).json({ error: `Import at most ${MAX_IMPORT_ROWS} rows at a time. Split the file and try again.` });
    }

    const extracted = records
      .map((rec) => {
        const rawText = String(
          pickField(rec, ["part", "part name", "part_name", "description", "item", "rawtext", "name"]) ||
            Object.values(rec)[0] ||
            ""
        ).trim();
        const unitRaw = pickField(rec, ["unit", "uom", "measure"]);
        return {
          rawText,
          unit: String(unitRaw || "pcs").trim() || "pcs",
        };
      })
      .filter((r) => r.rawText);

    const normalized = await normalizePartsBatch(extracted.map((r) => r.rawText));

    const rows = extracted.map((item, idx) => ({
      rawText: item.rawText,
      cleanedName: normalized[idx]?.cleanedName || item.rawText,
      partKey: normalized[idx]?.partKey || {
        category: "General",
        code: "",
        dimensions: "",
        variant: "",
        brand: "Generic",
      },
      unit: item.unit,
      confidence: normalized[idx]?.confidence ?? 0.7,
    }));

    const lowConfidenceCount = rows.filter((r) => r.confidence < 0.8).length;
    return res.json({ rows, lowConfidenceCount });
  } catch (err) {
    return next(err);
  }
});

// POST /api/stock — create single item or bulk commit reviewed rows
router.post("/", async (req, res, next) => {
  const inputItems = Array.isArray(req.body?.items) ? req.body.items : [req.body];
  if (inputItems.length === 0 || !inputItems[0]) {
    return res.status(400).json({ error: "Provide item fields or items array" });
  }
  if (inputItems.length > 500) {
    return res.status(400).json({ error: "Add at most 500 items at a time" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const inserted = [];

    for (const item of inputItems) {
      const rawText = cleanText(item?.rawText, 200) || cleanText(item?.cleanedName, 200);
      if (!rawText) continue;

      const norm = item?.partKey && item?.cleanedName ? null : normalizePartDeterministic(rawText);
      const pk = item?.partKey || norm.partKey;
      const cleanedName = cleanText(item?.cleanedName, 200) || norm?.cleanedName || rawText;
      const unitMeasure = cleanText(item?.unit, 20) || "pcs";
      const shared = item?.shared !== undefined ? Boolean(item.shared) : true;
      const id = `stk-${crypto.randomUUID().slice(0, 8)}`;

      const { rows } = await client.query(
        `INSERT INTO stock_items
           (id, unit_id, raw_text, cleaned_name, category, part_code, dimensions, variant, brand, unit_measure, shared)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          id,
          req.auth.unitId,
          rawText,
          cleanedName,
          pk.category || "General",
          pk.code || "",
          pk.dimensions || "",
          pk.variant || "",
          pk.brand || "Generic",
          unitMeasure,
          shared,
        ]
      );
      inserted.push(formatStockRow(rows[0]));
    }

    await client.query("COMMIT");
    return res.status(201).json({ items: inserted });
  } catch (err) {
    await client.query("ROLLBACK");
    return next(err);
  } finally {
    client.release();
  }
});

// PATCH /api/stock/:id
router.patch("/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { rows: existing } = await query(
      `SELECT * FROM stock_items WHERE id = $1 AND unit_id = $2`,
      [id, req.auth.unitId]
    );
    if (existing.length === 0) {
      return res.status(404).json({ error: "Stock item not found" });
    }

    const cur = existing[0];
    const pk = req.body?.partKey && typeof req.body.partKey === "object" ? req.body.partKey : {};
    const field = (value, fallback, max) => (typeof value === "string" ? value.trim().slice(0, max) : fallback);
    const shared = req.body?.shared !== undefined ? Boolean(req.body.shared) : cur.shared;

    const { rows } = await query(
      `UPDATE stock_items
       SET raw_text = $1,
           cleaned_name = $2,
           category = $3,
           part_code = $4,
           dimensions = $5,
           variant = $6,
           brand = $7,
           unit_measure = $8,
           shared = $9,
           updated_at = NOW()
       WHERE id = $10 AND unit_id = $11
       RETURNING *`,
      [
        field(req.body?.rawText, cur.raw_text, 200) || cur.raw_text,
        field(req.body?.cleanedName, cur.cleaned_name, 200) || cur.cleaned_name,
        field(pk.category, cur.category, 60),
        field(pk.code, cur.part_code, 60),
        field(pk.dimensions, cur.dimensions, 60),
        field(pk.variant, cur.variant, 60),
        field(pk.brand, cur.brand, 60),
        field(req.body?.unit, cur.unit_measure, 20) || cur.unit_measure,
        shared,
        id,
        req.auth.unitId,
      ]
    );

    return res.json({ item: formatStockRow(rows[0]) });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/stock/:id
router.delete("/:id", async (req, res, next) => {
  try {
    const { rowCount } = await query(
      `DELETE FROM stock_items WHERE id = $1 AND unit_id = $2`,
      [req.params.id, req.auth.unitId]
    );
    if (rowCount === 0) {
      return res.status(404).json({ error: "Stock item not found" });
    }
    return res.json({ deleted: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
