import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { emitUnitEvent } from "./eventBus.js";

let botUsername = null;
let pollingActive = false;
let lastUpdateId = 0;

async function tgCall(method, payload = {}) {
  if (!env.telegramBotToken) return null;
  const res = await fetch(`https://api.telegram.org/bot${env.telegramBotToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!data.ok) {
    throw new Error(`Telegram ${method} failed: ${data.description || res.status}`);
  }
  return data.result;
}

export function getBotUsername() {
  return botUsername;
}

export async function sendTelegramMessage(chatId, text, extra = {}) {
  if (!env.telegramBotToken || !chatId) return null;
  return tgCall("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    ...extra,
  });
}

export async function sendWaveAlertToHolder({
  chatId,
  alertId,
  request,
  requesterUnitName,
  holderMatch,
}) {
  if (!env.telegramBotToken || !chatId) return null;

  const text = [
    `🚨 <b>URGENT LINE DOWN ALERT</b>`,
    `<b>From:</b> ${requesterUnitName}`,
    `<b>Part needed:</b> ${request.raw_query} (Qty: ${request.quantity})`,
    `<b>Machine:</b> ${request.machine_name || "Production Line"}`,
    `<b>Your match:</b> ${holderMatch.partListed} (${holderMatch.tierLabel} • ~${holderMatch.etaMin} min)`,
    ``,
    `Tap below to respond:`,
  ].join("\n");

  return sendTelegramMessage(chatId, text, {
    reply_markup: {
      inline_keyboard: [
        [
          { text: "✅ Yes (Available)", callback_data: `alert:${alertId}:yes` },
          { text: "⚠️ Partial", callback_data: `alert:${alertId}:partial` },
          { text: "❌ No", callback_data: `alert:${alertId}:no` },
        ],
      ],
    },
  });
}

export async function sendPickupCodeToRequester({
  chatId,
  handoverId,
  pickupCode,
  partName,
  quantity,
  holderUnit,
}) {
  if (!env.telegramBotToken || !chatId) return null;

  const text = [
    `🔐 <b>PICKUP CODE READY</b>`,
    `<b>Part:</b> ${partName} × ${quantity}`,
    `<b>Pickup From:</b> ${holderUnit.company_name || holderUnit.name}`,
    holderUnit.address ? `<b>Address:</b> ${holderUnit.address}` : null,
    holderUnit.phone ? `<b>Phone:</b> ${holderUnit.phone}` : null,
    ``,
    `<b>4-Digit Pickup Code:</b> <code>${pickupCode}</code>`,
    `<i>Share this code at the holder's gate or verify with</i> <code>/verify ${pickupCode}</code>`,
    `<b>Handover ID:</b> <code>${handoverId}</code>`,
  ]
    .filter(Boolean)
    .join("\n");

  return sendTelegramMessage(chatId, text);
}

export async function sendOfferAcceptedToHolder({
  chatId,
  handoverId,
  partName,
  quantity,
  requesterUnit,
}) {
  if (!env.telegramBotToken || !chatId) return null;

  const text = [
    `🤝 <b>OFFER ACCEPTED — RUNNER ON THE WAY</b>`,
    `<b>Part:</b> ${partName} × ${quantity}`,
    `<b>Requester:</b> ${requesterUnit.company_name || requesterUnit.name}`,
    requesterUnit.phone ? `<b>Phone:</b> ${requesterUnit.phone}` : null,
    ``,
    `When the runner arrives, ask for their <b>4-digit pickup code</b> and verify it in SpareLink or send:`,
    `<code>/verify &lt;4-digit-code&gt;</code>`,
    `<b>Handover ID:</b> <code>${handoverId}</code>`,
  ]
    .filter(Boolean)
    .join("\n");

  return sendTelegramMessage(chatId, text);
}

export async function sendHandoverVerifiedNotification({
  chatId,
  partName,
  quantity,
  otherUnitName,
  isRequester,
}) {
  if (!env.telegramBotToken || !chatId) return null;

  const text = isRequester
    ? `✅ <b>HANDOVER VERIFIED</b>\n<b>${partName} × ${quantity}</b> picked up from <b>${otherUnitName}</b>.\nOnce fitted, tap <b>Line Running</b> in SpareLink to log downtime saved.`
    : `✅ <b>HANDOVER VERIFIED</b>\n<b>${partName} × ${quantity}</b> handed over to <b>${otherUnitName}</b>.`;

  return sendTelegramMessage(chatId, text);
}

export async function sendHandoverCompletedNotification({
  chatId,
  partName,
  downtimeMin,
  costSaved,
  isRequester,
}) {
  if (!env.telegramBotToken || !chatId) return null;

  const text = isRequester
    ? `🟢 <b>LINE RUNNING!</b>\n<b>${partName}</b> fitted in <b>${downtimeMin} min</b> (est. ₹${Number(costSaved || 0).toLocaleString("en-IN")} downtime saved).`
    : `🟢 <b>BREAKDOWN RESOLVED</b>\n<b>${partName}</b> put the requester's line back up in <b>${downtimeMin} min</b>. A loan/settlement record has been logged.`;

  return sendTelegramMessage(chatId, text);
}

