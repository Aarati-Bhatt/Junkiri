import { describe, expect, it } from "vitest";
import { project, publicTotals, toCsv } from "@junkiri/core";
import { buildNamuna, PALIKA_ID } from "@junkiri/core/fixtures";
import { districtCsv } from "./district-csv";

const palika = { nameEn: "Namuna Palika (demo)", nameNe: "नमुना पालिका (डेमो)", district: "Kailali" };
const state = project(buildNamuna().events);
const totals = publicTotals(state, PALIKA_ID, undefined, 5);
const now = new Date("2026-12-30T06:00:00Z");

describe("the district's CSV", () => {
  for (const lang of ["en", "ne"] as const) {
    it(`holds no name, phone, tole, token code or removal reason (${lang})`, () => {
      const csv = districtCsv(totals, palika, lang, now);
      for (const f of state.families.values()) {
        const d = f.details;
        for (const v of [d.head, d.phone, d.tole]) if (v && v.length > 2) expect(csv).not.toContain(v);
        if (f.openToken) expect(csv).not.toContain(f.openToken);
        if (f.removal?.reason) expect(csv).not.toContain(f.removal.reason);
      }
      for (const t of state.tokens.values()) expect(csv).not.toContain(t.code);
    });
  }

  it("gives the public page's numbers only: no people counts and no removals", () => {
    const csv = districtCsv(totals, palika, "en", now);
    const header = csv.split("\r\n").find((l) => l.startsWith("Ward,"));
    expect(header).toBe("Ward,Families,Received relief,Token to collect,Nothing yet");
    for (const w of totals.wards) expect(csv).toContain(`\r\n${w.ward},${w.families},${w.received},${w.token},${w.nothing}\r\n`);
    expect(csv).not.toMatch(/Removed|Women|Children|disability/);
  });

  it("is a CSV with a byte-order mark, as toCsv writes it", () => {
    expect(districtCsv(totals, palika, "en", now).startsWith(toCsv([]).slice(0, 1))).toBe(true);
  });
});
