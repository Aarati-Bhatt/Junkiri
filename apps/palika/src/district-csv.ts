import { publicTotals, toCsv, type Cell, type State } from "@junkiri/core";
import { translate, type Lang, type MessageKey } from "@junkiri/i18n";

const ITEMS = ["food", "tarp", "hygiene"] as const;

// The district's copy of the situation: built only from publicTotals, so it has
// the same small-number rule as the public page (people counts below 3 are left
// empty, small removal reasons are grouped) and no name, phone, tole or code.
// Never from the internal situation report, which does not hide small counts.
export function districtCsv(state: State, palika: { id: string; nameEn: string; nameNe: string; district: string; wards: number }, lang: Lang, now: Date): string {
  const t = (k: MessageKey, v?: Record<string, string | number>) => translate(lang, k, v);
  const p = publicTotals(state, palika.id, undefined, palika.wards);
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
  rows.push([], [t("p.csv.ward"), t("p.csv.families"), t("pi.legend.received"), t("pi.legend.token"), t("pi.legend.nothing"), t("p.csv.removed"), t("p.csv.women"), t("p.csv.children"), t("p.csv.elderly"), t("p.csv.disabled")]);
  for (const w of p.wards) {
    rows.push([w.ward, w.families, w.received, w.token, w.nothing, w.removed, w.people?.women ?? null, w.people?.childrenUnder5 ?? null, w.people?.elderly ?? null, w.people?.disabled ?? null]);
  }
  rows.push([t("p.csv.total"), p.totals.families, p.totals.received, p.totals.token, p.totals.nothing, p.totals.removed]);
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
