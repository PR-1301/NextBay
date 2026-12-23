import crypto from "node:crypto";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { respondToWaveAlert, updateOfferTerms } from "./alertService.js";
import { ALERT_LANGUAGES, alertText, LANGUAGE_NAMES } from "./telegramText.js";

export { ALERT_LANGUAGES };

export function escapeHtml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Link tokens: <expiry>_<mac>_<unitId>. The MAC covers the unit's current chat id, so a token
// stops working as soon as it has been used. Fits Telegram's 64-char /start parameter.
const LINK_TTL_MS = 15 * 60 * 1000;

function linkMac(unitId, exp, currentChatId) {
  return crypto
    .createHmac("sha256", env.jwtSecret)
    .update(`telegram-link|${unitId}|${exp}|${currentChatId || ""}`)
    .digest("base64url")
    .slice(0, 22);
}

export function createLinkToken(unitId, currentChatId, now = Date.now()) {
  const exp = (now + LINK_TTL_MS).toString(36);
  const token = `${exp}_${linkMac(unitId, exp, currentChatId)}_${unitId}`;
  return token.length <= 64 ? token : null;
}

export function parseLinkToken(token) {
  const m = String(token || "").match(/^([0-9a-z]+)_([A-Za-z0-9_-]{22})_(.+)$/);
  return m ? { exp: m[1], mac: m[2], unitId: m[3] } : null;
}

