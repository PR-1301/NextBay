import express from "express";
import { parseAmount } from "../services/input.js";
import { pool, query } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { emitUnitEvent } from "../services/eventBus.js";
import { escapeHtml, sendTelegramMessage } from "../services/telegramBot.js";

const router = express.Router();
router.use(requireAuth);

function formatLoanRow(row, currentUnitId) {
  const isBorrowed = row.borrower_unit_id === currentUnitId;
  const dueMs = row.due_date ? new Date(row.due_date).getTime() : null;
  const daysLeft =
    dueMs === null ? null : Math.ceil((dueMs - Date.now()) / 86400000);

  return {
    id: row.id,
    handoverId: row.handover_id,
    direction: isBorrowed ? "borrowed" : "lent",
    type: row.type,
    partName: row.part_name || row.raw_query || "Spare Part",
    quantity: row.quantity || 1,
    otherUnitId: isBorrowed ? row.lender_unit_id : row.borrower_unit_id,
    otherUnit: isBorrowed
      ? row.lender_company_name || row.lender_name
      : row.borrower_company_name || row.borrower_name,
    otherUnitPhone: isBorrowed ? row.lender_phone : row.borrower_phone,
    agreedPrice: row.agreed_price,
    lendingFee: row.lending_fee,
    status: row.status,
    dueDate: row.due_date,
    daysLeft,
    dateIssued: row.created_at,
    settledAt: row.settled_at,
    disputedAt: row.disputed_at || null,
    disputeReason: row.dispute_reason || null,
    dispute: row.disputed_at
      ? {
          status: row.dispute_resolved_at ? "resolved" : row.resolution_text ? "proposed" : "open",
          reason: row.dispute_reason,
          raisedByMe: row.disputed_by === currentUnitId,
          resolution: row.resolution_text || null,
          proposedByMe: Boolean(row.resolution_by) && row.resolution_by === currentUnitId,
        }
      : null,
  };
}

