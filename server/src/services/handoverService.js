import crypto from "node:crypto";
import { env } from "../config/env.js";
import { pool, query } from "../db/pool.js";
import { emitUnitEvent } from "./eventBus.js";
import { graphName, identifyRequest, identifyStock } from "./compatibility.js";
import { classifyMatchTier } from "./matcher.js";
import {
  sendHandoverCompletedNotification,
  sendHandoverVerifiedNotification,
  sendOfferAcceptedToHolder,
  sendPickupCodeToRequester,
} from "./telegramBot.js";

const MAX_WRONG_ATTEMPTS = 3;

/**
 * Rupees saved, only when the company told us how long the part normally takes to arrive and what an
 * hour of downtime costs. Otherwise null: an unknown saving is not zero, and it is not an average.
 */
export function savedRupees({ usualWaitMin, downtimeMin, hourlyCost, solvedByPart = true }) {
  if (!solvedByPart) return 0;
  if (!usualWaitMin || !(Number(hourlyCost) > 0)) return null;
  return Math.round((Math.max(0, usualWaitMin - downtimeMin) / 60) * Number(hourlyCost));
}

export function hashPickupCode(code) {
  return crypto.createHmac("sha256", env.jwtSecret).update(String(code).trim()).digest("hex");
}

function verifyHashMatch(code, storedHash) {
  const candidate = Buffer.from(hashPickupCode(code), "hex");
  const target = Buffer.from(String(storedHash || ""), "hex");
  if (candidate.length !== target.length) return false;
  return crypto.timingSafeEqual(candidate, target);
}

export function generatePickupCode() {
  return String(crypto.randomInt(1000, 10000));
}

