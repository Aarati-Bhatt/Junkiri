import { toCsv, type Cell, type PublicTotals } from "@junkiri/core";
import { translate, type Lang, type MessageKey } from "@junkiri/i18n";

const ITEMS = ["food", "tarp", "hygiene"] as const;

// The district's copy of the situation: exactly the numbers on the public page.
// It takes publicTotals, not the family list, so it cannot reach a name, phone,
// tole or code. Like the public page it leaves out people counts and removals:
// two copies a day apart could show what one family added or that one was
// removed (docs/ecosystem.md, section 7). Never from the internal situation
// report, which does not hide small counts.
export function districtCsv(p: PublicTotals, palika: { nameEn: string; nameNe: string; district: string }, lang: Lang, now: Date): string {
  const t = (k: MessageKey, v?: Record<string, string | number>) => translate(lang, k, v);
  const r = p.response;
  const rows: Cell[][] = [
    [t("p.csv.palika"), lang === "ne" ? palika.nameNe : palika.nameEn],
    [t("p.csv.district"), palika.district],
    [t("p.csv.asOf"), now.toISOString()],
  ];
  if (r) {
    rows.push(
      [t("p.csv.disaster"), t(`hazard.${r.hazard}`)],
      [t("p.csv.started"), r.startedOn],
      [t("p.resp.wards"), r.wards.join(" ")],
      [t("p.resp.source"), t(`src.${r.source.kind}`)],
    );
    if (r.source.bipad) rows.push([t("p.csv.bipad"), r.source.bipad.id]);
    if (r.closedOn) rows.push([t("p.csv.closed"), r.closedOn]);
  }
  rows.push([], [t("p.csv.ward"), t("p.csv.families"), t("pi.legend.received"), t("pi.legend.token"), t("pi.legend.nothing")]);
  for (const w of p.wards) rows.push([w.ward, w.families, w.received, w.token, w.nothing]);
  rows.push([t("p.csv.total"), p.totals.families, p.totals.received, p.totals.token, p.totals.nothing]);
  rows.push([], [t("p.csv.item"), t("pi.stock.received"), t("pi.stock.handedOver"), t("pi.stock.remaining")]);
  for (const k of ITEMS) rows.push([t(`item.${k}`), p.stock.received[k], p.stock.handedOver[k], p.stock.remaining[k]]);
  rows.push([], [t("p.csv.note")]);
  return toCsv(rows);
}

// Saves the file on this computer. Nothing is sent anywhere, and nothing is logged.
export function saveCsv(csv: string, name: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