// GET /api/loans?direction=borrowed|lent|all&status=open|due_soon|overdue|settled
router.get("/", async (req, res, next) => {
  try {
    const direction = String(req.query.direction || "all").toLowerCase();
    const statusFilter = String(req.query.status || "").toLowerCase();

    const params = [req.auth.unitId];
    let whereClause = `(l.borrower_unit_id = $1 OR l.lender_unit_id = $1)`;

    if (direction === "borrowed") {
      whereClause = `l.borrower_unit_id = $1`;
    } else if (direction === "lent") {
      whereClause = `l.lender_unit_id = $1`;
    }

    if (["open", "due_soon", "overdue", "settled"].includes(statusFilter)) {
      params.push(statusFilter);
      whereClause += ` AND l.status = $${params.length}`;
    }

    const { rows } = await query(
      `SELECT l.*,
              h.stock_item_id,
              r.raw_query,
              lu.company_name AS lender_company_name, lu.name AS lender_name, lu.phone AS lender_phone,
              bu.company_name AS borrower_company_name, bu.name AS borrower_name, bu.phone AS borrower_phone
       FROM loans l
       JOIN handovers h ON h.id = l.handover_id
       JOIN requests r ON r.id = h.request_id
       JOIN units lu ON lu.id = l.lender_unit_id
       JOIN units bu ON bu.id = l.borrower_unit_id
       WHERE ${whereClause}
       ORDER BY
         CASE l.status
           WHEN 'overdue' THEN 0
           WHEN 'due_soon' THEN 1
           WHEN 'open' THEN 2
           ELSE 3
         END,
         l.due_date ASC NULLS LAST,
         l.created_at DESC`,
      params
    );

    return res.json({
      loans: rows.map((r) => formatLoanRow(r, req.auth.unitId)),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/loans/:id/return — mark loaned part as returned, restore stock, adjust trust_score
router.post("/:id/return", async (req, res, next) => {
  const client = await pool.connect();
  let outcome;

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `SELECT l.*, h.stock_item_id,
              lu.company_name AS lender_company_name, lu.name AS lender_name, lu.phone AS lender_phone, lu.telegram_chat_id AS lender_chat_id,
              bu.company_name AS borrower_company_name, bu.name AS borrower_name, bu.phone AS borrower_phone, bu.telegram_chat_id AS borrower_chat_id
       FROM loans l
       JOIN handovers h ON h.id = l.handover_id
       JOIN units lu ON lu.id = l.lender_unit_id
       JOIN units bu ON bu.id = l.borrower_unit_id
       WHERE l.id = $1 AND (l.borrower_unit_id = $2 OR l.lender_unit_id = $2)
       FOR UPDATE OF l`,
      [req.params.id, req.auth.unitId]
    );

    if (rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Loan not found" });
    }

    const loan = rows[0];
    if (loan.lender_unit_id !== req.auth.unitId) {
      await client.query("ROLLBACK");
      return res.status(403).json({ error: "Only the unit that gave the part can confirm it was returned" });
    }
    if (loan.status === "settled") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Loan is already settled" });
    }

    if (loan.type !== "lend") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "This part was sold. Settle it with a payment instead of a return." });
    }

    const onTime = !loan.due_date || new Date(loan.due_date).getTime() >= Date.now();
    const trustDelta = onTime ? 2 : -2;

    const { rows: updated } = await client.query(
      `UPDATE loans
       SET status = 'settled', settled_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [loan.id]
    );

    await client.query(
      `UPDATE units
       SET trust_score = GREATEST(0, LEAST(100, trust_score + $1)),
           credits = credits + $2
       WHERE id = $3`,
      [trustDelta, onTime ? 10 : 0, loan.borrower_unit_id]
    );

    await client.query("COMMIT");

    outcome = {
      loanRow: { ...loan, ...updated[0] },
      trustDelta,
      onTime,
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    return next(err);
  } finally {
    client.release();
  }

  const formatted = formatLoanRow(outcome.loanRow, req.auth.unitId);
  emitUnitEvent(outcome.loanRow.borrower_unit_id, "loan:updated", { loan: formatted });
  emitUnitEvent(outcome.loanRow.lender_unit_id, "loan:updated", { loan: formatted });

  if (outcome.loanRow.borrower_chat_id) {
    sendTelegramMessage(
      outcome.loanRow.borrower_chat_id,
      `✅ <b>RETURN CONFIRMED</b>\n<b>${escapeHtml(outcome.loanRow.lender_company_name)}</b> confirmed they received <b>${escapeHtml(formatted.partName)} × ${formatted.quantity}</b> back.`
    ).catch((err) => console.warn("[loans] Telegram return notify failed:", err.message));
  }

  return res.json({
    loan: formatted,
    trustDelta: outcome.trustDelta,
    onTime: outcome.onTime,
  });
});

// POST /api/loans/:id/settle — settle loan via payment, adjust trust_score
router.post("/:id/settle", async (req, res, next) => {
  const client = await pool.connect();
  let outcome;

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `SELECT l.*,
              lu.company_name AS lender_company_name, lu.name AS lender_name, lu.phone AS lender_phone, lu.telegram_chat_id AS lender_chat_id,
              bu.company_name AS borrower_company_name, bu.name AS borrower_name, bu.phone AS borrower_phone, bu.telegram_chat_id AS borrower_chat_id
       FROM loans l
       JOIN units lu ON lu.id = l.lender_unit_id
       JOIN units bu ON bu.id = l.borrower_unit_id
       WHERE l.id = $1 AND (l.borrower_unit_id = $2 OR l.lender_unit_id = $2)
       FOR UPDATE OF l`,
      [req.params.id, req.auth.unitId]
    );

    if (rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Loan not found" });
    }

    const loan = rows[0];
    if (loan.lender_unit_id !== req.auth.unitId) {
      await client.query("ROLLBACK");
      return res.status(403).json({ error: "Only the unit that gave the part can confirm it was paid for" });
    }
    if (loan.status === "settled") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Loan is already settled" });
    }

    let amountPaid = Number(loan.agreed_price || 0) + Number(loan.lending_fee || 0);
    if (req.body?.amountPaid !== undefined) {
      amountPaid = parseAmount(req.body.amountPaid);
      if (amountPaid === null) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "amountPaid must be a number between 0 and 10,00,00,000" });
      }
    }

    const onTime = !loan.due_date || new Date(loan.due_date).getTime() >= Date.now();
    const trustDelta = onTime ? 1 : -1;

    const { rows: updated } = await client.query(
      `UPDATE loans
       SET status = 'settled',
           agreed_price = CASE WHEN agreed_price = 0 AND $1 > 0 THEN $1 ELSE agreed_price END,
           settled_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [amountPaid, loan.id]
    );

    await client.query(
      `UPDATE units
       SET trust_score = GREATEST(0, LEAST(100, trust_score + $1)),
           credits = credits + $2
       WHERE id = $3`,
      [trustDelta, onTime ? 5 : 0, loan.borrower_unit_id]
    );

    await client.query("COMMIT");

    outcome = {
      loanRow: { ...loan, ...updated[0] },
      amountPaid,
      trustDelta,
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    return next(err);
  } finally {
    client.release();
  }

  const formatted = formatLoanRow(outcome.loanRow, req.auth.unitId);
  emitUnitEvent(outcome.loanRow.borrower_unit_id, "loan:updated", { loan: formatted });
  emitUnitEvent(outcome.loanRow.lender_unit_id, "loan:updated", { loan: formatted });

  if (outcome.loanRow.borrower_chat_id) {
    sendTelegramMessage(
      outcome.loanRow.borrower_chat_id,
      `💸 <b>PAYMENT CONFIRMED</b>\n<b>${escapeHtml(outcome.loanRow.lender_company_name)}</b> confirmed payment for <b>${escapeHtml(formatted.partName)} × ${formatted.quantity}</b> (₹${outcome.amountPaid.toLocaleString("en-IN")}).`
    ).catch((err) => console.warn("[loans] Telegram settle notify failed:", err.message));
  }

  return res.json({
    loan: formatted,
    amountPaid: outcome.amountPaid,
    trustDelta: outcome.trustDelta,
  });
});

