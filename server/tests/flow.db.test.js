import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { execFileSync } from "node:child_process";

/**
 * Runs only against a throwaway database on this computer:
 *   TEST_DATABASE_URL=postgres://postgres:...@127.0.0.1:5432/nb_test npm test
 */
const url = process.env.TEST_DATABASE_URL || "";
const local = url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
const opts = { skip: local ? false : "set TEST_DATABASE_URL to a local throwaway database" };

let q, wave, alerts, handover, demo, matcher, bot, server;
const sent = [];
const updates = [];
let updateId = 0;
const tag = `t${Date.now().toString(36)}`;
const id = (x) => `${tag}-${x}`;

before(async () => {
  if (!local) return;
  // A stand-in for Telegram on this computer.
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", async () => {
      const method = req.url.split("/").pop();
      const payload = body ? JSON.parse(body) : {};
      let result = true;
      if (method === "getMe") result = { username: "fake_bot" };
      else if (method === "getUpdates") {
        if (!updates.length) await new Promise((r) => setTimeout(r, 20));
        result = updates.splice(0);
      } else {
        sent.push({ method, ...payload });
        result = { message_id: sent.length };
      }
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ ok: true, result }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  Object.assign(process.env, {
    DATABASE_URL: url, DATABASE_URL_POOLED: url, JWT_SECRET: "local-only-test-secret-0123456789abcdef",
    TELEGRAM_BOT_TOKEN: "fake", TELEGRAM_API_BASE: `http://127.0.0.1:${server.address().port}`, GROQ_API: "", GROQ_API_KEY: "",
  });
  execFileSync(process.execPath, ["src/db/init.js"], { env: process.env, stdio: "ignore" });
  const db = await import("../src/db/pool.js");
  await db.ensureAuthSchema();
  q = async (sql, params) => (await db.query(sql, params)).rows;
  wave = await import("../src/services/waveService.js");
  alerts = await import("../src/services/alertService.js");
  handover = await import("../src/services/handoverService.js");
  demo = await import("../src/services/demoService.js");
  matcher = await import("../src/services/matcher.js");
  bot = await import("../src/services/telegramBot.js");
  await bot.startTelegramBot();

  // Eleven companies far from every other row in the database.
  await unit("factory", { hourly: 6000 });
  for (let i = 0; i < 6; i += 1) {
    await unit(`s${i}`, { type: "dealer", km: 1 + i, chat: `${tag}${i}` });
    await stock(`s${i}`, "SKF 6205-2RS1 bearing");
  }
  await unit("wide", { type: "dealer", km: 80 });
  await stock("wide", "NTN 6205LLU bearing");
  await unit("unlisted", { type: "dealer", km: 9 });
});

after(async () => {
  if (!local) return;
  bot.stopTelegramBot();
  web?.listener.closeAllConnections();
  web?.listener.close();
  await q(`DELETE FROM admins WHERE id = $1`, [id("admin")]);
  await q(`DELETE FROM units WHERE id LIKE $1`, [`${tag}-%`]);
  await q(`DELETE FROM part_links WHERE relation = 'reported'`);
  const { pool } = await import("../src/db/pool.js");
  server.closeAllConnections();
  server.close();
  setTimeout(() => pool.end(), 200);
});

async function unit(name, { type = "factory", km = 0, chat = null, hourly = 0 } = {}) {
  await q(
    `INSERT INTO units (id, company_name, name, unit_type, lat, lng, telegram_chat_id, hourly_downtime_cost, approval_status)
     VALUES ($1, $1, $1, $2, $3, 95, $4, $5, 'approved')`,
    [id(name), type, 40 + km / 111, chat, hourly]
  );
}
async function stock(name, text) {
  const { normalizePartDeterministic } = await import("../src/services/partNormalizer.js");
  const { cleanedName, partKey: k } = normalizePartDeterministic(text);
  await q(
    `INSERT INTO stock_items (id, unit_id, raw_text, cleaned_name, category, part_code, dimensions, variant, brand, quantity, shared)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 5, TRUE)`,
    [id(`stk-${name}`), id(name), text, cleanedName, k.category, k.code, k.dimensions, k.variant, k.brand]
  );
}
let n = 0;
async function request({ quantity = 1, usual = null, text = "SKF 6205-2RS bearing" } = {}) {
  const rows = await q(
    `INSERT INTO requests (id, requester_unit_id, raw_query, quantity, status, usual_wait_min) VALUES ($1, $2, $3, $4, 'matched', $5) RETURNING *`,
    [id(`req${(n += 1)}`), id("factory"), text, quantity, usual]
  );
  return rows[0];
}
const alertsOf = (requestId) => q(`SELECT * FROM wave_alerts WHERE request_id = $1 ORDER BY wave_number, created_at`, [requestId]);
const stage = async (requestId) => (await q(`SELECT search_stage, next_wave_at, wave_count, search_radius_km FROM requests WHERE id = $1`, [requestId]))[0];
const due = (requestId) => q(`UPDATE requests SET next_wave_at = NOW() - INTERVAL '1 second' WHERE id = $1`, [requestId]);
async function until(check, what) {
  for (let i = 0; i < 150; i += 1) {
    const value = await check();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 20));
  }
  assert.fail(`timed out waiting for ${what}`);
}

