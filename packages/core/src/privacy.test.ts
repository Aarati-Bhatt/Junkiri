import { describe, expect, it } from "vitest";
import { makeEvent, type EventContext, type JunkiriEvent } from "./events";
import { ACTORS, buildNamuna, detailsFrom, LIVE_DEMO, PALIKA_ID } from "./fixtures/namuna";
import { seededRandom } from "./ids";
import { forVolunteer, publicTotals, SMALL_WARD_THRESHOLD } from "./privacy";
import { project } from "./projections";
import type { Actor } from "./types";

const ctx = (actor: Actor): EventContext => ({ palikaId: PALIKA_ID, actor, now: () => new Date("2026-12-28T05:00:00Z"), random: seededRandom(7) });

describe("forVolunteer", () => {
  const sarita = ACTORS.sarita.userId;

  it("never hands a removal reason to a phone, but keeps the category", () => {
    const { events } = buildNamuna();
    const removed = events.find((e) => e.type === "family.removed")!;
    const out = forVolunteer(removed, sarita);
    expect(out.type === "family.removed" && out.payload.reason).toBe("");
    expect(out.type === "family.removed" && out.payload.category).toBe(removed.type === "family.removed" && removed.payload.category);
  });

  it("hides the phone of a family someone else registered", () => {
    const e = makeEvent(ctx(ACTORS.dipak), "family.registered", 4, { familyId: "fam_x", details: detailsFrom(LIVE_DEMO.dipak) });
    const out = forVolunteer(e, sarita);
    expect(out.type === "family.registered" && out.payload.details.phone).toBeNull();
    expect(out.type === "family.registered" && out.payload.details.head).toBe(LIVE_DEMO.dipak.head);
  });

  it("keeps the phone on the volunteer's own registrations", () => {
    const e = makeEvent(ctx(ACTORS.sarita), "family.registered", 4, { familyId: "fam_y", details: detailsFrom(LIVE_DEMO.sarita) });
    expect(forVolunteer(e, sarita)).toBe(e);
  });

  it("hides a phone changed by the office", () => {
    const e = makeEvent(ctx(ACTORS.kamala), "family.updated", 4, { familyId: "fam_y", changes: { phone: "90000 00777", tole: "Ghat Tole" } });
    const out = forVolunteer(e, sarita);
    expect(out.type === "family.updated" && out.payload.changes).toEqual({ phone: null, tole: "Ghat Tole" });
  });
});

// Fictional households, registered without the Namuna fixture, so each ward holds
// only what a test puts there. Each one is big enough that, alone, its members
// would pass the per-value threshold.
const household = (i: number) =>
  makeEvent({ ...ctx(ACTORS.sarita), random: seededRandom(500 + i) }, "family.registered", 5, {
    familyId: `fam_w5_${i}`,
    details: { ...detailsFrom({ ...LIVE_DEMO.sarita, head: `Test Household ${i}`, tole: `Test Tole ${i}`, phone: null, ward: 5 }), members: { women: 3, childrenUnder5: 3, elderly: 3, disabled: 3 } },
  });
const removal = (i: number) =>
  makeEvent({ ...ctx(ACTORS.kamala), now: () => new Date("2026-12-28T06:00:00Z") }, "family.removed", 5, { familyId: `fam_w5_${i}`, category: "moved_away", reason: "Test reason" });
const ward5 = (events: JunkiriEvent[], threshold?: number) => publicTotals(project(events), PALIKA_ID, threshold).wards[4]!;

describe("publicTotals: the small-ward rule for people counts", () => {
  it("hides every people count in a ward with one family, however large its numbers", () => {
    const w = ward5([household(1)]);
    expect(w.families).toBe(1);
    expect(w.people).toBeNull();
  });

  it("hides them with two families", () => {
    expect(ward5([household(1), household(2)]).people).toBeNull();
  });

  it("shows them from three families, as sums", () => {
    expect(ward5([household(1), household(2), household(3)]).people).toEqual({ women: 9, childrenUnder5: 9, elderly: 9, disabled: 9 });
  });

  it("counts only families still on the list: a removed one does not make the ward big enough", () => {
    const w = ward5([household(1), household(2), household(3), removal(3)]);
    expect(w.families).toBe(2);
    expect(w.people).toBeNull();
  });

  it("uses the palika's own threshold", () => {
    const three = [household(1), household(2), household(3)];
    expect(ward5(three, 4).people).toBeNull();
    expect(ward5([...three, household(4)], 4).people).not.toBeNull();
  });

  it("never publishes a people count of 1 or 2 as a number (per-value hiding, in the Namuna fixture)", () => {
    const { events } = buildNamuna();
    for (const w of publicTotals(project(events), PALIKA_ID).wards) {
      if (w.families < SMALL_WARD_THRESHOLD) expect(w.people).toBeNull();
      for (const v of Object.values(w.people ?? {})) {
        if (v !== null) expect(v === 0 || v >= SMALL_WARD_THRESHOLD).toBe(true);
      }
    }
  });
});

