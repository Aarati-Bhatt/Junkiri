import { describe, expect, it } from "vitest";
import { buildNamuna, PALIKA_ID } from "./fixtures/namuna";
import { makeEvent } from "./events";
import { seededRandom } from "./ids";
import { project } from "./projections";
import { broadcastAudience, broadcastLimit, isRealNepaliMobile, maskNumber, parseInbound, smsNumber, tokenStatus } from "./sms";
import { generateToken } from "./tokens";

const code = generateToken(seededRandom(11));

describe("inbound SMS commands", () => {
  it("read a token code with or without the keyword, in any case or spacing", () => {
    for (const text of [`JK ${code}`, `jk ${code.toLowerCase()}`, `  JK:${code.replace("-", "")} `, code, `जेके ${code}`]) {
      expect(parseInbound(text), text).toEqual({ kind: "status", code });
    }
  });

  it("tell a mistyped code apart from a question", () => {
    const typo = code.slice(0, 6) + (code[6] === "A" ? "B" : "A");
    expect(parseInbound(`JK ${typo}`)).toEqual({ kind: "bad_code" });
    expect(parseInbound("JK where is the relief")).toEqual({ kind: "help" });
    expect(parseInbound("hello")).toEqual({ kind: "help" });
    expect(parseInbound("JK")).toEqual({ kind: "help" });
    expect(parseInbound("")).toEqual({ kind: "help" });
  });

  it("read a missed-family report with a ward and a name, in English or Nepali", () => {
    expect(parseInbound("JK MISSED 4 Ram Bahadur Thapa")).toEqual({ kind: "missed", ward: 4, name: "Ram Bahadur Thapa" });
    expect(parseInbound("jk missed ४ राम थापा")).toEqual({ kind: "missed", ward: 4, name: "राम थापा" });
    expect(parseInbound("JK छुटेको 3 सीता")).toEqual({ kind: "missed", ward: 3, name: "सीता" });
  });

  it("ask again when the ward or the name is missing", () => {
    expect(parseInbound("JK MISSED")).toEqual({ kind: "missed_incomplete" });
    expect(parseInbound("JK MISSED 4")).toEqual({ kind: "missed_incomplete" });
    expect(parseInbound("JK MISSED Ram")).toEqual({ kind: "missed_incomplete" });
  });

  it("keep a name to 120 characters", () => {
    const r = parseInbound(`JK MISSED 2 ${"x".repeat(300)}`);
    expect(r.kind === "missed" && r.name.length).toBe(120);
  });
});

describe("phone numbers", () => {
  it("normalise to ten digits and drop +977", () => {
    expect(smsNumber("+977 980-1234567")).toBe("9801234567");
    expect(smsNumber("12345")).toBeNull();
    expect(smsNumber(null)).toBeNull();
  });

  it("never treat the fictional 900 numbers as real mobiles", () => {
    expect(isRealNepaliMobile("9801234567")).toBe(true);
    expect(isRealNepaliMobile("9000000199")).toBe(false);
    expect(maskNumber("9801234567")).toBe("•••567");
  });
});

describe("token status for a family", () => {
  const { events } = buildNamuna();
  const state = project(events);

  it("says ready, with the ward, for an open token", () => {
    const open = [...state.tokens.values()].find((t) => !t.redeemed)!;
    const r = tokenStatus(state, open.code);
    expect(r.kind).toBe("ready");
    expect(r.kind === "ready" && r.ward).toBe(state.families.get(open.familyId)!.details.ward);
  });

  it("says collected once the token was used", () => {
    const used = [...state.tokens.values()].find((t) => t.redeemed)!;
    expect(tokenStatus(state, used.code)).toEqual({ kind: "collected", at: used.redeemed!.at });
  });

  it("says unknown for a code nobody issued", () => {
    expect(tokenStatus(state, code)).toEqual({ kind: "unknown" });
  });

  it("says unknown, not why, once the family was removed", () => {
    const open = [...state.tokens.values()].find((t) => !t.redeemed)!;
    const actor = { userId: "u-k", displayName: "Kamala", role: "palika_officer" as const, orgId: null, deviceId: "web" };
    const removed = makeEvent({ palikaId: PALIKA_ID, actor, now: () => new Date("2026-12-29T00:00:00Z"), random: seededRandom(4) }, "family.removed", 1, { familyId: open.familyId, category: "moved_away", reason: "Moved" });
    expect(tokenStatus(project([...events, removed]), open.code)).toEqual({ kind: "unknown" });
  });
});

describe("ward messages", () => {
  const { events } = buildNamuna();
  const state = project(events);
  const waiting = [...state.families.values()].filter((f) => f.openToken && !state.tokens.get(f.openToken)!.redeemed && !f.removal && !f.mergedInto);

  it("reach only families in that ward with an open SMS token and a number", () => {
    const ward = waiting[0]!.details.ward;
    const a = broadcastAudience(state, ward);
    expect(a.familyIds.length).toBeGreaterThan(0);
    for (const id of a.familyIds) {
      const f = state.families.get(id)!;
      expect(f.details.ward).toBe(ward);
      expect(state.tokens.get(f.openToken!)!.channel).toBe("sms");
      expect(smsNumber(f.details.phone)).not.toBeNull();
    }
    expect(a.familyIds.length + a.paper).toBe(waiting.filter((f) => f.details.ward === ward).length);
  });

  it("leave out families who collected or were removed", () => {
    const f = waiting.find((x) => state.tokens.get(x.openToken!)!.channel === "sms") ?? waiting[0]!;
    const actor = { userId: "u-k", displayName: "Kamala", role: "palika_officer" as const, orgId: null, deviceId: "web" };
    const ctx = { palikaId: PALIKA_ID, actor, now: () => new Date("2026-12-29T00:00:00Z"), random: seededRandom(9) };
    const removed = project([...events, makeEvent(ctx, "family.removed", f.details.ward, { familyId: f.id, category: "moved_away", reason: "Moved" })]);
    const a = broadcastAudience(removed, f.details.ward);
    expect(a.familyIds).not.toContain(f.id);
    expect(broadcastAudience(state, 99)).toEqual({ familyIds: [], paper: 0 });
  });

  it("allow two SMS parts: fewer characters in Nepali", () => {
    expect(broadcastLimit("Distribution moved to the school, 2 pm")).toBe(306);
    expect(broadcastLimit("वितरण विद्यालयमा सारियो")).toBe(134);
  });
});