test("a due wave goes out once even when many servers try together", opts, async () => {
  const r = await request();
  await wave.dispatchWave({ requestRow: r, waveNumber: 1 });
  assert.equal((await alertsOf(r.id)).length, 4);

  assert.equal((await wave.advanceRequest(r.id)).stage, null, "nothing happens before the wait is over");
  await due(r.id);
  await Promise.all(Array.from({ length: 8 }, () => wave.advanceRequest(r.id)));
  const list = await alertsOf(r.id);
  assert.equal(new Set(list.map((a) => a.holder_unit_id)).size, list.length, "nobody is asked twice");
  assert.equal((await stage(r.id)).wave_count, 2);
  assert.equal(list.length, 6);

  // Keeps going: wider circle, then dealers who do not list the part, then says nobody is left.
  await due(r.id);
  await wave.escalateDueWaves();
  assert.equal((await stage(r.id)).search_radius_km, 100);
  await due(r.id);
  await wave.escalateDueWaves();
  assert.equal((await stage(r.id)).search_stage, "asking");
  assert.ok((await alertsOf(r.id)).some((a) => a.kind === "ask" && a.holder_unit_id === id("unlisted")));
  await due(r.id);
  await wave.escalateDueWaves();
  const end = await stage(r.id);
  assert.equal(end.search_stage, "exhausted");
  assert.equal(end.next_wave_at, null, "no countdown is left running");
});

test("a Yes stops the timer, and everyone saying No moves on at once", opts, async () => {
  const r = await request();
  const first = await wave.dispatchWave({ requestRow: r, waveNumber: 1 });
  await Promise.all(first.slice(1).map((a) => alerts.respondToWaveAlert({ alertId: a.id, holderUnitId: a.holder_unit_id, status: "no" })));
  assert.equal((await stage(r.id)).wave_count, 1, "one supplier has not answered yet");
  await alerts.respondToWaveAlert({ alertId: first[0].id, holderUnitId: first[0].holder_unit_id, status: "no" });
  assert.equal((await stage(r.id)).wave_count, 2);

  const second = (await alertsOf(r.id)).find((a) => a.wave_number === 2);
  await alerts.respondToWaveAlert({ alertId: second.id, holderUnitId: second.holder_unit_id, status: "yes" });
  await due(r.id);
  await wave.escalateDueWaves();
  assert.equal((await stage(r.id)).wave_count, 2);
});

test("a supplier who cancels is recorded, and the search goes on", opts, async () => {
  const r = await request({ usual: 600 });
  const [only] = await wave.dispatchWave({ requestRow: r, waveNumber: 1, holderIds: [(await import("../src/services/privacy.js")).holderRef(r.id, id("s0"))] });
  assert.equal(only.holder_unit_id, id("s0"));
  await alerts.respondToWaveAlert({ alertId: only.id, holderUnitId: id("s0"), status: "yes", offeredTerms: { type: "sell", price: 450 } });
  const accepted = await handover.acceptRequestOffer({ requestId: r.id, requesterUnitId: id("factory"), alertId: only.id });
  await handover.cancelHandover({ handoverId: accepted.handover.id, actorUnitId: id("s0") });
  const list = await alertsOf(r.id);
  assert.ok(list.find((a) => a.id === only.id).withdrawn_at);
  assert.equal((await stage(r.id)).wave_count, 2);
  assert.ok(list.length > 1, "the next suppliers were asked");

  // The next supplier finishes the job: savings use the company's own figures, and the swap is remembered.
  const next = list.find((a) => a.wave_number === 2);
  await alerts.respondToWaveAlert({ alertId: next.id, holderUnitId: next.holder_unit_id, status: "yes", offeredTerms: { type: "sell", priceLater: true } });
  const second = await handover.acceptRequestOffer({ requestId: r.id, requesterUnitId: id("factory"), alertId: next.id });
  assert.equal(second.handover.terms.price, null, "a price that is not agreed is not shown as zero");
  await handover.verifyHandoverCode({ handoverId: second.handover.id, actorUnitId: next.holder_unit_id, code: second.pickupCode });
  const done = await handover.completeHandover({ handoverId: second.handover.id, actorUnitId: id("factory") });
  assert.ok(Math.abs(done.costSaved - 60000) <= 200, `600 min at 6000 per hour, got ${done.costSaved}`);
});

