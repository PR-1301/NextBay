import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env.js";
import { createApprovalGate, invalidateApprovalCache } from "../src/middleware/approval.js";
import { approvedEmail, deniedEmail, sendEmail } from "../src/services/mailer.js";
import {
  gstinCheckChar,
  nameSimilarity,
  runAutoChecks,
  validateGstin,
  validateLicence,
  validateRegistration,
  validateUdyam,
} from "../src/services/registration.js";
import { createDocumentLink, sniffDocumentType, uploadDocument } from "../src/services/storage.js";
import { approvalView, reapplyState } from "../src/services/verification.js";

test("GSTIN: a known valid number passes and a changed digit fails", () => {
  assert.equal(validateGstin("27AAPFU0939F1ZV").ok, true);
  assert.equal(validateGstin(" 27aapfu0939f1zv ").ok, true, "lower case and spaces are tolerated");
  assert.equal(validateGstin("27AAPFU0939F1ZX").ok, false, "wrong check character");
  assert.equal(validateGstin("27AAPFU0939F1Z").ok, false, "too short");
  assert.equal(validateGstin("99ZZZZZ0000Z1ZZ").ok, false, "bad structure");
  assert.equal(validateGstin("50AAPFU0939F1Z" + gstinCheckChar("50AAPFU0939F1Z")).ok, false, "unknown state code");
});

test("Udyam and licence numbers are format-checked", () => {
  assert.equal(validateUdyam("udyam-mh-20-0012345").ok, true);
  assert.equal(validateUdyam("UDYAM-MH-20-12").ok, false);
  assert.equal(validateLicence("MH/FAC/2019/00456").ok, true);
  assert.equal(validateLicence("12").ok, false);
  assert.equal(validateRegistration("passport", "X").ok, false);
});

test("company names match even when Pvt/Ltd styles differ", () => {
  assert.ok(nameSimilarity("Vidarbha Precision Pvt. Ltd.", "VIDARBHA PRECISION PRIVATE LIMITED") >= 0.99);
  assert.ok(nameSimilarity("Sunrise Traders", "Moonlight Bearings") < 0.5);
  assert.equal(nameSimilarity("", "Anything"), 0);
});

function fakeQuery(map = {}) {
  return async (sql) => {
    for (const [needle, rows] of Object.entries(map)) if (sql.includes(needle)) return { rows };
    return { rows: [] };
  };
}

test("auto checks: clean details give a review checklist, a duplicate number fails", async () => {
  const base = { unitId: "u1", companyName: "Acme Works", regType: "gstin", regNumber: "27AAPFU0939F1ZV", email: "a@x.in", phone: "9876500001" };
  const clean = await runAutoChecks(base, fakeQuery());
  assert.equal(clean.checks.find((c) => c.key === "number_format").status, "pass");
  assert.equal(clean.checks.find((c) => c.key === "document").status, "skipped");
  assert.equal(clean.summary, "review");

  const dup = await runAutoChecks(base, fakeQuery({ "UPPER(reg_number)": [{ id: "u2", company_name: "Other Co" }] }));
  assert.equal(dup.checks.find((c) => c.key === "duplicate_number").status, "fail");
  assert.equal(dup.summary, "red");
});

test("auto checks compare the document with what was typed", async () => {
  const base = { unitId: "u1", companyName: "Acme Works Pvt Ltd", regType: "gstin", regNumber: "27AAPFU0939F1ZV", hasDocument: true };
  const good = await runAutoChecks({ ...base, document: { legalName: "ACME WORKS PRIVATE LIMITED", registrationNumber: "27AAPFU0939F1ZV" } }, fakeQuery());
  assert.equal(good.checks.find((c) => c.key === "document_number").status, "pass");
  assert.equal(good.checks.find((c) => c.key === "document_name").status, "pass");

  const bad = await runAutoChecks({ ...base, document: { legalName: "Totally Different Traders", registrationNumber: "29ABCDE1234F1Z5" } }, fakeQuery());
  assert.equal(bad.checks.find((c) => c.key === "document_number").status, "fail");
  assert.equal(bad.checks.find((c) => c.key === "document_name").status, "fail");

  const unread = await runAutoChecks({ ...base, document: null }, fakeQuery());
  assert.equal(unread.checks.find((c) => c.key === "document").status, "warn");
});

test("reapply rules: one more try, only after the wait", () => {
  const now = new Date("2026-01-20T00:00:00Z");
  const row = (over) => ({ approval_status: "denied", reapply_count: 0, reapply_after: "2026-01-25T00:00:00Z", decision_reason: "Blurry", ...over });

  assert.deepEqual(reapplyState(row(), now), { canReapply: false, finalDenial: false }, "too early");
  assert.deepEqual(reapplyState(row({ reapply_after: "2026-01-19T00:00:00Z" }), now), { canReapply: true, finalDenial: false });
  assert.deepEqual(reapplyState(row({ reapply_count: 1, reapply_after: null }), now), { canReapply: false, finalDenial: true });
  assert.deepEqual(reapplyState({ approval_status: "approved" }, now), { canReapply: false, finalDenial: false });

  const view = approvalView(row({ reapply_count: 1, reapply_after: null }), now);
  assert.equal(view.finalDenial, true);
  assert.equal(view.reapplyAfter, null);
  assert.equal(approvalView({ approval_status: "approved", decision_reason: "old" }, now).decisionReason, null);
});

