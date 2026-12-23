import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { parse } from "csv-parse/sync";
import { stockToCsv } from "../../client/src/lib/csv.js";
import { signAuthToken } from "../src/middleware/auth.js";
import authRoutes from "../src/routes/auth.js";

test("an exported stock list imports back with the same names and units", () => {
  const csv = stockToCsv([
    { cleanedName: '25×40×7 "TC" Oil Seal, Viton', unit: "pcs", shared: true, partKey: { category: "Oil Seal", code: "25×40×7" } },
    { cleanedName: "बेयरिंग 6205", unit: "set", shared: false },
  ]);
  const rows = parse(csv, { bom: true, columns: true, skip_empty_lines: true, trim: true });
  assert.deepEqual(
    rows.map((r) => [r.part, r.unit, r.shared]),
    [
      ['25×40×7 "TC" Oil Seal, Viton', "pcs", "yes"],
      ["बेयरिंग 6205", "set", "no"],
    ]
  );
});

test("exported cells cannot run as spreadsheet formulas", () => {
  const csv = stockToCsv([{ cleanedName: '=HYPERLINK("http://x")', unit: "+1", shared: false }]);
  const [row] = parse(csv, { bom: true, columns: true });
  assert.ok(row.part.startsWith("'="));
  assert.ok(row.unit.startsWith("'+"));
});

test("changing the password needs a session and sensible input", async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRoutes);
  const server = app.listen(0);
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/auth/password`;
    const cookie = `nextbay_session=${signAuthToken({ id: "u-test", unit_id: "unit-test", name: "Test" })}`;
    const post = (body, headers = {}) =>
      fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

    assert.equal((await post({ currentPassword: "a", newPassword: "abcdef" })).status, 401);
    for (const body of [
      {},
      { currentPassword: "old-pass", newPassword: "123" },
      { currentPassword: "old-pass", newPassword: "x".repeat(129) },
      { currentPassword: "old-pass", newPassword: "old-pass" },
      { currentPassword: ["old-pass"], newPassword: "new-pass" },
    ]) {
      // 400 and never 401: the app signs the user out on 401.
      assert.equal((await post(body, { cookie })).status, 400, JSON.stringify(body));
    }
  } finally {
    server.close();
  }
});

test("an uploaded Excel file is read, in the new and the old format", async () => {
  const XLSX = await import("xlsx");
  const { parseSpreadsheetBuffer } = await import("../src/routes/stock.js");
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet([{ part: "SKF 6204 bearing", unit: "pcs" }]), "Stock");
  for (const bookType of ["xlsx", "xls"]) {
    const file = XLSX.write(book, { type: "buffer", bookType });
    assert.deepEqual(parseSpreadsheetBuffer(file, "stock." + bookType), [{ part: "SKF 6204 bearing", unit: "pcs" }], bookType);
  }
});