test("a swap that worked, or did not, is remembered for the next company", opts, async () => {
  await unit("fag", { type: "dealer", km: 2 });
  await stock("fag", "FAG 6207-2RSR bearing");
  const run = async (solvedByPart, partFit) => {
    const r = await request({ text: "SKF 6207-2RS1" });
    const [a] = await wave.dispatchWave({ requestRow: r, waveNumber: 1 });
    await alerts.respondToWaveAlert({ alertId: a.id, holderUnitId: a.holder_unit_id, status: "yes", offeredTerms: { type: "sell", price: 1 } });
    const h = await handover.acceptRequestOffer({ requestId: r.id, requesterUnitId: id("factory"), alertId: a.id });
    await handover.verifyHandoverCode({ handoverId: h.handover.id, actorUnitId: a.holder_unit_id, code: h.pickupCode });
    await handover.completeHandover({ handoverId: h.handover.id, actorUnitId: id("factory"), solvedByPart, partFit });
  };
  await run(true, null);
  await run(false, "no");
  const [link] = await q(`SELECT * FROM part_links WHERE relation = 'reported'`);
  assert.deepEqual([link.confirmed_count, link.not_fit_count], [1, 1]);
  const { holders } = await matcher.findMatchesForRequest({ requesterUnitId: id("factory"), rawQuery: "SKF 6207-2RS1" });
  assert.equal(holders[0].link.confirmed, 1);
  assert.equal(holders[0].link.notFit, 1);
  const fits = await q(`SELECT part_fit FROM handovers h JOIN requests r ON r.id = h.request_id WHERE r.raw_query = 'SKF 6207-2RS1' AND r.id LIKE $1 ORDER BY h.created_at`, [`${tag}-%`]);
  assert.deepEqual(fits.map((x) => x.part_fit), ["yes", "no"], "a part that did not fit is not recorded as a success");
});

test("Telegram: Yes, then a price typed as a number", opts, async () => {
  const r = await request({ quantity: 3 });
  await wave.dispatchWave({ requestRow: r, waveNumber: 1 });
  const a = (await alertsOf(r.id)).find((x) => x.holder_unit_id === id("s1"));
  const chat = { id: `${tag}1` };
  await until(() => sent.find((m) => m.method === "sendMessage" && JSON.stringify(m).includes(`alert:${a.id}:yes`)), "the alert");
  const tap = (data, from = chat) => updates.push({ update_id: (updateId += 1), callback_query: { id: "c", data, message: { message_id: 1, chat: from } } });
  const type = (text) => updates.push({ update_id: (updateId += 1), message: { chat, text } });
  const row = async () => (await q(`SELECT * FROM wave_alerts WHERE id = $1`, [a.id]))[0];

  tap(`alert:${a.id}:yes`, { id: `${tag}2` });
  tap(`alert:${a.id}:yes`);
  await until(async () => (await row()).status === "yes", "the yes");
  assert.equal(sent.filter((m) => m.method === "answerCallbackQuery" && /does not belong/.test(m.text)).length, 1, "another company's chat is refused");

  tap(`terms:${a.id}:sell`);
  await until(async () => (await row()).offered_terms?.priceLater, "sell");
  type("about five hundred");
  type("Rs 1,450/-");
  await until(async () => (await row()).offered_terms?.price === 1450, "the price");

  tap(`terms:${a.id}:lend`);
  tap(`days:${a.id}:7`);
  await until(async () => (await row()).offered_terms?.returnDays === 7, "the days");
  assert.equal((await row()).offered_terms.type, "lend");
});

