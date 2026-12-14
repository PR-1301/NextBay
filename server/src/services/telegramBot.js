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
    `✅ Linked to <b>${u.company_name}</b> (${u.name}, <code>${u.id}</code>).\nYou will now receive urgent Line Down alerts here.\n\nCommands:\n/alerts — open incoming requests\n/status — active line-down status`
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
    if (reqs.length === 0) {
      return sendTelegramMessage(chatId, `All lines running at <b>${unit.company_name}</b>.`);
    }
    const lines = reqs.map((r) => `• <b>${r.raw_query}</b> (${r.machine_name || "Line"}) — <i>${r.status}</i>`);
    return sendTelegramMessage(chatId, `<b>Active Requests:</b>\n${lines.join("\n")}`);
  }

  return sendTelegramMessage(
    chatId,
    `👋 Welcome to <b>SpareLink Bot</b>!\nYour Chat ID is <code>${chatId}</code>.\n\nSend <code>/link &lt;unitId&gt;</code> (for example <code>/link unit-b</code>) to receive urgent part alerts.`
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
