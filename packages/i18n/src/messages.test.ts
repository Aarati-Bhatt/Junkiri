import { describe, expect, it } from "vitest";
import { en } from "./en";
import { ne } from "./ne";
import { formatNumber, translate } from "./index";

describe("messages", () => {
  it("exist and are non-empty in both languages", () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(en[key].trim(), key).not.toBe("");
      expect(ne[key].trim(), key).not.toBe("");
    }
  });

  it("use the same placeholders in both languages", () => {
    const vars = (s: string) => [...s.matchAll(/{{(\w+)}}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(en) as (keyof typeof en)[]) expect(vars(ne[key]), key).toEqual(vars(en[key]));
  });

  it("avoid the middle dot, which Anek Devanagari lacks", () => {
    for (const [key, value] of Object.entries(ne)) expect(value.includes("·"), key).toBe(false);
  });

  it("interpolate and format Devanagari digits", () => {
    expect(translate("en", "ward.label", { n: 4 })).toBe("Ward 4");
    expect(formatNumber("ne", 37)).toBe("३७");
  });

  // Nepali SMS is UCS-2: a two-part message carries 2 × 67 = 134 characters.
  it("keep the Nepali token SMS within two parts", () => {
    const items = `${translate("ne", "sms.item.food")} २, ${translate("ne", "sms.item.tarp")} १, ${translate("ne", "sms.item.hygiene")} १`;
    const sms = translate("ne", "sms.token", { code: "HKM-37A", items, place: "वडा ४ कार्यालय", window: "भोलि १०–४ बजे" });
    expect(sms.length).toBeLessThanOrEqual(134);
  });
});

describe("dates and ids", () => {
  it("writes a day with Nepali month names and digits, whatever the browser knows", async () => {
    const { formatBs, formatDate, formatDigits, formatTime } = await import("./text");
    expect(formatDate("en", "2026-12-26")).toBe("26 Dec 2026");
    expect(formatDate("ne", "2026-12-26")).toBe("२६ डिसेम्बर २०२६");
    // Nepal time: 20:00 UTC on 31 Dec is already 1 January there.
    expect(formatDate("en", "2026-12-31T20:00:00Z")).toBe("1 Jan 2027");
    expect(formatDigits("ne", 93089)).toBe("९३०८९");
    expect(formatDigits("en", 93089)).toBe("93089");
    // Times too: 03:00 UTC is 08:45 in Kathmandu.
    expect(formatTime("ne", "2026-12-28T03:00:00Z")).toBe("२८ डिसेम्बर, ०८:४५");
    // Bikram Sambat, as offices write it; nothing outside the supported years.
    expect(formatBs("ne", "2026-12-26")).toBe("११ पुस २०८३");
    expect(formatBs("en", "2026-12-26")).toBe("11 Poush 2083 BS");
    expect(formatBs("en", "1990-01-01")).toBe("");
  });
});