test("Telegram: only some, in the company's language", opts, async () => {
  const chat = { id: `${tag}3` };
  updates.push({ update_id: (updateId += 1), callback_query: { id: "c", data: "lang:mr", message: { message_id: 1, chat } } });
  await until(async () => (await q(`SELECT alert_language FROM units WHERE id = $1`, [id("s3")]))[0].alert_language === "mr", "the language");
  const r = await request({ quantity: 4 });
  await wave.dispatchWave({ requestRow: r, waveNumber: 1 });
  const a = (await alertsOf(r.id)).find((x) => x.holder_unit_id === id("s3"));
  const message = await until(() => sent.find((m) => JSON.stringify(m).includes(`alert:${a.id}:partial`)), "the alert");
  assert.match(message.text, /तातडीचे/);
  updates.push({ update_id: (updateId += 1), callback_query: { id: "c", data: `alert:${a.id}:partial`, message: { message_id: 1, chat } } });
  await until(async () => (await q(`SELECT 1 FROM telegram_prompts WHERE chat_id = $1`, [chat.id])).length, "the question");
  updates.push({ update_id: (updateId += 1), message: { chat, text: "2" } });
  const row = await until(async () => (await q(`SELECT * FROM wave_alerts WHERE id = $1 AND status = 'partial'`, [a.id]))[0], "the partial");
  assert.equal(row.offered_terms.quantity, 2);
});

test("demo companies never meet real ones, never reach Telegram, and only old demos are deleted", opts, async () => {
  const before = (await q(`SELECT COUNT(*)::int AS n FROM units WHERE sandbox_id IS NULL OR sandbox_id = 'legacy-demo'`))[0].n;
  const a = await demo.createSandbox();
  const b = await demo.createSandbox();
  const factory = a.companies.find((c) => c.key === "factory");
  const { holders } = await matcher.findMatchesForRequest({ requesterUnitId: factory.unitId, rawQuery: "NTN 6205LLU" });
  assert.ok(holders.length > 0 && holders.every((h) => h.unitId.startsWith(a.sandboxId)));
  const real = await matcher.findMatchesForRequest({ requesterUnitId: id("factory"), rawQuery: "SKF 6205-2RS1", radiusKm: 20000 });
  assert.ok(real.holders.every((h) => !h.unitId.startsWith("sbx-")));

  await q(`UPDATE units SET telegram_chat_id = $1 WHERE id = $2`, [`${tag}demo`, `${a.sandboxId}-dealer`]);
  const [r] = await q(
    `INSERT INTO requests (id, requester_unit_id, raw_query, status) VALUES ($1, $2, 'NTN 6205LLU', 'matched') RETURNING *`,
    [`${a.sandboxId}-r`, factory.unitId]
  );
  assert.ok((await wave.dispatchWave({ requestRow: r, waveNumber: 1 })).length > 0);
  await new Promise((done) => setTimeout(done, 100));
  assert.equal(sent.filter((m) => m.chat_id === `${tag}demo`).length, 0);

  await q(`UPDATE units SET created_at = NOW() - INTERVAL '25 hours' WHERE sandbox_id = $1`, [a.sandboxId]);
  await demo.cleanupSandboxes();
  const left = await q(`SELECT DISTINCT sandbox_id FROM units WHERE sandbox_id = ANY($1)`, [[a.sandboxId, b.sandboxId]]);
  assert.deepEqual(left.map((x) => x.sandbox_id), [b.sandboxId]);
  await demo.cleanupSandboxes(-1);
  assert.equal((await q(`SELECT COUNT(*)::int AS n FROM units WHERE sandbox_id IS NULL OR sandbox_id = 'legacy-demo'`))[0].n, before);
});

// ---- Company approval, through the real server ----

let web;
async function openWeb() {
  if (web) return web;
  process.env.VERCEL = "1"; // index.js then hands over the app without starting its own server and timers
  const { default: app } = await import("../src/index.js");
  const { hashPassword, signAuthToken } = await import("../src/middleware/auth.js");
  const listener = await new Promise((r) => {
    const s = app.listen(0, "127.0.0.1", () => r(s));
  });
  const base = `http://127.0.0.1:${listener.address().port}`;
  const call = (headers) => async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...headers }, body: body && JSON.stringify(body) });
    return { status: res.status, body: await res.json(), cookie: res.headers.getSetCookie()[0]?.split(";")[0] };
  };
  await q(`INSERT INTO admins (id, username, password_hash) VALUES ($1, $1, $2)`, [id("admin"), hashPassword("only-for-this-test")]);
  const { cookie } = await call({})("POST", "/api/admin/login", { username: id("admin"), password: "only-for-this-test" });
  const as = (name) => {
    const headers = { Authorization: `Bearer ${signAuthToken({ id: id(`${name}-user`), unit_id: id(name), name })}` };
    return Object.assign(call(headers), { headers });
  };
  web = { listener, base, admin: call({ Cookie: cookie }), as };
  return web;
}
const approvalOf = async (name) => (await q(`SELECT * FROM units WHERE id = $1`, [id(name)]))[0];

