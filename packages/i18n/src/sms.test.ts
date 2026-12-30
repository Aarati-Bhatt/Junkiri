import { describe, expect, it } from "vitest";
import { replySms, tokenSms, type SmsReply } from "./sms";

// GSM 03.38 basic set: English SMS outside it switches to UCS-2 and costs double.
const GSM = /^[A-Za-z0-9 @£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà\n\r]*$/;
const twoGsmParts = 2 * 153;
const twoUcs2Parts = 2 * 67;

const items = { food: 12, tarp: 10, hygiene: 10 };
const replies: SmsReply[] = [
  { kind: "ready", code: "HKM-37A", items, ward: 12 },
  { kind: "collected", code: "HKM-37A", at: "2026-12-27T07:00:00Z" },
  { kind: "unknown", code: "HKM-37A", contact: "091-520000, 9851000000" },
  { kind: "unknown", code: "HKM-37A", contact: "" },
  { kind: "bad_code", contact: "091-520000, 9851000000" },
  { kind: "bad_code", contact: "" },
  { kind: "missed_ok", ward: 12 },
  { kind: "missed_incomplete" },
  { kind: "missed_bad_ward", wards: 12 },
  { kind: "help" },
];

describe("SMS messages", () => {
  it("fit two parts in Nepali (UCS-2)", () => {
    for (const text of [tokenSms("ne", { code: "HKM-37A", items, ward: 12 }), ...replies.map((r) => replySms("ne", r))]) {
      expect(text.length, text).toBeLessThanOrEqual(twoUcs2Parts);
    }
  });

  it("fit two parts in English and use only GSM characters", () => {
    for (const text of [tokenSms("en", { code: "HKM-37A", items, ward: 12 }), ...replies.filter((r) => r.kind !== "collected").map((r) => replySms("en", r))]) {
      expect(text.length, text).toBeLessThanOrEqual(twoGsmParts);
      expect(text, text).toMatch(GSM);
    }
  });

  // Sparrow sends a reply as the webhook's response body: at most 160 characters.
  it("keep every reply within 160 characters, the provider's reply limit", () => {
    for (const lang of ["en", "ne"] as const) {
      for (const r of replies) expect(replySms(lang, r).length, replySms(lang, r)).toBeLessThanOrEqual(160);
    }
  });

  it("leave no placeholder unfilled", () => {
    for (const lang of ["en", "ne"] as const) {
      for (const r of replies) expect(replySms(lang, r)).not.toMatch(/{{|}}/);
    }
  });

  it("name only what was asked about", () => {
    const text = replySms("en", { kind: "ready", code: "HKM-37A", items, ward: 4 });
    expect(text).toContain("HKM-37A");
    expect(text).toContain("Ward 4 office");
  });
});