export function isLinkTokenValid(parsed, currentChatId, now = Date.now()) {
  if (!parsed || parseInt(parsed.exp, 36) < now) return false;
  const expected = Buffer.from(linkMac(parsed.unitId, parsed.exp, currentChatId));
  const actual = Buffer.from(parsed.mac);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

let botUsername = null;
let pollingActive = false;
let lastUpdateId = 0;

function describeNetworkError(err, timeoutMs) {
  if (err?.name === "TimeoutError") return `no response after ${timeoutMs / 1000}s (timeout)`;
  const cause = err?.cause;
  if (!cause) return err?.message || String(err);
  const reasons = (cause.errors?.length ? cause.errors : [cause]).map((e) =>
    [e.code, e.message].filter(Boolean).join(" ")
  );
  return `${err.message} (${reasons.join("; ")})`;
}

async function tgCall(method, payload = {}) {
  if (!env.telegramBotToken) return null;
  // A frozen connection must not hang forever. getUpdates is a long poll, so it gets its wait time on top.
  const timeoutMs = ((payload.timeout || 0) + 15) * 1000;
  let res, data;
  try {
    res = await fetch(`${env.telegramApiBase}/bot${env.telegramBotToken}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    data = await res.json();
  } catch (err) {
    throw new Error(`Telegram ${method} failed: ${describeNetworkError(err, timeoutMs)}`, { cause: err });
  }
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

export async function sendWaveAlertToHolder({ chatId, language, alertId, request, requesterUnitName, holderMatch }) {
  if (!env.telegramBotToken || !chatId) return null;
  const w = alertText(language);

  const text = [
    `🚨 <b>${w.urgent}</b>`,
    `<b>${w.from}:</b> ${escapeHtml(requesterUnitName)}`,
    `<b>${w.needed}:</b> ${escapeHtml(request.raw_query)} (${w.qty}: ${request.quantity})`,
    request.machine_name ? `<b>${w.machine}:</b> ${escapeHtml(request.machine_name)}` : null,
    holderMatch
      ? `<b>${w.yourPart}:</b> ${escapeHtml(holderMatch.partListed)} (${w.tiers[holderMatch.tier]}, ~${holderMatch.etaMin} min)`
      : w.ask,
    holderMatch?.tier >= 3 ? `⚠️ ${w.check}` : null,
    ``,
    w.tap,
  ].filter((x) => x !== null).join("\n");

  const row = [{ text: w.yes, callback_data: `alert:${alertId}:yes` }];
  if (request.quantity > 1) row.push({ text: w.partial, callback_data: `alert:${alertId}:partial` });
  row.push({ text: w.no, callback_data: `alert:${alertId}:no` });
  return sendTelegramMessage(chatId, text, { reply_markup: { inline_keyboard: [row] } });
}

export async function sendNoSupplierLeft({ chatId, language, partName }) {
  const w = alertText(language);
  return sendTelegramMessage(chatId, `🔎 ${w.exhausted} <b>${escapeHtml(partName)}</b>.\n${w.exhaustedNext}`);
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
    `<b>Part:</b> ${escapeHtml(partName)} × ${quantity}`,
    `<b>Pickup From:</b> ${escapeHtml(holderUnit.company_name || holderUnit.name)}`,
    holderUnit.address ? `<b>Address:</b> ${escapeHtml(holderUnit.address)}` : null,
    holderUnit.phone ? `<b>Phone:</b> ${escapeHtml(holderUnit.phone)}` : null,
    ``,
    `<b>4-Digit Pickup Code:</b> <code>${pickupCode}</code>`,
    `<i>Tell this code to the holder when you collect the part. They enter it to confirm the handover.</i>`,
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
    `<b>Part:</b> ${escapeHtml(partName)} × ${quantity}`,
    `<b>Requester:</b> ${escapeHtml(requesterUnit.company_name || requesterUnit.name)}`,
    requesterUnit.phone ? `<b>Phone:</b> ${escapeHtml(requesterUnit.phone)}` : null,
    ``,
    `When the runner arrives, ask for their <b>4-digit pickup code</b> and verify it in NextBay or send:`,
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
    ? `✅ <b>HANDOVER VERIFIED</b>\n<b>${escapeHtml(partName)} × ${quantity}</b> picked up from <b>${escapeHtml(otherUnitName)}</b>.\nOnce fitted, tap <b>Line Running</b> in NextBay to log downtime saved.`
    : `✅ <b>HANDOVER VERIFIED</b>\n<b>${escapeHtml(partName)} × ${quantity}</b> handed over to <b>${escapeHtml(otherUnitName)}</b>.`;

  return sendTelegramMessage(chatId, text);
}

export async function sendHandoverCompletedNotification({
  chatId,
  partName,
  downtimeMin,
  costSaved,
  fit,
  isRequester,
}) {
  if (!env.telegramBotToken || !chatId) return null;

  if (fit === "no" || fit === "other") {
    const what = fit === "no" ? "did not fit" : "was not needed in the end: the line was fixed another way";
    const next = isRequester ? "Return it to the supplier, or settle the payment, in NextBay." : "If it was already collected, its return or payment is listed in NextBay.";
    return sendTelegramMessage(chatId, `ℹ️ <b>${escapeHtml(partName)}</b> ${what}. ${next}`);
  }

  // A saving is shown only when the company gave its usual wait. We do not make one up.
  const saved = Number(costSaved) > 0 ? ` (about ₹${Number(costSaved).toLocaleString("en-IN")} saved against your usual wait)` : "";
  const text = isRequester
    ? `🟢 <b>LINE RUNNING!</b>\n<b>${escapeHtml(partName)}</b> fitted in <b>${downtimeMin} min</b>${saved}.`
    : `🟢 <b>BREAKDOWN RESOLVED</b>\n<b>${escapeHtml(partName)}</b> put the requester's line back up in <b>${downtimeMin} min</b>. A loan/settlement record has been logged.`;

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
    `<b>Part:</b> ${escapeHtml(partName)}`,
    `<b>From:</b> ${escapeHtml(lenderName)}`,
    `<b>Status:</b> ${timing}`,
    `Please mark it returned or settle payment in NextBay Loans.`,
  ].join("\n");

  return sendTelegramMessage(chatId, text);
}

async function linkChatWithToken(chatId, token) {
  const invalid = () =>
    sendTelegramMessage(
      chatId,
      `❌ This link is invalid or has expired. Open NextBay, tap the Telegram icon and use the fresh link shown there.`
    );

  const parsed = parseLinkToken(token);
  if (!parsed) return invalid();

  const { rows: current } = await query(`SELECT telegram_chat_id FROM units WHERE id = $1`, [parsed.unitId]);
  if (current.length === 0 || !isLinkTokenValid(parsed, current[0].telegram_chat_id)) return invalid();

  const { rows } = await query(
    `UPDATE units SET telegram_chat_id = $1
     WHERE id = $2 AND telegram_chat_id IS NOT DISTINCT FROM $3 AND sandbox_id IS NULL
     RETURNING id, company_name, name`,
    [String(chatId), parsed.unitId, current[0].telegram_chat_id]
  );
  if (rows.length === 0) return invalid();
  const u = rows[0];
  return sendTelegramMessage(
    chatId,
    `✅ Linked to <b>${escapeHtml(u.company_name)}</b> (${escapeHtml(u.name)}).\nYou will now receive urgent Line Down alerts &amp; pickup codes here.\n\nCommands:\n/alerts — open incoming requests\n/status — active line-down &amp; handover status\n/verify &lt;code&gt; — verify a runner's 4-digit pickup code\n/language — alerts in English, हिन्दी or मराठी`
  );
}

async function handleMessage(msg) {
  const chatId = msg?.chat?.id;
  if (!chatId) return;
  const text = String(msg.text || "").trim();

  if (text.startsWith("/start ")) {
    const unitId = text.slice(7).trim();
    if (unitId) return linkChatWithToken(chatId, unitId);
  }

  if (text.startsWith("/link ")) {
    const unitId = text.slice(6).trim();
    if (unitId) return linkChatWithToken(chatId, unitId);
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
        return sendTelegramMessage(chatId, `❌ ${escapeHtml(res.error)}`);
      }
      return sendTelegramMessage(
        chatId,
        `✅ Pickup code verified for <b>${escapeHtml(res.handover.partName)}</b>. Handover status is now <b>handed_over</b>.`
      );
    } catch (err) {
      return sendTelegramMessage(chatId, `❌ Verification failed: ${escapeHtml(err.message)}`);
    }
  }

  if (text === "/language") {
    return sendTelegramMessage(chatId, "Language / भाषा", {
      reply_markup: { inline_keyboard: [ALERT_LANGUAGES.map((l) => ({ text: LANGUAGE_NAMES[l], callback_data: `lang:${l}` }))] },
    });
  }

  if (!text.startsWith("/")) {
    const handled = await handlePromptAnswer(chatId, text);
    if (handled) return handled;
  }

  if (text === "/alerts") {
    const { rows: unitRows } = await query(
      `SELECT id, company_name FROM units WHERE telegram_chat_id = $1 LIMIT 1`,
      [String(chatId)]
    );
    if (unitRows.length === 0) {
      return sendTelegramMessage(chatId, `Link your unit first: open NextBay and tap the Telegram icon.`);
    }
    const unit = unitRows[0];
    const { rows: alerts } = await query(
      `SELECT wa.id, wa.status, r.raw_query, r.quantity,
              CASE WHEN me.unit_type = 'factory' THEN 'a nearby company' ELSE un.company_name END AS requester_name
       FROM wave_alerts wa
       JOIN units me ON me.id = wa.holder_unit_id
       JOIN requests r ON r.id = wa.request_id
       JOIN units un ON un.id = r.requester_unit_id
       WHERE wa.holder_unit_id = $1 AND wa.status IN ('sent', 'seen') AND r.status IN ('open', 'matched')
       ORDER BY wa.created_at DESC
       LIMIT 5`,
      [unit.id]
    );
    if (alerts.length === 0) {
      return sendTelegramMessage(chatId, `No open incoming alerts for <b>${escapeHtml(unit.company_name)}</b>.`);
    }
    const lines = alerts.map(
      (a, i) => `${i + 1}. <b>${escapeHtml(a.raw_query)}</b> (Qty ${a.quantity}) from ${escapeHtml(a.requester_name)} — [${a.status}]`
    );
    return sendTelegramMessage(chatId, `<b>Open Alerts:</b>\n${lines.join("\n")}`);
  }

  if (text === "/status") {
    const { rows: unitRows } = await query(
      `SELECT id, company_name FROM units WHERE telegram_chat_id = $1 LIMIT 1`,
      [String(chatId)]
    );
    if (unitRows.length === 0) {
      return sendTelegramMessage(chatId, `Link your unit first: open NextBay and tap the Telegram icon.`);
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
      return sendTelegramMessage(chatId, `All lines running at <b>${escapeHtml(unit.company_name)}</b>.`);
    }

    const parts = [];
    if (reqs.length > 0) {
      const lines = reqs.map((r) => `• <b>${escapeHtml(r.raw_query)}</b> (${escapeHtml(r.machine_name || "Line")}) — <i>${r.status}</i>`);
      parts.push(`<b>Active Requests:</b>\n${lines.join("\n")}`);
    }
    if (handovers.length > 0) {
      const hLines = handovers.map((h) => `• <b>${escapeHtml(h.raw_query)}</b> (<code>${h.id}</code>) — <i>${h.status}</i>`);
      parts.push(`<b>Active Handovers:</b>\n${hLines.join("\n")}`);
    }
    return sendTelegramMessage(chatId, parts.join("\n\n"));
  }

  return sendTelegramMessage(
    chatId,
    `👋 Welcome to <b>NextBay Bot</b>!\nYour Chat ID is <code>${chatId}</code>.\n\nTo receive urgent part alerts &amp; 4-digit pickup codes, open NextBay and tap the Telegram icon to get your one-time link.`
  );
}