test("denying a supplier withdraws its answers, frees the buyer, and ends its live updates", opts, async () => {
  const { base, admin, as } = await openWeb();
  await unit("gone", { type: "dealer", km: 1 });
  await stock("gone", "SKF 6205-2RS1 bearing");
  await unit("buyer2");
  const { holderRef } = await import("../src/services/privacy.js");
  const ask = async (buyer) => {
    const r = await request();
    if (buyer !== "factory") await q(`UPDATE requests SET requester_unit_id = $2 WHERE id = $1`, [r.id, id(buyer)]);
    const row = (await q(`SELECT * FROM requests WHERE id = $1`, [r.id]))[0];
    const [a] = await wave.dispatchWave({ requestRow: row, waveNumber: 1, holderIds: [holderRef(r.id, id("gone"))] });
    return { r, a };
  };
  const waiting = await ask("factory");
  const offered = await ask("factory");
  await alerts.respondToWaveAlert({ alertId: offered.a.id, holderUnitId: id("gone"), status: "yes" });
  const booked = await ask("buyer2");
  await alerts.respondToWaveAlert({ alertId: booked.a.id, holderUnitId: id("gone"), status: "yes" });
  await handover.acceptRequestOffer({ requestId: booked.r.id, requesterUnitId: id("buyer2"), alertId: booked.a.id });

  const stream = await fetch(`${base}/api/events`, { headers: as("gone").headers });
  const received = stream.text();
  assert.equal((await admin("POST", `/api/admin/companies/${id("gone")}/deny`, { reason: "Licence expired" })).status, 200);
  assert.match(await received, /approval:changed/, "the open app is told, then the stream ends");

  for (const { r, a } of [waiting, offered, booked]) {
    const list = await alertsOf(r.id);
    assert.equal(list.find((x) => x.id === a.id).status, "no");
    assert.ok(list.length > 1, "the next suppliers were asked at once");
  }
  assert.equal((await q(`SELECT status FROM requests WHERE id = $1`, [booked.r.id]))[0].status, "matched", "the buyer's request is open again");
  await assert.rejects(alerts.respondToWaveAlert({ alertId: waiting.a.id, holderUnitId: id("gone"), status: "yes" }), { status: 409 });
  assert.equal((await as("gone")("GET", "/api/stock")).status, 403);

  // Approved again: the answer can still be changed to yes.
  assert.equal((await admin("POST", `/api/admin/companies/${id("gone")}/approve`)).status, 200);
  await alerts.respondToWaveAlert({ alertId: waiting.a.id, holderUnitId: id("gone"), status: "yes" });
});

test("denying a factory stops the search for it", opts, async () => {
  const { admin } = await openWeb();
  await unit("stopped");
  const r = await request();
  await q(`UPDATE requests SET requester_unit_id = $2 WHERE id = $1`, [r.id, id("stopped")]);
  await wave.dispatchWave({ requestRow: (await q(`SELECT * FROM requests WHERE id = $1`, [r.id]))[0], waveNumber: 1 });
  const before = await alertsOf(r.id);
  await admin("POST", `/api/admin/companies/${id("stopped")}/deny`, { reason: "Not a real company" });
  assert.equal((await q(`SELECT status FROM requests WHERE id = $1`, [r.id]))[0].status, "cancelled");
  assert.ok((await alertsOf(r.id)).every((a) => a.status === "expired"));

  // Even if a request were left open, neither the timer nor a direct step asks anyone for it.
  await q(`UPDATE requests SET status = 'open', next_wave_at = NOW() - INTERVAL '1 minute' WHERE id = $1`, [r.id]);
  await wave.escalateDueWaves();
  await wave.advanceRequest(r.id, { force: true });
  assert.equal((await alertsOf(r.id)).length, before.length);
  await q(`UPDATE requests SET status = 'cancelled' WHERE id = $1`, [r.id]);
});