export async function sendLoanReminderToBorrower({
  chatId,
  partName,
  lenderName,
  status,
  daysLeft,
  loanType,
}) {
  if (!env.telegramBotToken || !chatId) return null;

  const header =
    status === "overdue" ? `🔴 <b>OVERDUE PART ${loanType === "sell" ? "PAYMENT" : "RETURN"}</b>` : `🟠 <b>DUE SOON REMINDER</b>`;
  const timing =
    daysLeft < 0
      ? `Overdue by <b>${Math.abs(daysLeft)} day(s)</b>`
      : daysLeft === 0
        ? `Due <b>today</b>`
        : `Due in <b>${daysLeft} day(s)</b>`;

  const text = [
    header,
    `<b>Part:</b> ${partName}`,
    `<b>From:</b> ${lenderName}`,
    `<b>Status:</b> ${timing}`,
    `Please mark it returned or settle payment in SpareLink Loans.`,
  ].join("\n");

  return sendTelegramMessage(chatId, text);
}

async function linkChatToUnit(chatId, unitId) {
  const { rows } = await query(
    `UPDATE units SET telegram_chat_id = $1 WHERE id = $2 RETURNING id, company_name, name`,
    [String(chatId), unitId.trim()]
  );
  if (rows.length === 0) {
    return sendTelegramMessage(
      chatId,
      `❌ Unit <code>${unitId}</code> was not found. Check your Unit ID in SpareLink and try <code>/link &lt;unitId&gt;</code>.`
    );
  }
  const u = rows[0];
  return sendTelegramMessage(
    chatId,
    `✅ Linked to <b>${u.company_name}</b> (${u.name}, <code>${u.id}</code>).\nYou will now receive urgent Line Down alerts &amp; pickup codes here.\n\nCommands:\n/alerts — open incoming requests\n/status — active line-down &amp; handover status\n/verify &lt;code&gt; — verify 4-digit pickup code`
  );
}

async function handleMessage(msg) {
  const chatId = msg?.chat?.id;
  if (!chatId) return;
  const text = String(msg.text || "").trim();

  if (text.startsWith("/start ")) {
    const unitId = text.slice(7).trim();
    if (unitId) return linkChatToUnit(chatId, unitId);
  }

  if (text.startsWith("/link ")) {
    const unitId = text.slice(6).trim();
    if (unitId) return linkChatToUnit(chatId, unitId);
  }

  if (text.startsWith("/verify")) {
    const code = text.slice(7).trim();
    if (!/^\d{4}$/.test(code)) {
      return sendTelegramMessage(
        chatId,
        `Usage: <code>/verify 1234</code> (enter the 4-digit pickup code from the runner).`
      );
    }
    try {
      const { verifyActiveHandoverFromTelegram } = await import("./handoverService.js");
      const res = await verifyActiveHandoverFromTelegram({ chatId, code });
      if (!res.ok) {
        return sendTelegramMessage(chatId, `❌ ${res.error}`);
      }
      return sendTelegramMessage(
        chatId,
        `✅ Pickup code verified for <b>${res.handover.partName}</b>. Handover status is now <b>handed_over</b>.`
      );
    } catch (err) {
      return sendTelegramMessage(chatId, `❌ Verification failed: ${err.message}`);
    }
  }

  if (text === "/alerts") {
    const { rows: unitRows } = await query(
      `SELECT id, company_name FROM units WHERE telegram_chat_id = $1 LIMIT 1`,
      [String(chatId)]
    );
    if (unitRows.length === 0) {
      return sendTelegramMessage(chatId, `Link your unit first with <code>/link &lt;unitId&gt;</code>.`);
    }
    const unit = unitRows[0];
    const { rows: alerts } = await query(
      `SELECT wa.id, wa.status, r.raw_query, r.quantity, un.company_name AS requester_name
       FROM wave_alerts wa
       JOIN requests r ON r.id = wa.request_id
       JOIN units un ON un.id = r.requester_unit_id
       WHERE wa.holder_unit_id = $1 AND wa.status IN ('sent', 'seen')
       ORDER BY wa.created_at DESC
       LIMIT 5`,
      [unit.id]
    );
    if (alerts.length === 0) {
      return sendTelegramMessage(chatId, `No open incoming alerts for <b>${unit.company_name}</b>.`);
    }
    const lines = alerts.map(
      (a, i) => `${i + 1}. <b>${a.raw_query}</b> (Qty ${a.quantity}) from ${a.requester_name} — [${a.status}]`
    );
    return sendTelegramMessage(chatId, `<b>Open Alerts:</b>\n${lines.join("\n")}`);
  }

  if (text === "/status") {
    const { rows: unitRows } = await query(
      `SELECT id, company_name FROM units WHERE telegram_chat_id = $1 LIMIT 1`,
      [String(chatId)]
    );
    if (unitRows.length === 0) {
      return sendTelegramMessage(chatId, `Link your unit first with <code>/link &lt;unitId&gt;</code>.`);
    }
    const unit = unitRows[0];
    const { rows: reqs } = await query(
      `SELECT id, raw_query, machine_name, status
       FROM requests
       WHERE requester_unit_id = $1 AND status NOT IN ('line_running', 'cancelled')
       ORDER BY started_at DESC
       LIMIT 5`,
      [unit.id]
    );
    const { rows: handovers } = await query(
      `SELECT h.id, h.status, r.raw_query
       FROM handovers h
       JOIN requests r ON r.id = h.request_id
       WHERE h.status IN ('awaiting_pickup', 'handed_over')
         AND (h.winning_holder_id = $1 OR r.requester_unit_id = $1)
       ORDER BY h.created_at DESC
       LIMIT 5`,
      [unit.id]
    );

    if (reqs.length === 0 && handovers.length === 0) {
      return sendTelegramMessage(chatId, `All lines running at <b>${unit.company_name}</b>.`);
    }

    const parts = [];
    if (reqs.length > 0) {
      const lines = reqs.map((r) => `• <b>${r.raw_query}</b> (${r.machine_name || "Line"}) — <i>${r.status}</i>`);
      parts.push(`<b>Active Requests:</b>\n${lines.join("\n")}`);
    }
    if (handovers.length > 0) {
      const hLines = handovers.map((h) => `• <b>${h.raw_query}</b> (<code>${h.id}</code>) — <i>${h.status}</i>`);
      parts.push(`<b>Active Handovers:</b>\n${hLines.join("\n")}`);
    }
    return sendTelegramMessage(chatId, parts.join("\n\n"));
  }

  return sendTelegramMessage(
    chatId,
    `👋 Welcome to <b>SpareLink Bot</b>!\nYour Chat ID is <code>${chatId}</code>.\n\nSend <code>/link &lt;unitId&gt;</code> (for example <code>/link unit-b</code>) to receive urgent part alerts &amp; 4-digit pickup codes.`
  );
}