// Events at their own minute after the registrations, so they project in order.
const later = <T extends Parameters<typeof makeEvent>[1]>(minute: number, type: T, ward: number, payload: Parameters<typeof makeEvent<T>>[3]) =>
  makeEvent({ ...ctx(ACTORS.kamala), now: () => new Date(Date.parse("2026-12-28T06:00:00Z") + minute * 60_000), random: seededRandom(900 + minute) }, type, ward, payload);
const three = () => [household(1), household(2), household(3)];

describe("publicTotals: small wards as families come and go", () => {
  it("hides the ward when a removal takes it below 3, and shows it again on restore", () => {
    const removed = [...three(), later(1, "family.removed", 5, { familyId: "fam_w5_3", category: "moved_away", reason: "Test reason" })];
    expect(ward5(removed).people).toBeNull();
    expect(ward5([...removed, later(2, "family.restored", 5, { familyId: "fam_w5_3" })]).people).not.toBeNull();
  });

  it("hides the ward when a duplicate is merged, and shows it again when the pair is reopened", () => {
    const merged = [...three(), later(1, "duplicate.resolved", 5, { a: "fam_w5_2", b: "fam_w5_3", outcome: "same", keep: "fam_w5_2" })];
    expect(ward5(merged).families).toBe(2);
    expect(ward5(merged).people).toBeNull();
    expect(ward5([...merged, later(2, "duplicate.reopened", 5, { a: "fam_w5_2", b: "fam_w5_3" })]).people).not.toBeNull();
  });

  it("follows a family that moves ward: both wards are judged on their new size", () => {
    const moved = [...three(), later(1, "family.updated", 5, { familyId: "fam_w5_3", changes: { ward: 4 } })];
    const wards = publicTotals(project(moved), PALIKA_ID).wards;
    expect(wards[4]!.families).toBe(2);
    expect(wards[4]!.people).toBeNull();
    expect(wards[3]!.families).toBe(1);
    expect(wards[3]!.people).toBeNull();
  });

  it("applies to every ward of a palika with more than 5", () => {
    const eighth = [1, 2].map((i) =>
      makeEvent({ ...ctx(ACTORS.sarita), random: seededRandom(700 + i) }, "family.registered", 8, {
        familyId: `fam_w8_${i}`,
        details: { ...detailsFrom({ ...LIVE_DEMO.sarita, head: `Ward 8 Household ${i}`, tole: "Test Tole", phone: null, ward: 8 }), members: { women: 4, childrenUnder5: 4, elderly: 4, disabled: 4 } },
      }),
    );
    const w8 = publicTotals(project(eighth), PALIKA_ID, undefined, 9).wards[7]!;
    expect(w8.families).toBe(2);
    expect(w8.people).toBeNull();
  });
});

describe("publicTotals: tokens by channel", () => {
  it("counts SMS and paper tokens palika-wide, and hides small counts", () => {
    const state = project(buildNamuna().events);
    const live = [...state.tokens.values()].filter((t) => { const f = state.families.get(t.familyId); return f && !f.removal && !f.mergedInto; });
    const sms = live.filter((t) => t.channel === "sms").length, paper = live.length - sms;
    const out = publicTotals(state, PALIKA_ID, 1).tokens;
    expect(out).toEqual({ sms, paper });
    const strict = publicTotals(state, PALIKA_ID, 1000).tokens;
    expect(strict.sms === null || strict.sms === 0).toBe(true);
    expect(strict.paper === null || strict.paper === 0).toBe(true);
  });
});
