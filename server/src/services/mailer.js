import { env } from "../config/env.js";

/**
 * Optional email through Brevo. Never throws and never reports to the user:
 * with no API key it does nothing, and every outcome is only logged on the server.
 */

export function isEmailConfigured() {
  return Boolean(env.brevoApiKey && env.brevoSenderEmail);
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export async function sendEmail({ to, toName, subject, html }, fetchFn = fetch) {
  if (!to) {
    console.log(`[email] skipped "${subject}": no recipient address`);
    return { sent: false, reason: "no-recipient" };
  }
  if (!isEmailConfigured()) {
    console.log(`[email] skipped "${subject}" to ${to}: email service not configured`);
    return { sent: false, reason: "not-configured" };
  }
  try {
    const res = await fetchFn("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": env.brevoApiKey, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: env.brevoSenderName, email: env.brevoSenderEmail },
        to: [{ email: to, ...(toName ? { name: toName } : {}) }],
        subject,
        htmlContent: html,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.warn(`[email] failed "${subject}" to ${to}: ${res.status} ${detail.slice(0, 200)}`);
      return { sent: false, reason: `http-${res.status}` };
    }
    console.log(`[email] sent "${subject}" to ${to}`);
    return { sent: true };
  } catch (err) {
    console.warn(`[email] failed "${subject}" to ${to}: ${err.message}`);
    return { sent: false, reason: "network" };
  }
}

export function approvedEmail({ companyName, contactName }) {
  return {
    subject: "Your NextBay company is approved",
    html: `<p>Hello ${esc(contactName)},</p>
<p><b>${esc(companyName)}</b> has been approved on NextBay. You can now sign in and use the network.</p>
<p>Thank you,<br/>NextBay</p>`,
  };
}

export function deniedEmail({ companyName, contactName, reason, reapplyAfter }) {
  const when = reapplyAfter
    ? `<p>You can update your details and apply again after <b>${esc(new Date(reapplyAfter).toDateString())}</b>.</p>`
    : `<p>If you are a genuine business and need help, please contact our support team by email.</p>`;
  return {
    subject: "Update on your NextBay company request",
    html: `<p>Hello ${esc(contactName)},</p>
<p>We could not approve <b>${esc(companyName)}</b> yet.</p>
<p><b>Reason:</b> ${esc(reason)}</p>
${when}
<p>Thank you,<br/>NextBay</p>`,
  };
}
