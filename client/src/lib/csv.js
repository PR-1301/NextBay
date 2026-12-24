// A cell starting with = + - @ would run as a formula when the file is opened in a spreadsheet.
function cell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

/** The stock list as CSV. The first two columns are the ones the import reads back. */
export function stockToCsv(items) {
  const rows = items.map((item) =>
    [item.cleanedName, item.unit, item.partKey?.category, item.partKey?.code, item.shared ? "yes" : "no"].map(cell).join(",")
  );
  // The byte-order mark lets Excel read symbols such as × and Hindi text correctly.
  return `\uFEFF${["part,unit,category,code,shared", ...rows].join("\r\n")}\r\n`;
}