const PROMPT_MINUTES = 30;
const LEND_DAYS = [1, 3, 7, 15];

/** Remembers that the next number typed in this chat answers a question about this alert. */
async function setPrompt(chatId, alertId, field) {
  await query(
    `INSERT INTO telegram_prompts (chat_id, alert_id, field, expires_at)
     VALUES ($1, $2, $3, NOW() + INTERVAL '${PROMPT_MINUTES} minutes')
     ON CONFLICT (chat_id) DO UPDATE SET alert_id = $2, field = $3, expires_at = EXCLUDED.expires_at`,
    [String(chatId), alertId, field]
  );
}
const clearPrompt = (chatId) => query(`DELETE FROM telegram_prompts WHERE chat_id = $1`, [String(chatId)]);

/** The alert, only if this chat is linked to the company the alert was sent to. */
async function loadAlertForChat(alertId, chatId) {
  const { rows } = await query(
    `SELECT wa.id, wa.holder_unit_id, wa.status, r.quantity, u.alert_language
     FROM wave_alerts wa
     JOIN requests r ON r.id = wa.request_id
     JOIN units u ON u.id = wa.holder_unit_id
     WHERE wa.id = $1 AND u.telegram_chat_id = $2`,
    [alertId, String(chatId ?? "")]
  );
  return rows[0] || null;
}

