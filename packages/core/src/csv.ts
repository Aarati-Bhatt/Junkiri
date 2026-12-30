// A small CSV writer for counts-only exports (RFC 4180).
// Cells that a spreadsheet would run as a formula are prefixed with a quote,
// so a palika or label name can never become a formula on someone's computer.

export type Cell = string | number | null;

const FORMULA = /^[=+\-@\t\r]/;

function cell(v: Cell): string {
  if (v === null) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  const safe = FORMULA.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

// Rows become lines joined by CRLF. The byte-order mark lets spreadsheet apps
// read Devanagari as UTF-8.
export function toCsv(rows: readonly (readonly Cell[])[]): string {
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