async function handleCallbackQuery(cb) {
  const data = String(cb?.data || "");
  const match = data.match(/^alert:([^:]+):(yes|partial|no)$/);
  if (!match) return;

  const [, alertId, reply] = match;

  const { rows } = await query(
    `UPDATE wave_alerts
     SET status = $1, responded_at = NOW()
     WHERE id = $2
     RETURNING id, request_id, holder_unit_id, status`,
    [reply, alertId]
  );

  if (rows.length === 0) {
    await tgCall("answerCallbackQuery", { callback_query_id: cb.id, text: "Alert not found" });
    return;
  }

  const alert = rows[0];
  const { rows: reqRows } = await query(
    `SELECT requester_unit_id FROM requests WHERE id = $1`,
    [alert.request_id]
  );
  if (reqRows[0]?.requester_unit_id) {
    emitUnitEvent(reqRows[0].requester_unit_id, "wave:updated", {
      requestId: alert.request_id,
      alertId: alert.id,
      holderUnitId: alert.holder_unit_id,
      status: reply,
    });
  }

  const labelMap = { yes: "✅ Confirmed Available", partial: "⚠️ Partial Qty", no: "❌ Declined" };
  await tgCall("answerCallbackQuery", {
    callback_query_id: cb.id,
    text: `Recorded: ${labelMap[reply]}`,
  });

  if (cb.message?.chat?.id && cb.message?.message_id) {
    await tgCall("editMessageReplyMarkup", {
      chat_id: cb.message.chat.id,
      message_id: cb.message.message_id,
      reply_markup: {
        inline_keyboard: [[{ text: labelMap[reply], callback_data: "noop" }]],
      },
    }).catch(() => {});
  }
}

async function pollLoop() {
  while (pollingActive) {
    try {
      const updates = await tgCall("getUpdates", {
        offset: lastUpdateId + 1,
        timeout: 20,
        allowed_updates: ["message", "callback_query"],
      });

      if (Array.isArray(updates)) {
        for (const upd of updates) {
          lastUpdateId = Math.max(lastUpdateId, upd.update_id);
          if (upd.message) await handleMessage(upd.message);
          if (upd.callback_query) await handleCallbackQuery(upd.callback_query);
        }
      }
    } catch (err) {
      if (pollingActive) {
        console.warn("[telegram] Polling error:", err.message);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }
}

export async function startTelegramBot() {
  if (!env.telegramBotToken) {
    console.log("[telegram] TELEGRAM_BOT_TOKEN not set; bot disabled.");
    return null;
  }
  try {
    const me = await tgCall("getMe");
    botUsername = me.username;
    pollingActive = true;
    pollLoop();
    console.log(`[telegram] Bot @${botUsername} connected and polling.`);
    return me;
  } catch (err) {
    console.warn("[telegram] Failed to initialize bot:", err.message);
    return null;
  }
}

export function stopTelegramBot() {
  pollingActive = false;
}