function askSellOrLend(chatId, alertId, w) {
  return sendTelegramMessage(chatId, w.sellOrLend, {
    reply_markup: { inline_keyboard: [[
      { text: w.sell, callback_data: `terms:${alertId}:sell` },
      { text: w.lend, callback_data: `terms:${alertId}:lend` },
    ]] },
  });
}

async function saveQuantity(chatId, alert, quantity, w) {
  await respondToWaveAlert({ alertId: alert.id, holderUnitId: alert.holder_unit_id, status: "partial", offeredTerms: { quantity } });
  await clearPrompt(chatId);
  return askSellOrLend(chatId, alert.id, w);
}

async function savePrice(chatId, alert, price, w) {
  await updateOfferTerms({ alertId: alert.id, holderUnitId: alert.holder_unit_id, terms: price === null ? { type: "sell", priceLater: true } : { type: "sell", price } });
  await clearPrompt(chatId);
  return sendTelegramMessage(chatId, `✅ ${w.done}\n${w.sold}: ${price === null ? w.priceLater : `₹${price.toLocaleString("en-IN")}`}`);
}

/** A plain number sent as a message: the answer to the last question, if one is open. */
async function handlePromptAnswer(chatId, text) {
  const { rows } = await query(
    `SELECT alert_id, field FROM telegram_prompts WHERE chat_id = $1 AND expires_at > NOW()`,
    [String(chatId)]
  );
  if (!rows[0]) return null;
  const alert = await loadAlertForChat(rows[0].alert_id, chatId);
  if (!alert) return null;
  const w = alertText(alert.alert_language);
  const number = text.replace(/[₹,\s]|rs\.?|\/-/gi, "");
  if (!/^\d{1,8}$/.test(number) || Number(number) < 1) return sendTelegramMessage(chatId, w.badNumber);
  try {
    if (rows[0].field === "quantity") {
      return await saveQuantity(chatId, alert, Math.min(Number(number), alert.quantity), w);
    }
    return await savePrice(chatId, alert, Number(number), w);
  } catch (err) {
    if (!err.status) throw err;
    await clearPrompt(chatId);
    return sendTelegramMessage(chatId, w.closed);
  }
}