// POST /api/loans/:id/dispute — either party flags a problem with an open loan
router.post("/:id/dispute", async (req, res, next) => {
  try {
    const reason = String(req.body?.reason || "").trim().slice(0, 500);
    if (!reason) {
      return res.status(400).json({ error: "Describe the problem to raise a dispute" });
    }
    const { rows } = await query(
      `UPDATE loans l
       SET disputed_at = NOW(), dispute_reason = $1, disputed_by = $3,
           resolution_text = NULL, resolution_by = NULL, dispute_resolved_at = NULL
       FROM units lu, units bu
       WHERE l.id = $2 AND l.status <> 'settled'
         AND (l.borrower_unit_id = $3 OR l.lender_unit_id = $3)
         AND (l.disputed_at IS NULL OR l.dispute_resolved_at IS NOT NULL)
         AND lu.id = l.lender_unit_id AND bu.id = l.borrower_unit_id
       RETURNING l.*,
         lu.company_name AS lender_company_name, lu.telegram_chat_id AS lender_chat_id,
         bu.company_name AS borrower_company_name, bu.telegram_chat_id AS borrower_chat_id`,
      [reason, req.params.id, req.auth.unitId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "No open loan without a dispute was found" });
    }
    const loan = rows[0];
    const formatted = formatLoanRow(loan, req.auth.unitId);
    emitUnitEvent(loan.borrower_unit_id, "loan:updated", { loanId: loan.id });
    emitUnitEvent(loan.lender_unit_id, "loan:updated", { loanId: loan.id });

    const otherChat = loan.lender_unit_id === req.auth.unitId ? loan.borrower_chat_id : loan.lender_chat_id;
    if (otherChat) {
      sendTelegramMessage(
        otherChat,
        `⚠️ <b>DISPUTE RAISED</b>\n<b>${escapeHtml(formatted.partName)} × ${formatted.quantity}</b>\n${escapeHtml(reason)}`
      ).catch((err) => console.warn("[loans] Telegram dispute notify failed:", err.message));
    }
    return res.json({ loan: formatted });
  } catch (err) {
    return next(err);
  }
});

/** One step of settling a dispute. The caller supplies the change; both companies are told. */
async function changeDispute(req, res, next, { set, where, params, notice }) {
  try {
    const { rows } = await query(
      `UPDATE loans l SET ${set}
       FROM units lu, units bu
       WHERE l.id = $1 AND (l.borrower_unit_id = $2 OR l.lender_unit_id = $2)
         AND l.disputed_at IS NOT NULL AND l.dispute_resolved_at IS NULL AND l.status <> 'settled' ${where}
         AND lu.id = l.lender_unit_id AND bu.id = l.borrower_unit_id
       RETURNING l.*, lu.company_name AS lender_company_name, lu.telegram_chat_id AS lender_chat_id,
         bu.company_name AS borrower_company_name, bu.telegram_chat_id AS borrower_chat_id`,
      [req.params.id, req.auth.unitId, ...params]
    );
    const loan = rows[0];
    if (!loan) return res.status(409).json({ error: "There is no open dispute here that you can change" });
    [loan.borrower_unit_id, loan.lender_unit_id].forEach((id) => emitUnitEvent(id, "loan:updated", { loanId: loan.id }));
    const otherChat = loan.lender_unit_id === req.auth.unitId ? loan.borrower_chat_id : loan.lender_chat_id;
    if (otherChat) {
      sendTelegramMessage(otherChat, notice(loan)).catch((err) => console.warn("[loans] Telegram dispute notify failed:", err.message));
    }
    return res.json({ loan: formatLoanRow(loan, req.auth.unitId) });
  } catch (err) {
    return next(err);
  }
}

// POST /api/loans/:id/dispute/propose — either side suggests how to settle it
router.post("/:id/dispute/propose", (req, res, next) => {
  const text = String(req.body?.resolution || "").trim().slice(0, 500);
  if (!text) return res.status(400).json({ error: "Say how you want to settle it" });
  return changeDispute(req, res, next, {
    set: "resolution_text = $3, resolution_by = $2",
    where: "",
    params: [text],
    notice: (loan) => `🤝 <b>SETTLEMENT PROPOSED</b>\n<b>${escapeHtml(loan.part_name || "Spare part")}</b>\n${escapeHtml(text)}\nOpen NextBay to accept it or suggest something else.`,
  });
});

// POST /api/loans/:id/dispute/accept — only the side that did not propose can accept
router.post("/:id/dispute/accept", (req, res, next) =>
  changeDispute(req, res, next, {
    set: "dispute_resolved_at = NOW()",
    where: "AND l.resolution_text IS NOT NULL AND l.resolution_by <> $2",
    params: [],
    notice: (loan) => `✅ <b>DISPUTE SETTLED</b>\n<b>${escapeHtml(loan.part_name || "Spare part")}</b>: ${escapeHtml(loan.resolution_text)}`,
  })
);

export default router;
