import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { errorHandler } from "../src/middleware/errors.js";
import { createRateLimiter } from "../src/middleware/security.js";
import authRoutes from "../src/routes/auth.js";
import { clampInt, cleanText, parseAmount } from "../src/services/input.js";

/** Starts a tiny app on a random port and returns a fetch helper. None of these requests reach the database. */
async function serve(setup) {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  setup(app);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, headers = {}) =>
    fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  return { post, base, close: () => new Promise((r) => server.close(r)) };
}

const validSignup = {
  username: "acme.works",
  password: "secret-pass-1",
  companyName: "Acme Works",
  contactName: "Asha Rao",
  email: "asha@acme.in",
  regType: "gstin",
  regNumber: "27AAPFU0939F1ZV",
  addressLine: "Plot 12, Phase 2",
  city: "Pune",
  state: "Maharashtra",
  pincode: "411026",
};

test("cleanText and clampInt keep input bounded", () => {
  assert.equal(cleanText("  hello  ", 10), "hello");
  assert.equal(cleanText("abcdef", 3), "abc");
  assert.equal(cleanText({ a: 1 }), "");
  assert.equal(cleanText(42), "");
  assert.equal(clampInt("5", 1, 10), 5);
  assert.equal(clampInt("9999999", 1, 100), 100);
  assert.equal(clampInt("-4", 1, 100), 1);
  assert.equal(clampInt("abc", 1, 100), 1);
});

test("signup refuses non-string, oversized and malformed fields before touching the database", async () => {
  const api = await serve((app) => app.use("/api/auth", authRoutes));
  try {
    const bad = [
      [{ companyName: 12345 }, /companyName/],
      [{ companyName: { a: 1 }, unitName: undefined }, /companyName/],
      [{ contactName: ["x"] }, /contactName/],
      [{ password: ["abcdefg"] }, /password/],
      [{ password: "x".repeat(129) }, /128/],
      [{ username: "u".repeat(41) }, /username/],
      [{ companyName: "C".repeat(121) }, /too long/],
      [{ phone: "call me maybe" }, /phone/],
    ];
    for (const [patch, pattern] of bad) {
      const res = await api.post("/api/auth/signup", { ...validSignup, ...patch });
      const body = await res.json();
      assert.equal(res.status, 400, JSON.stringify(patch));
      assert.match(body.error, pattern, JSON.stringify(patch));
    }
  } finally {
    await api.close();
  }
});

test("login refuses non-string and oversized credentials without a database lookup", async () => {
  const api = await serve((app) => app.use("/api/auth", authRoutes));
  try {
    for (const body of [
      { username: ["a"], password: "secret-pass-1" },
      { username: "acme", password: { $ne: "" } },
      { username: "acme" },
    ]) {
      const res = await api.post("/api/auth/login", body);
      assert.equal(res.status, 400, JSON.stringify(body));
    }
    const long = await api.post("/api/auth/login", { username: "acme", password: "p".repeat(5000) });
    assert.equal(long.status, 401);
  } finally {
    await api.close();
  }
});

test("server errors never reveal their message; client errors and exposed messages do", async () => {
  const api = await serve((app) => {
    app.get("/boom", () => {
      throw new Error('relation "units" does not exist at C:\\secret\\path');
    });
    app.get("/bad", (_req, _res, next) => next(Object.assign(new Error("Nope, that is wrong"), { status: 400 })));
    app.get("/ai", (_req, _res, next) =>
      next(Object.assign(new Error("The AI service is busy"), { status: 503, expose: true }))
    );
    app.get("/weird", (_req, _res, next) => next(Object.assign(new Error("x"), { status: "teapot" })));
    app.use(errorHandler);
  });
  const origError = console.error;
  console.error = () => {};
  try {
    const boom = await fetch(api.base + "/boom");
    assert.equal(boom.status, 500);
    const text = JSON.stringify(await boom.json());
    assert.ok(!/relation|secret|units/.test(text), text);

    const bad = await fetch(api.base + "/bad");
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).error, "Nope, that is wrong");

    const ai = await fetch(api.base + "/ai");
    assert.equal(ai.status, 503);
    assert.equal((await ai.json()).error, "The AI service is busy");

    assert.equal((await fetch(api.base + "/weird")).status, 500);
  } finally {
    console.error = origError;
    await api.close();
  }
});

test("rate limit counts each visitor separately when the proxy forwards their address", async () => {
  const api = await serve((app) => {
    app.use(createRateLimiter({ windowMs: 60_000, max: 2 }));
    app.get("/", (_req, res) => res.json({ ok: true }));
  });
  try {
    const hit = (ip) => fetch(api.base + "/", { headers: { "X-Forwarded-For": ip } }).then((r) => r.status);
    assert.deepEqual([await hit("1.1.1.1"), await hit("1.1.1.1"), await hit("1.1.1.1")], [200, 200, 429]);
    assert.equal(await hit("2.2.2.2"), 200, "a different visitor is not blocked by the first one");
  } finally {
    await api.close();
  }
});

test("every server source file parses", async () => {
  const { readdirSync, statSync } = await import("node:fs");
  const { spawnSync } = await import("node:child_process");
  const { join } = await import("node:path");
  const walk = (dir) =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") ? [p] : [];
    });
  for (const file of walk(new URL("../src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))) {
    const r = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    assert.equal(r.status, 0, `${file}\n${r.stderr}`);
  }
});

test("payment amounts must be finite and sensible", () => {
  assert.equal(parseAmount(500), 500);
  assert.equal(parseAmount("250.50"), 250.5);
  assert.equal(parseAmount(0), 0);
  for (const bad of ["1e999", Infinity, -1, 1e12, "", "  ", "abc", null, [], {}, true]) {
    assert.equal(parseAmount(bad), null, String(bad));
  }
});

test("a badly formed request is not written to the log with its contents", async () => {
  const api = await serve((app) => {
    app.post("/login", (_req, res) => res.json({}));
    app.use(errorHandler);
  });
  const lines = [];
  const { error, warn } = console;
  console.error = console.warn = (...args) => lines.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
  try {
    const res = await fetch(api.base + "/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"password":"hunter2-secret"',
    });
    assert.equal(res.status, 400);
    assert.equal(lines.length, 1);
    assert.ok(!lines[0].includes("hunter2"), lines[0]);
  } finally {
    Object.assign(console, { error, warn });
    api.close();
  }
});