async function handleCallbackQuery(cb) {
  const data = String(cb?.data || "");
  const chatId = cb?.message?.chat?.id;
  const answer = (text = "") => tgCall("answerCallbackQuery", { callback_query_id: cb.id, text });
  if (!chatId) return answer();
  // Buttons that were used are replaced by what was chosen, so they cannot be tapped twice.
  const freeze = (label) =>
    tgCall("editMessageReplyMarkup", {
      chat_id: chatId,
      message_id: cb.message.message_id,
      reply_markup: { inline_keyboard: [[{ text: label, callback_data: "noop" }]] },
    }).catch(() => {});

  const lang = data.match(/^lang:(\w+)$/)?.[1];
  if (lang) {
    if (!ALERT_LANGUAGES.includes(lang)) return answer();
    await query(`UPDATE units SET alert_language = $1 WHERE telegram_chat_id = $2`, [lang, String(chatId)]);
    await freeze(LANGUAGE_NAMES[lang]);
    return answer(alertText(lang).language);
  }

  const match = data.match(/^(alert|terms|days|qty):([^:]+):(\w+)$/);
  if (!match) return answer();
  const [, kind, alertId, choice] = match;
  const alert = await loadAlertForChat(alertId, chatId);
  if (!alert) return answer(alertText("en").notYours);
  const w = alertText(alert.alert_language);
  const ids = { alertId, holderUnitId: alert.holder_unit_id };

  try {
    if (kind === "alert" && choice === "yes") {
      // The Yes counts at once. Price or days follow, so the line does not wait for typing.
      await respondToWaveAlert({ ...ids, status: "yes" });
      await answer(w.yes);
      await freeze(w.yes);
      return await askSellOrLend(chatId, alertId, w);
    }
    if (kind === "alert" && choice === "no") {
      await respondToWaveAlert({ ...ids, status: "no" });
      await answer(w.declined);
      return await freeze(w.no);
    }
    if (kind === "alert" && choice === "partial") {
      await answer();
      await freeze(w.partial);
      await setPrompt(chatId, alertId, "quantity");
      const counts = Array.from({ length: Math.min(5, Math.max(1, alert.quantity - 1)) }, (_, i) => i + 1);
      return await sendTelegramMessage(chatId, w.howMany, {
        reply_markup: { inline_keyboard: [counts.map((n) => ({ text: String(n), callback_data: `qty:${alertId}:${n}` }))] },
      });
    }
    if (kind === "qty" && /^\d{1,3}$/.test(choice)) {
      await answer();
      await freeze(choice);
      return await saveQuantity(chatId, alert, Math.max(1, Math.min(Number(choice), alert.quantity)), w);
    }
    if (kind === "terms" && choice === "sell") {
      await updateOfferTerms({ ...ids, terms: { type: "sell", priceLater: true } });
      await answer();
      await freeze(w.sell);
      await setPrompt(chatId, alertId, "price");
      return await sendTelegramMessage(chatId, w.price, {
        reply_markup: { inline_keyboard: [[{ text: w.later, callback_data: `terms:${alertId}:later` }]] },
      });
    }
    if (kind === "terms" && choice === "later") {
      await answer();
      await freeze(w.later);
      return await savePrice(chatId, alert, null, w);
    }
    if (kind === "terms" && choice === "lend") {
      await updateOfferTerms({ ...ids, terms: { type: "lend" } });
      await answer();
      await freeze(w.lend);
      return await sendTelegramMessage(chatId, w.days, {
        reply_markup: { inline_keyboard: [LEND_DAYS.map((n) => ({ text: `${n} ${w.day}`, callback_data: `days:${alertId}:${n}` }))] },
      });
    }
    if (kind === "days" && LEND_DAYS.includes(Number(choice))) {
      await updateOfferTerms({ ...ids, terms: { type: "lend", returnDays: Number(choice) } });
      await answer();
      await freeze(`${choice} ${w.day}`);
      return await sendTelegramMessage(chatId, `✅ ${w.done}\n${w.lent}: ${choice} ${w.day}`);
    }
    return await answer();
  } catch (err) {
    if (!err.status) throw err;
    return answer(w.closed);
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
          // One bad update must not hold back the ones after it.
          try {
            if (upd.message) await handleMessage(upd.message);
            if (upd.callback_query) await handleCallbackQuery(upd.callback_query);
          } catch (err) {
            console.warn("[telegram] Update failed:", err.message);
          }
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

let startRetryTimer = null;

export async function startTelegramBot() {
  if (!env.telegramBotToken) {
    console.log("[telegram] TELEGRAM_BOT_TOKEN not set; bot disabled.");
    return null;
  }
  clearTimeout(startRetryTimer);
  if (pollingActive) return null;
  try {
    const me = await tgCall("getMe");
    botUsername = me.username;
    pollingActive = true;
    pollLoop();
    console.log(`[telegram] Bot @${botUsername} connected and polling.`);
    return me;
  } catch (err) {
    console.warn(`[telegram] Failed to initialize bot: ${err.message}. Retrying in 10s...`);
    startRetryTimer = setTimeout(startTelegramBot, 10_000);
    return null;
  }
}

export function stopTelegramBot() {
  pollingActive = false;
  clearTimeout(startRetryTimer);
}