function run(gate, headers = {}) {
  const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  let nextCalled = false;
  return gate({ headers }, res, (err) => { nextCalled = !err; }).then(() => ({ res, nextCalled }));
}

test("approval gate: only approved companies pass; no session passes through to normal auth", async () => {
  invalidateApprovalCache();
  const statuses = { "unit-ok": "approved", "unit-wait": "pending", "unit-no": "denied" };
  const gate = createApprovalGate({ lookup: async (id) => statuses[id] ?? null });
  const tokenFor = (unitId) => `Bearer ${jwt.sign({ sub: "u", unitId }, env.jwtSecret)}`;

  assert.equal((await run(gate, { authorization: tokenFor("unit-ok") })).nextCalled, true);
  const pending = await run(gate, { authorization: tokenFor("unit-wait") });
  assert.equal(pending.nextCalled, false);
  assert.equal(pending.res.code, 403);
  assert.equal(pending.res.body.code, "APPROVAL_REQUIRED");
  assert.equal((await run(gate, { authorization: tokenFor("unit-no") })).res.body.approvalStatus, "denied");
  assert.equal((await run(gate, {})).nextCalled, true, "no token is left for requireAuth to answer 401");
  assert.equal((await run(gate, { authorization: "Bearer not-a-token" })).nextCalled, true);

  statuses["unit-wait"] = "approved";
  invalidateApprovalCache("unit-wait");
  assert.equal((await run(gate, { authorization: tokenFor("unit-wait") })).nextCalled, true, "approval takes effect right after the cache is cleared");
});

test("email is optional: no key means nothing is sent and nothing throws", async () => {
  const saved = { key: env.brevoApiKey, sender: env.brevoSenderEmail };
  env.brevoApiKey = "";
  env.brevoSenderEmail = "";
  let called = false;
  const result = await sendEmail({ to: "a@x.in", subject: "Hi", html: "<p>x</p>" }, async () => { called = true; });
  assert.deepEqual(result, { sent: false, reason: "not-configured" });
  assert.equal(called, false);

  env.brevoApiKey = "test-key";
  env.brevoSenderEmail = "no-reply@example.com";
  let seen;
  const ok = await sendEmail({ to: "a@x.in", toName: "Asha", subject: "Hi", html: "<p>x</p>" }, async (url, init) => {
    seen = { url, init };
    return { ok: true, status: 201, text: async () => "" };
  });
  assert.equal(ok.sent, true);
  assert.equal(seen.url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(seen.init.headers["api-key"], "test-key");
  const body = JSON.parse(seen.init.body);
  assert.deepEqual(body.to, [{ email: "a@x.in", name: "Asha" }]);
  assert.equal(body.sender.email, "no-reply@example.com");

  const failed = await sendEmail({ to: "a@x.in", subject: "Hi", html: "x" }, async () => { throw new Error("offline"); });
  assert.equal(failed.sent, false, "a network failure is swallowed");
  env.brevoApiKey = saved.key;
  env.brevoSenderEmail = saved.sender;
});

test("email text escapes company input and never invents a contact address", () => {
  const denied = deniedEmail({ companyName: "<b>Evil</b>", contactName: "A", reason: "<script>x</script>", reapplyAfter: null });
  assert.ok(!denied.html.includes("<script>"));
  assert.ok(!denied.html.includes("<b>Evil</b>"));
  assert.ok(/support team by email/.test(denied.html));
  assert.ok(!/@/.test(denied.html));
  assert.ok(approvedEmail({ companyName: "Acme", contactName: "A" }).subject.includes("approved"));
});

test("document storage: file type by signature; optional when not configured", async () => {
  assert.equal(sniffDocumentType(Buffer.from("%PDF-1.7 ...")), "application/pdf");
  assert.equal(sniffDocumentType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(sniffDocumentType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d])), "image/png");
  assert.equal(sniffDocumentType(Buffer.from("MZ executable")), null);

  const saved = { url: env.supabaseUrl, key: env.supabaseServiceKey };
  env.supabaseUrl = "";
  env.supabaseServiceKey = "";
  assert.equal(await uploadDocument({ unitId: "u1", buffer: Buffer.from("x"), mimeType: "image/png" }), null);
  assert.equal(await createDocumentLink("u1/a.png"), null);

  env.supabaseUrl = "https://proj.supabase.co";
  env.supabaseServiceKey = "service-key";
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    if (url.includes("/object/sign/")) return { ok: true, json: async () => ({ signedURL: "/object/sign/company-documents/u1/a.png?token=abc" }) };
    return { ok: true, text: async () => "" };
  };
  const stored = await uploadDocument({ unitId: "u1", buffer: Buffer.from("x"), mimeType: "image/png" }, fakeFetch);
  assert.match(stored, /^u1\/\d+-[0-9a-f]{8}\.png$/);
  assert.equal(calls[0].init.headers.Authorization, "Bearer service-key");
  assert.ok(calls[0].url.startsWith("https://proj.supabase.co/storage/v1/object/company-documents/u1/"));

  const link = await createDocumentLink(stored, 300, fakeFetch);
  assert.equal(link, "https://proj.supabase.co/storage/v1/object/sign/company-documents/u1/a.png?token=abc");
  assert.deepEqual(JSON.parse(calls[1].init.body), { expiresIn: 300 });
  env.supabaseUrl = saved.url;
  env.supabaseServiceKey = saved.key;
});
