import { query } from "../db/pool.js";
import { emitUnitEvent } from "./eventBus.js";
import { sendLoanReminderToBorrower } from "./telegramBot.js";

// Hourly, so "due soon" and "overdue" are never a day late. Reminders are still limited to one per 20 hours.
const SWEEP_INTERVAL_MS = 60 * 60 * 1000;
let sweepTimer = null;

export async function processLoanStatusesAndReminders() {
  // 1. Flag open loans due within 48 hours as 'due_soon'
  await query(
    `UPDATE loans
     SET status = 'due_soon'
     WHERE status = 'open'
       AND due_date IS NOT NULL
       AND due_date > NOW()
       AND due_date <= NOW() + INTERVAL '2 days'`
  );

  // 2. Flag open/due_soon loans past due_date as 'overdue' and penalize trust_score once
  const { rows: newlyOverdue } = await query(
    `UPDATE loans
     SET status = 'overdue'
     WHERE status IN ('open', 'due_soon')
       AND due_date IS NOT NULL
       AND due_date < NOW()
       -- While the two companies are sorting out a dispute, nobody loses trust points for it.
       AND (disputed_at IS NULL OR dispute_resolved_at IS NOT NULL)
     RETURNING id, borrower_unit_id`
  );

  for (const row of newlyOverdue) {
    await query(
      `UPDATE units
       SET trust_score = GREATEST(0, trust_score - 5)
       WHERE id = $1`,
      [row.borrower_unit_id]
    );
  }

  // 3. Send Telegram reminders for due_soon / overdue loans not reminded in the last 20h
  const { rows: toRemind } = await query(
    `SELECT l.id, l.borrower_unit_id, l.lender_unit_id, l.part_name, l.type, l.status, l.due_date,
            bu.telegram_chat_id AS borrower_chat_id,
            lu.company_name AS lender_name
     FROM loans l
     JOIN units bu ON bu.id = l.borrower_unit_id
     JOIN units lu ON lu.id = l.lender_unit_id
     WHERE l.status IN ('due_soon', 'overdue')
       AND (l.last_reminded_at IS NULL OR l.last_reminded_at < NOW() - INTERVAL '20 hours')`
  );

  let remindedCount = 0;
  for (const loan of toRemind) {
    const daysLeft = Math.ceil((new Date(loan.due_date).getTime() - Date.now()) / 86400000);

    emitUnitEvent(loan.borrower_unit_id, "loan:reminder", {
      loanId: loan.id,
      status: loan.status,
      daysLeft,
      partName: loan.part_name,
    });

    if (loan.borrower_chat_id) {
      await sendLoanReminderToBorrower({
        chatId: loan.borrower_chat_id,
        partName: loan.part_name || "Spare Part",
        lenderName: loan.lender_name,
        status: loan.status,
        daysLeft,
        loanType: loan.type,
      }).catch((err) => console.warn("[loanScheduler] Telegram reminder failed:", err.message));
    }

    await query(`UPDATE loans SET last_reminded_at = NOW() WHERE id = $1`, [loan.id]);
    remindedCount += 1;
  }

  return {
    newlyOverdueCount: newlyOverdue.length,
    remindedCount,
  };
}

export function startLoanScheduler() {
  if (sweepTimer) return;

  // Run once shortly after startup, then every hour
  const startupDelay = setTimeout(() => {
    processLoanStatusesAndReminders().catch((err) =>
      console.warn("[loanScheduler] Initial sweep failed:", err.message)
    );
  }, 5000);
  startupDelay.unref?.();

  sweepTimer = setInterval(() => {
    processLoanStatusesAndReminders().catch((err) =>
      console.warn("[loanScheduler] Sweep failed:", err.message)
    );
  }, SWEEP_INTERVAL_MS);
  sweepTimer.unref?.();
}

export function stopLoanScheduler() {
  if (sweepTimer) {
    clearInterval(sweepTimer);
    sweepTimer = null;
  }
}