export function sanitizeHandover(row) {
  if (!row) return null;
  const { pickup_code_hash: _hidden, ...rest } = row;
  return {
    id: rest.id,
    requestId: rest.request_id,
    winningHolderId: rest.winning_holder_id,
    stockItemId: rest.stock_item_id,
    quantity: rest.quantity,
    terms: rest.terms,
    wrongAttempts: rest.wrong_attempts,
    status: rest.status,
    downtimeMin: rest.downtime_min,
    costSaved: rest.cost_saved,
    verifiedAt: rest.verified_at,
    completedAt: rest.completed_at,
    usualWaitMin: rest.usual_wait_min ?? null,
    partFit: rest.part_fit ?? null,
    createdAt: rest.created_at,
    partName: rest.part_name || rest.raw_query || "Spare Part",
    holderUnit: rest.holder_company_name
      ? {
          id: rest.winning_holder_id,
          companyName: rest.holder_company_name,
          name: rest.holder_unit_name,
          address: rest.holder_address,
          phone: rest.holder_phone,
          lat: rest.holder_lat,
          lng: rest.holder_lng,
        }
      : undefined,
    requesterUnit: rest.requester_company_name
      ? {
          id: rest.requester_unit_id,
          companyName: rest.requester_company_name,
          name: rest.requester_unit_name,
          phone: rest.requester_phone,
        }
      : undefined,
  };
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export async function acceptRequestOffer({
  requestId,
  requesterUnitId,
  alertId = null,
  holderUnitId = null,
  stockId = null,
}) {
  const pickupCode = generatePickupCode();
  const pickupCodeHash = hashPickupCode(pickupCode);

  const client = await pool.connect();
  let result;
  let closedAlerts = [];

  try {
    await client.query("BEGIN");

    const { rows: reqRows } = await client.query(
      `SELECT r.*, u.company_name AS requester_company_name, u.name AS requester_unit_name,
              u.phone AS requester_phone, u.telegram_chat_id AS requester_chat_id
       FROM requests r
       JOIN units u ON u.id = r.requester_unit_id
       WHERE r.id = $1 AND r.requester_unit_id = $2
       FOR UPDATE OF r`,
      [requestId, requesterUnitId]
    );
    if (reqRows.length === 0) {
      throw httpError(404, "Request not found");
    }
    const requestRow = reqRows[0];

    if (requestRow.status === "line_running" || requestRow.status === "cancelled") {
      throw httpError(400, `Cannot accept offer for a ${requestRow.status} request`);
    }

    const { rows: existingHandovers } = await client.query(
      `SELECT id FROM handovers WHERE request_id = $1`,
      [requestId]
    );
    if (existingHandovers.length > 0) {
      throw httpError(409, "A handover already exists for this request");
    }

    if (!["open", "matched"].includes(requestRow.status)) {
      throw httpError(400, `Cannot accept offer for a ${requestRow.status} request`);
    }

    // Only a holder that has actually replied Yes or Partial can be accepted.
    let winningAlert = null;
    if (alertId) {
      const { rows } = await client.query(
        `SELECT * FROM wave_alerts WHERE id = $1 AND request_id = $2 FOR UPDATE`,
        [alertId, requestId]
      );
      if (rows.length === 0) throw httpError(404, "Wave alert not found for this request");
      winningAlert = rows[0];
    } else if (holderUnitId) {
      const { rows } = await client.query(
        `SELECT * FROM wave_alerts
         WHERE request_id = $1 AND holder_unit_id = $2
         ORDER BY CASE status WHEN 'yes' THEN 0 WHEN 'partial' THEN 1 ELSE 2 END, created_at DESC
         LIMIT 1 FOR UPDATE`,
        [requestId, holderUnitId]
      );
      winningAlert = rows[0] || null;
    } else {
      throw httpError(400, "Provide holderUnitId or alertId");
    }

    if (!winningAlert || !["yes", "partial"].includes(winningAlert.status)) {
      throw httpError(409, "This holder has not confirmed availability for the request");
    }
    if (holderUnitId && holderUnitId !== winningAlert.holder_unit_id) {
      throw httpError(400, "holderUnitId does not match the selected alert");
    }

    const winningHolderId = winningAlert.holder_unit_id;
    if (winningHolderId === requesterUnitId) {
      throw httpError(400, "Cannot create a handover with your own unit");
    }

    const { rows: holderRows } = await client.query(
      `SELECT id, company_name, name, unit_type, address, phone, lat, lng, telegram_chat_id, approval_status
       FROM units WHERE id = $1`,
      [winningHolderId]
    );
    if (holderRows.length === 0) {
      throw httpError(404, "Holder unit not found");
    }
    if (holderRows[0].approval_status !== "approved") {
      throw httpError(409, "This company is no longer approved. Choose another offer.");
    }
    const holderUnit = holderRows[0];

    const { rows: candidates } = await client.query(
      `SELECT * FROM stock_items
       WHERE unit_id = $1 AND shared = TRUE
       ORDER BY id
       FOR UPDATE`,
      [winningHolderId]
    );
    const matching = candidates
      .map((row) => ({
        row,
        match: classifyMatchTier(requestRow.normalized_part_key || {}, row, requestRow.raw_query),
      }))
      .filter((c) => c.match)
      .sort((a, b) => a.match.tier - b.match.tier);

    const offered = winningAlert.offered_terms || {};
    const requestedQty = requestRow.quantity || 1;
    // Stock counts are not tracked: the holder checked their shelf before replying.
    let reserveQty = requestedQty;
    if (winningAlert.status === "partial") {
      const offeredQty = Number.parseInt(offered.quantity, 10) || requestedQty;
      reserveQty = Math.max(1, Math.min(requestedQty, offeredQty));
    }

    const stockItem =
      (stockId && matching.find((c) => c.row.id === stockId)?.row) || matching[0]?.row || null;
    const reservedStockId = stockItem?.id || null;

    // Terms come from the holder's own reply, never from the requester's client.
    const defaultType = holderUnit.unit_type === "dealer" ? "sell" : "lend";
    const termType = offered.type === "sell" || offered.type === "lend" ? offered.type : defaultType;
    const resolvedTerms = {
      type: termType,
      // null = not agreed yet. The app says "agree at pickup" instead of showing a price of 0.
      price: (termType === "lend" ? offered.fallbackPrice ?? offered.price : offered.price) ?? null,
      lendingFee: Number(offered.lendingFee ?? 0),
      returnDays: Number(offered.returnDays ?? 7),
    };

    const handoverId = `hnd-${crypto.randomUUID().slice(0, 8)}`;
    const { rows: handoverRows } = await client.query(
      `INSERT INTO handovers
         (id, request_id, winning_holder_id, stock_item_id, quantity, terms, pickup_code_hash, status)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, 'awaiting_pickup')
       RETURNING *`,
      [
        handoverId,
        requestId,
        winningHolderId,
        reservedStockId,
        reserveQty,
        JSON.stringify(resolvedTerms),
        pickupCodeHash,
      ]
    );

    await client.query(
      `UPDATE requests SET status = 'confirmed', confirmed_at = NOW(), next_wave_at = NULL WHERE id = $1`,
      [requestId]
    );

    await client.query(
      `UPDATE wave_alerts SET status = 'expired', closed_at = NOW()
       WHERE request_id = $1 AND id <> $2 AND status IN ('sent', 'seen')
       RETURNING holder_unit_id`,
      [requestId, winningAlert.id]
    ).then(({ rows }) => {
      closedAlerts = rows;
    });

    await client.query("COMMIT");

    result = {
      handoverRow: handoverRows[0],
      requestRow,
      holderUnit,
      partName: stockItem?.cleaned_name || requestRow.raw_query,
      reserveQty,
      resolvedTerms,
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  const sanitized = sanitizeHandover({
    ...result.handoverRow,
    part_name: result.partName,
    raw_query: result.requestRow.raw_query,
    holder_company_name: result.holderUnit.company_name,
    holder_unit_name: result.holderUnit.name,
    holder_address: result.holderUnit.address,
    holder_phone: result.holderUnit.phone,
    holder_lat: result.holderUnit.lat,
    holder_lng: result.holderUnit.lng,
    requester_unit_id: result.requestRow.requester_unit_id,
    requester_company_name: result.requestRow.requester_company_name,
    requester_unit_name: result.requestRow.requester_unit_name,
    requester_phone: result.requestRow.requester_phone,
  });

  // The code itself goes only in the reply to this request, not over the event stream.
  emitUnitEvent(result.requestRow.requester_unit_id, "handover:created", { handover: sanitized });
  closedAlerts.forEach((a) => emitUnitEvent(a.holder_unit_id, "alert:incoming", { requestId }));
  emitUnitEvent(result.holderUnit.id, "handover:created", {
    handover: sanitized,
  });

  // Send 4-digit pickup code to requester via Telegram Bot
  if (result.requestRow.requester_chat_id) {
    sendPickupCodeToRequester({
      chatId: result.requestRow.requester_chat_id,
      handoverId: sanitized.id,
      pickupCode,
      partName: result.partName,
      quantity: result.reserveQty,
      holderUnit: result.holderUnit,
    }).catch((err) => console.warn("[handover] Telegram requester notify failed:", err.message));
  }

  // Send dispatch confirmation to holder via Telegram Bot
  if (result.holderUnit.telegram_chat_id) {
    sendOfferAcceptedToHolder({
      chatId: result.holderUnit.telegram_chat_id,
      handoverId: sanitized.id,
      partName: result.partName,
      quantity: result.reserveQty,
      requesterUnit: {
        company_name: result.requestRow.requester_company_name,
        name: result.requestRow.requester_unit_name,
        phone: result.requestRow.requester_phone,
      },
    }).catch((err) => console.warn("[handover] Telegram holder notify failed:", err.message));
  }

  return {
    handover: sanitized,
    pickupCode,
    telegramSentToRequester: Boolean(result.requestRow.requester_chat_id),
    telegramSentToHolder: Boolean(result.holderUnit.telegram_chat_id),
  };
}

export async function verifyHandoverCode({ handoverId, actorUnitId, code }) {
  const cleanCode = String(code || "").trim();
  if (!/^\d{4}$/.test(cleanCode)) {
    return {
      ok: false,
      statusCode: 400,
      locked: false,
      attempts: 0,
      error: "Pickup code must be a 4-digit number",
    };
  }

  const client = await pool.connect();
  let outcome;

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `SELECT h.*, r.requester_unit_id, r.raw_query,
              s.cleaned_name AS stock_cleaned_name,
              req_u.company_name AS requester_company_name, req_u.telegram_chat_id AS requester_chat_id,
              hld_u.company_name AS holder_company_name, hld_u.telegram_chat_id AS holder_chat_id
       FROM handovers h
       JOIN requests r ON r.id = h.request_id
       JOIN units req_u ON req_u.id = r.requester_unit_id
       JOIN units hld_u ON hld_u.id = h.winning_holder_id
       LEFT JOIN stock_items s ON s.id = h.stock_item_id
       WHERE h.id = $1
       FOR UPDATE OF h`,
      [handoverId]
    );

    if (rows.length === 0) {
      throw httpError(404, "Handover not found");
    }

    const row = rows[0];
    if (row.winning_holder_id !== actorUnitId) {
      throw httpError(403, "Only the unit handing over the part can verify the pickup code");
    }

    if (row.status !== "awaiting_pickup") {
      throw httpError(400, `Handover is already ${row.status}`);
    }

    if (row.wrong_attempts >= MAX_WRONG_ATTEMPTS) {
      await client.query("COMMIT");
      return {
        ok: false,
        statusCode: 429,
        locked: true,
        attempts: row.wrong_attempts,
        remainingAttempts: 0,
        error: "3 wrong attempts reached. Ask the requester to generate a new pickup code.",
      };
    }

    const isMatch = verifyHashMatch(cleanCode, row.pickup_code_hash);
    if (!isMatch) {
      const nextAttempts = row.wrong_attempts + 1;
      await client.query(
        `UPDATE handovers SET wrong_attempts = $1 WHERE id = $2`,
        [nextAttempts, handoverId]
      );
      await client.query("COMMIT");
      return {
        ok: false,
        statusCode: nextAttempts >= MAX_WRONG_ATTEMPTS ? 429 : 400,
        locked: nextAttempts >= MAX_WRONG_ATTEMPTS,
        attempts: nextAttempts,
        remainingAttempts: Math.max(0, MAX_WRONG_ATTEMPTS - nextAttempts),
        error:
          nextAttempts >= MAX_WRONG_ATTEMPTS
            ? "3 wrong attempts reached. Ask the requester to generate a new pickup code."
            : `Incorrect pickup code (${nextAttempts}/${MAX_WRONG_ATTEMPTS} attempts used).`,
      };
    }

    const { rows: updatedRows } = await client.query(
      `UPDATE handovers
       SET status = 'handed_over', verified_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [handoverId]
    );
    await client.query(`UPDATE requests SET status = 'handed_over' WHERE id = $1`, [row.request_id]);

    await client.query("COMMIT");

    outcome = {
      handover: sanitizeHandover({
        ...updatedRows[0],
        part_name: row.stock_cleaned_name || row.raw_query,
        requester_unit_id: row.requester_unit_id,
        requester_company_name: row.requester_company_name,
        holder_company_name: row.holder_company_name,
      }),
      requesterUnitId: row.requester_unit_id,
      holderUnitId: row.winning_holder_id,
      requesterChatId: row.requester_chat_id,
      holderChatId: row.holder_chat_id,
      requesterCompany: row.requester_company_name,
      holderCompany: row.holder_company_name,
      partName: row.stock_cleaned_name || row.raw_query,
      quantity: row.quantity,
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  emitUnitEvent(outcome.requesterUnitId, "handover:verified", { handover: outcome.handover });
  emitUnitEvent(outcome.holderUnitId, "handover:verified", { handover: outcome.handover });

  if (outcome.requesterChatId) {
    sendHandoverVerifiedNotification({
      chatId: outcome.requesterChatId,
      partName: outcome.partName,
      quantity: outcome.quantity,
      otherUnitName: outcome.holderCompany,
      isRequester: true,
    }).catch((err) => console.warn("[handover] Telegram verify notify failed:", err.message));
  }
  if (outcome.holderChatId) {
    sendHandoverVerifiedNotification({
      chatId: outcome.holderChatId,
      partName: outcome.partName,
      quantity: outcome.quantity,
      otherUnitName: outcome.requesterCompany,
      isRequester: false,
    }).catch((err) => console.warn("[handover] Telegram verify notify failed:", err.message));
  }

  return {
    ok: true,
    statusCode: 200,
    handover: outcome.handover,
  };
}

export async function verifyActiveHandoverFromTelegram({ chatId, code }) {
  const { rows: unitRows } = await query(
    `SELECT id, company_name FROM units WHERE telegram_chat_id = $1 LIMIT 1`,
    [String(chatId)]
  );
  if (unitRows.length === 0) {
    return { ok: false, error: "Link your unit first with /link <unitId>." };
  }
  const unit = unitRows[0];

  const { rows: handoverRows } = await query(
    `SELECT id, pickup_code_hash
     FROM handovers
     WHERE status = 'awaiting_pickup' AND winning_holder_id = $1
     ORDER BY created_at DESC`,
    [unit.id]
  );

  if (handoverRows.length === 0) {
    return { ok: false, error: `No active awaiting_pickup handover found for ${unit.company_name}.` };
  }

  return verifyHandoverCode({
    // With several pickups waiting, use the one this code belongs to.
    handoverId: (
      handoverRows.find(
        (h) => /^\d{4}$/.test(String(code)) && verifyHashMatch(code, h.pickup_code_hash)
      ) || handoverRows[0]
    ).id,
    actorUnitId: unit.id,
    code,
  });
}

/** Only the company that fitted the part can say. Stored as part_fit: yes | no | other (the line was fixed another way). */
export async function completeHandover({ handoverId, actorUnitId, solvedByPart = true, partFit = null }) {
  const client = await pool.connect();
  let outcome;

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `SELECT h.*, r.requester_unit_id, r.raw_query, r.started_at, r.normalized_part_key, r.usual_wait_min AS asked_wait_min,
              s.cleaned_name AS stock_cleaned_name, s.raw_text, s.cleaned_name, s.category, s.part_code, s.dimensions, s.variant, s.brand,
              req_u.sandbox_id, req_u.company_name AS requester_company_name, req_u.hourly_downtime_cost, req_u.telegram_chat_id AS requester_chat_id,
              hld_u.company_name AS holder_company_name, hld_u.telegram_chat_id AS holder_chat_id
       FROM handovers h
       JOIN requests r ON r.id = h.request_id
       JOIN units req_u ON req_u.id = r.requester_unit_id
       JOIN units hld_u ON hld_u.id = h.winning_holder_id
       LEFT JOIN stock_items s ON s.id = h.stock_item_id
       WHERE h.id = $1
       FOR UPDATE OF h`,
      [handoverId]
    );

    if (rows.length === 0) {
      throw httpError(404, "Handover not found");
    }

    const row = rows[0];
    if (row.requester_unit_id !== actorUnitId) {
      throw httpError(403, "Only the requesting unit can mark its line as running");
    }

    if (row.status === "line_running") {
      throw httpError(400, "Handover is already completed");
    }
    if (solvedByPart && row.status !== "handed_over") {
      throw httpError(400, "Verify the 4-digit pickup code before marking Line Running");
    }

    const startedMs = new Date(row.started_at).getTime();
    const downtimeMin = Math.max(1, Math.round((Date.now() - startedMs) / 60000));
    const costSaved = savedRupees({
      usualWaitMin: row.asked_wait_min,
      downtimeMin,
      hourlyCost: row.hourly_downtime_cost,
      solvedByPart,
    });
    const fit = solvedByPart ? "yes" : partFit === "no" && row.status === "handed_over" ? "no" : "other";

    const { rows: updatedHandovers } = await client.query(
      `UPDATE handovers
       SET status = 'line_running',
           downtime_min = $1,
           cost_saved = $2,
           usual_wait_min = $4,
           part_fit = $5,
           completed_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [downtimeMin, costSaved, handoverId, row.asked_wait_min, fit]
    );

    // A swap that worked (or did not) becomes evidence for the next company. Demo swaps are not evidence.
    if (fit !== "other" && row.stock_item_id && !row.sandbox_id) {
      const want = identifyRequest(row.raw_query, row.normalized_part_key || {}).identity;
      const have = identifyStock(row).identity;
      const names = [graphName(want), graphName(have)];
      if (names[0] && names[1] && names[0] !== names[1]) {
        const [a, b] = names.sort();
        await client.query(
          `INSERT INTO part_links (category, part_a, part_b, relation, condition, source_title, confirmed_count, not_fit_count, last_confirmed_at)
           VALUES ($1, $2, $3, 'reported', NULL, 'Reported by a company on NextBay', $4, $5, CASE WHEN $4 = 1 THEN NOW() END)
           ON CONFLICT (part_a, part_b) DO UPDATE
           SET confirmed_count = part_links.confirmed_count + $4,
               not_fit_count = part_links.not_fit_count + $5,
               last_confirmed_at = CASE WHEN $4 = 1 THEN NOW() ELSE part_links.last_confirmed_at END`,
          [have.category, a, b, fit === "yes" ? 1 : 0, fit === "no" ? 1 : 0]
        );
      }
    }

    await client.query(
      `UPDATE requests
       SET status = 'line_running', resolved_at = NOW(), next_wave_at = NULL
       WHERE id = $1`,
      [row.request_id]
    );

    // If the part already changed hands it has to be returned or paid for,
    // even when the line was eventually fixed another way.
    let loanRow = null;
    if (solvedByPart || row.status === "handed_over") {
      const { rows: existingLoans } = await client.query(
        `SELECT * FROM loans WHERE handover_id = $1`,
        [handoverId]
      );

      if (existingLoans.length === 0) {
        const terms = row.terms || {};
        const loanType = terms.type === "sell" ? "sell" : "lend";
        const returnDays = Math.max(1, Number(terms.returnDays) || 7);
        const dueDate = new Date(Date.now() + returnDays * 86400000);
        const loanId = `ln-${crypto.randomUUID().slice(0, 8)}`;
        const partName = row.stock_cleaned_name || row.raw_query;

        const { rows: createdLoans } = await client.query(
          `INSERT INTO loans
             (id, handover_id, lender_unit_id, borrower_unit_id, part_name, quantity, type, due_date, agreed_price, lending_fee, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'open')
           RETURNING *`,
          [
            loanId,
            handoverId,
            row.winning_holder_id,
            row.requester_unit_id,
            partName,
            row.quantity || 1,
            loanType,
            dueDate.toISOString(),
            Number(terms.price) || 0,
            Number(terms.lendingFee) || 0,
          ]
        );
        loanRow = createdLoans[0];

        // Award reputation credits to the supplying unit
        await client.query(
          `UPDATE units SET credits = credits + 25 WHERE id = $1`,
          [row.winning_holder_id]
        );
      } else {
        loanRow = existingLoans[0];
      }
    }

    await client.query("COMMIT");

    outcome = {
      handover: sanitizeHandover({
        ...updatedHandovers[0],
        part_name: row.stock_cleaned_name || row.raw_query,
        requester_unit_id: row.requester_unit_id,
        requester_company_name: row.requester_company_name,
        holder_company_name: row.holder_company_name,
      }),
      loan: loanRow,
      downtimeMin,
      costSaved,
      fit,
      requesterUnitId: row.requester_unit_id,
      holderUnitId: row.winning_holder_id,
      requesterChatId: row.requester_chat_id,
      holderChatId: row.holder_chat_id,
      partName: row.stock_cleaned_name || row.raw_query,
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  emitUnitEvent(outcome.requesterUnitId, "handover:completed", {
    handover: outcome.handover,
    loan: outcome.loan,
  });
  emitUnitEvent(outcome.holderUnitId, "handover:completed", {
    handover: outcome.handover,
    loan: outcome.loan,
  });

  if (outcome.loan) {
    emitUnitEvent(outcome.requesterUnitId, "loan:created", { loan: outcome.loan });
    emitUnitEvent(outcome.holderUnitId, "loan:created", { loan: outcome.loan });
  }

  if (outcome.requesterChatId) {
    sendHandoverCompletedNotification({
      chatId: outcome.requesterChatId,
      partName: outcome.partName,
      downtimeMin: outcome.downtimeMin,
      costSaved: outcome.costSaved,
      fit: outcome.fit,
      isRequester: true,
    }).catch((err) => console.warn("[handover] Telegram complete notify failed:", err.message));
  }
  if (outcome.holderChatId) {
    sendHandoverCompletedNotification({
      chatId: outcome.holderChatId,
      partName: outcome.partName,
      downtimeMin: outcome.downtimeMin,
      costSaved: outcome.costSaved,
      fit: outcome.fit,
      isRequester: false,
    }).catch((err) => console.warn("[handover] Telegram complete notify failed:", err.message));
  }

  return {
    handover: outcome.handover,
    loan: outcome.loan,
    downtimeMin: outcome.downtimeMin,
    costSaved: outcome.costSaved,
  };
}

/** Requester-only: issue a fresh pickup code (the old one stops working) and clear the lock. */
export async function regeneratePickupCode({ handoverId, actorUnitId }) {
  const pickupCode = generatePickupCode();
  const { rows } = await query(
    `UPDATE handovers h
     SET pickup_code_hash = $1, wrong_attempts = 0
     FROM requests r, units req_u, units hld_u
     WHERE h.id = $2
       AND r.id = h.request_id AND r.requester_unit_id = $3
       AND req_u.id = r.requester_unit_id AND hld_u.id = h.winning_holder_id
       AND h.status = 'awaiting_pickup'
     RETURNING h.id, h.quantity, h.winning_holder_id, r.raw_query,
               req_u.telegram_chat_id AS requester_chat_id,
               hld_u.company_name, hld_u.name, hld_u.address, hld_u.phone`,
    [hashPickupCode(pickupCode), handoverId, actorUnitId]
  );
  if (rows.length === 0) {
    throw httpError(404, "No handover awaiting pickup was found for your unit");
  }
  const row = rows[0];
  emitUnitEvent(row.winning_holder_id, "handover:updated", { handoverId });
  if (row.requester_chat_id) {
    sendPickupCodeToRequester({
      chatId: row.requester_chat_id,
      handoverId,
      pickupCode,
      partName: row.raw_query,
      quantity: row.quantity,
      holderUnit: row,
    }).catch((err) => console.warn("[handover] Telegram code resend failed:", err.message));
  }
  return { pickupCode };
}

/** Either side can call off a handover before pickup. Releases the reserved stock. */
export async function cancelHandover({ handoverId, actorUnitId }) {
  const client = await pool.connect();
  let row;
  let askedAgain = [];
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `SELECT h.*, r.requester_unit_id
       FROM handovers h
       JOIN requests r ON r.id = h.request_id
       WHERE h.id = $1
       FOR UPDATE OF h`,
      [handoverId]
    );
    row = rows[0];
    if (!row) throw httpError(404, "Handover not found");
    if (row.requester_unit_id !== actorUnitId && row.winning_holder_id !== actorUnitId) {
      throw httpError(403, "You are not part of this handover");
    }
    if (row.status !== "awaiting_pickup") {
      throw httpError(400, "Only a handover that is still awaiting pickup can be cancelled");
    }
    await client.query(`DELETE FROM handovers WHERE id = $1`, [handoverId]);
    if (actorUnitId === row.requester_unit_id) {
      await client.query(`UPDATE requests SET status = 'cancelled', next_wave_at = NULL WHERE id = $1`, [row.request_id]);
    } else {
      // The supplier backed out: the line is still down, so the request opens again.
      // The search timer starts again, and suppliers who were already exhausted get another pass.
      await client.query(
        `UPDATE requests SET status = 'matched', confirmed_at = NULL, next_wave_at = NOW() + INTERVAL '5 minutes',
                search_stage = CASE WHEN search_stage = 'exhausted' THEN 'matching' ELSE search_stage END
         WHERE id = $1`,
        [row.request_id]
      );
      // withdrawn_at counts against this supplier when the next request is ranked.
      await client.query(
        `UPDATE wave_alerts SET status = 'no', withdrawn_at = NOW() WHERE request_id = $1 AND holder_unit_id = $2`,
        [row.request_id, row.winning_holder_id]
      );
      // Accepting the offer closed everyone else's alert. Open those again so they can still reply.
      ({ rows: askedAgain } = await client.query(
        `UPDATE wave_alerts SET status = 'sent', closed_at = NULL
         WHERE request_id = $1 AND status = 'expired'
         RETURNING holder_unit_id`,
        [row.request_id]
      ));
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  emitUnitEvent(row.requester_unit_id, "handover:cancelled", { handoverId });
  emitUnitEvent(row.winning_holder_id, "handover:cancelled", { handoverId });
  askedAgain.forEach((a) => emitUnitEvent(a.holder_unit_id, "alert:incoming", { requestId: row.request_id }));
  if (actorUnitId !== row.requester_unit_id) {
    const { advanceIfNobodyLeft } = await import("./waveService.js");
    await advanceIfNobodyLeft(row.request_id);
  }
  return { cancelled: true };
}
