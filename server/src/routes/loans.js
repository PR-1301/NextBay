import express from "express";
import { pool, query } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { emitUnitEvent } from "../services/eventBus.js";
import { sendTelegramMessage } from "../services/telegramBot.js";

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
    if (loan.status === "settled") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Loan is already settled" });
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

    if (loan.stock_item_id) {
      await client.query(
        `UPDATE stock_items
         SET quantity = quantity + $1, updated_at = NOW()
         WHERE id = $2`,
        [loan.quantity || 1, loan.stock_item_id]
      );
    }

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

  if (outcome.loanRow.lender_chat_id) {
    sendTelegramMessage(
      outcome.loanRow.lender_chat_id,
      `✅ <b>PART RETURNED</b>\n<b>${formatted.partName} × ${formatted.quantity}</b> returned by <b>${outcome.loanRow.borrower_company_name}</b>.`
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
              bu.company_name AS borrower_company_name, bu.name AS borrower_name, bu.phone AS borrower_phone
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
    if (loan.status === "settled") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Loan is already settled" });
    }

    const amountPaid =
      req.body?.amountPaid !== undefined
        ? Math.max(0, Number(req.body.amountPaid) || 0)
        : Number(loan.agreed_price || 0) + Number(loan.lending_fee || 0);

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

  if (outcome.loanRow.lender_chat_id) {
    sendTelegramMessage(
      outcome.loanRow.lender_chat_id,
      `💸 <b>LOAN SETTLED</b>\n<b>${formatted.partName} × ${formatted.quantity}</b> settled by <b>${outcome.loanRow.borrower_company_name}</b> (₹${outcome.amountPaid.toLocaleString("en-IN")}).`
    ).catch((err) => console.warn("[loans] Telegram settle notify failed:", err.message));
  }

  return res.json({
    loan: formatted,
    amountPaid: outcome.amountPaid,
    trustDelta: outcome.trustDelta,
  });
});

export default router;