test("a company without a location is approved only after an admin places it", opts, async () => {
  const { admin, as } = await openWeb();
  await unit("lost");
  await q(`UPDATE units SET lat = NULL, lng = NULL, approval_status = 'pending' WHERE id = $1`, [id("lost")]);
  const path = `/api/admin/companies/${id("lost")}`;
  assert.equal((await admin("POST", `${path}/approve`)).body.code, "LOCATION_REQUIRED");
  assert.equal((await approvalOf("lost")).approval_status, "pending");
  assert.equal((await as("lost")("POST", `${path}/location`, { lat: 18.6, lng: 73.8 })).status, 401, "only an admin can do this");
  for (const bad of [{ lat: 51.5, lng: -0.1 }, { lat: "18.6", lng: 73.8 }, { lat: null, lng: null }, {}]) {
    assert.equal((await admin("POST", `${path}/location`, bad)).status, 400);
  }
  const placed = await admin("POST", `${path}/location`, { lat: 18.6, lng: 73.8 });
  assert.equal(placed.body.company.autoChecks.checks.find((c) => c.key === "location").status, "pass");
  assert.equal((await admin("POST", `${path}/approve`)).status, 200);
  assert.equal((await approvalOf("lost")).lat, 18.6);
});

test("two companies cannot both be approved with one registration number", opts, async () => {
  const { admin } = await openWeb();
  for (const name of ["real", "copy"]) {
    await unit(name);
    await q(`UPDATE units SET approval_status = 'denied', reg_number = $2 WHERE id = $1`, [id(name), name === "real" ? `${tag}-REG` : `${tag}-reg`]);
  }
  assert.equal((await admin("POST", `/api/admin/companies/${id("real")}/approve`)).status, 200);
  const second = await admin("POST", `/api/admin/companies/${id("copy")}/approve`);
  assert.equal(second.status, 409);
  assert.match(second.body.error, new RegExp(id("real")), "the admin sees which company has it");
  assert.equal((await approvalOf("copy")).approval_status, "denied");
  await admin("POST", `/api/admin/companies/${id("real")}/deny`, { reason: "Wrong one" });
  assert.equal((await admin("POST", `/api/admin/companies/${id("copy")}/approve`)).status, 200);
});

test("a denied company can correct its name and address, once", opts, async () => {
  const { as } = await openWeb();
  await unit("fix");
  await q(
    `UPDATE units SET approval_status = 'denied', reapply_after = NOW() - INTERVAL '1 minute', reg_type = 'licence', reg_number = $2, email = 'fix@example.com',
            address_line = 'Plot 1', city = 'Pune', state = 'Maharashtra', pincode = '411019' WHERE id = $1`,
    [id("fix"), `LIC-${tag}`]
  );
  const realFetch = globalThis.fetch;
  let lookups = 0;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.startsWith("http://127.0.0.1")) return realFetch(url, init);
    lookups += 1;
    if (u.includes("postalpincode")) {
      const ok = !u.endsWith("999999");
      return Response.json([ok ? { Status: "Success", PostOffice: [{ Name: "Nashik", District: "Nashik", State: "Maharashtra" }] } : { Status: "Error", PostOffice: null }]);
    }
    return Response.json([{ lat: "19.99", lon: "73.78", display_name: "Nashik, Maharashtra, India", address: { state: "Maharashtra" } }]);
  };
  try {
    const send = (body) => as("fix")("POST", "/api/auth/verification/resubmit", body);
    const address = { addressLine: "Plot 9, Ambad", city: "Nashik", state: "Maharashtra", pincode: "422010" };
    assert.equal((await send({ ...address, pincode: "999999" })).status, 400);
    assert.equal((await send({ companyName: "  " })).status, 400);
    assert.equal((await approvalOf("fix")).approval_status, "denied", "a mistake does not use up the only try");

    const both = await Promise.all([send({ companyName: "Fixed Works", ...address }), send({ companyName: "Fixed Works", ...address })]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], "a double click counts once");
    const row = await approvalOf("fix");
    assert.deepEqual([row.company_name, row.name, row.city, row.lat, row.approval_status, row.reapply_count], ["Fixed Works", "Fixed Works", "Nashik", 19.99, "pending", 1]);
    assert.equal(row.address, "Plot 9, Ambad, Nashik, Maharashtra 422010");

    // Unchanged address: the place an admin chose is kept.
    await q(`UPDATE units SET approval_status = 'denied', reapply_after = NOW(), reapply_count = 0, lat = 20.01, geo_precision = 'admin' WHERE id = $1`, [id("fix")]);
    lookups = 0;
    assert.equal((await send({ companyName: "Fixed Works", ...address })).status, 200);
    assert.deepEqual([(await approvalOf("fix")).lat, lookups], [20.01, 0]);
  } finally {
    globalThis.fetch = realFetch;
  }
});
