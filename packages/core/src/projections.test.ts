import { describe, expect, it } from "vitest";
import { makeEvent, type EventContext, type JunkiriEvent } from "./events";
import { ACTORS, buildNamuna, detailsFrom, LIVE_DEMO, NEXT_ROUND_SHORTAGE, PALIKA_ID } from "./fixtures/namuna";
import { seededRandom } from "./ids";
import { publicTotals } from "./privacy";
import { activeFamilies, decisionQueue, planRound, project, wardTotals, pairKey } from "./projections";
import type { Actor } from "./types";

const ctx = (actor: Actor, minute: number): EventContext => ({
  palikaId: PALIKA_ID,
  actor,
  now: () => new Date(Date.parse("2026-12-28T04:00:00Z") + minute * 60_000),
  random: seededRandom(minute + 100),
});

// Two volunteers, both offline, register the same new family (unsent: no seq).
function liveRegistrations(): JunkiriEvent[] {
  return [
    makeEvent(ctx(ACTORS.sarita, 1), "family.registered", 4, { familyId: "fam-live-sarita", details: detailsFrom(LIVE_DEMO.sarita) }),
    makeEvent(ctx(ACTORS.dipak, 2), "family.registered", 4, { familyId: "fam-live-dipak", details: detailsFrom(LIVE_DEMO.dipak) }),
  ];
}

describe("Namuna Palika fixture, Day 3 morning", () => {
  const { events } = buildNamuna();
  const state = project(events);

  it("matches the documented ward numbers", () => {
    const rows = wardTotals(state).map(({ ward, received, token, nothing }) => ({ ward, received, token, nothing }));
    expect(rows).toEqual([
      { ward: 1, received: 5, token: 0, nothing: 2 },
      { ward: 2, received: 4, token: 1, nothing: 3 },
      { ward: 3, received: 2, token: 1, nothing: 5 }, // includes the unsettled duplicate record
      { ward: 4, received: 0, token: 0, nothing: 8 },
      { ward: 5, received: 3, token: 1, nothing: 2 },
    ]);
    expect(wardTotals(state)[1]!.removed).toBe(1);
  });

  it("flags exactly one possible duplicate and never merges it", () => {
    expect(state.duplicates).toHaveLength(1);
    expect(state.duplicates[0]!.match.reasons).toContain("same_phone");
    expect(activeFamilies(state)).toHaveLength(37); // 36 families + 1 duplicate record
  });

  it("puts unconfirmed families in the ward's queue without blocking relief", () => {
    const unconfirmed = decisionQueue(state).filter((d) => d.kind === "unconfirmed");
    expect(unconfirmed.length).toBeGreaterThan(0);
    expect(planRound(state).candidates.some((c) => !c.family.confirmed)).toBe(true);
  });
});

describe("live demo", () => {
  it("settling duplicates brings the list to 37 families and the documented shortage", () => {
    const { events } = buildNamuna();
    let all = [...events, ...liveRegistrations()];
    let state = project(all);
    expect(state.duplicates).toHaveLength(2);

    const before = planRound(state).shortage;
    for (const [i, pair] of state.duplicates.entries()) {
      all = [...all, makeEvent(ctx(ACTORS.kamala, 10 + i), "duplicate.resolved", null, { a: pair.a, b: pair.b, outcome: "same", keep: pair.a })];
    }
    state = project(all);
    expect(state.duplicates).toHaveLength(0);
    expect(activeFamilies(state)).toHaveLength(37);

    const plan = planRound(state);
    expect(plan.candidates).toHaveLength(20);
    expect(plan.shortage).toEqual(NEXT_ROUND_SHORTAGE);
    // Duplicates waste stock: the shortage was bigger before they were settled.
    expect(before.food).toBeGreaterThan(plan.shortage.food);
  });

  it("a duplicate decision can be undone: both records return and the pair is asked again", () => {
    const { events } = buildNamuna();
    const state0 = project(events);
    const pair = state0.duplicates[0]!;
    const before = activeFamilies(state0).length;
    const merged = [...events, makeEvent(ctx(ACTORS.kamala, 10), "duplicate.resolved", null, { a: pair.a, b: pair.b, outcome: "same", keep: pair.a })];
    expect(activeFamilies(project(merged))).toHaveLength(before - 1);
    const undone = project([...merged, makeEvent(ctx(ACTORS.kamala, 11), "duplicate.reopened", null, { a: pair.a, b: pair.b })]);
    expect(activeFamilies(undone)).toHaveLength(before);
    expect(undone.duplicates.map((p) => pairKey(p.a, p.b))).toContain(pairKey(pair.a, pair.b));
    expect(undone.families.get(pair.b)!.history.length).toBe(state0.families.get(pair.b)!.history.length + 2);
  });

  it("serves families with the most need first", () => {
    const state = project(buildNamuna().events);
    const plan = planRound(state);
    expect(plan.candidates[0]!.family.details.head).toBe("Dhauli Devi Luhar");
    expect(plan.candidates[0]!.family.points).toBe(100);
    const points = plan.candidates.map((c) => c.family.points);
    expect([...points].sort((a, b) => b - a)).toEqual(points);
  });

  it("counts the first use of a token and flags the second for the office", () => {
    const { events, tokenCode, familyId } = buildNamuna();
    const code = tokenCode.w3c!;
    const redeem = (actor: Actor, minute: number, seq: number) => ({
      ...makeEvent(ctx(actor, minute), "token.redeemed", 3, { code, familyId: familyId.w3c! }),
      seq,
    });
    const last = events.length;
    // Dipak's phone synced first, even though Sarita handed over earlier.
    const state = project([...events, redeem(ACTORS.sarita, 1, last + 2), redeem(ACTORS.dipak, 2, last + 1)]);
    expect(state.families.get(familyId.w3c!)!.status).toBe("received");
    expect(state.conflicts).toHaveLength(1);
    expect(state.conflicts[0]!.first.by.deviceId).toBe("dipak");
    expect(state.conflicts[0]!.later.by.deviceId).toBe("sarita");

    const later = state.conflicts[0]!.later.eventId;
    const followed = project([...events, redeem(ACTORS.sarita, 1, last + 2), redeem(ACTORS.dipak, 2, last + 1),
      makeEvent(ctx(ACTORS.kamala, 9), "token.followed_up", 3, { code, laterEventId: later })]);
    expect(followed.conflicts).toHaveLength(0);
  });

  it("removes a family only with a reason, and can restore it", () => {
    const { events, familyId } = buildNamuna();
    const removed = project(events).families.get(familyId.w2x!)!;
    expect(removed.status).toBe("removed");
    expect(removed.removal?.reason).toMatch(/Dhangadhi/);
    const restored = project([...events, makeEvent(ctx(ACTORS.kamala, 5), "family.restored", 2, { familyId: familyId.w2x! })]);
    expect(restored.families.get(familyId.w2x!)!.status).toBe("nothing");
    expect(restored.families.get(familyId.w2x!)!.history.length).toBeGreaterThan(2);
  });
});

describe("public totals", () => {
  it("never contain a name, phone, tole or token code", () => {
    const { events, tokenCode } = buildNamuna();
    const state = project([...events, ...liveRegistrations()]);
    const json = JSON.stringify(publicTotals(state, PALIKA_ID));
    for (const f of state.families.values()) {
      expect(json).not.toContain(f.details.head);
      expect(json).not.toContain(f.details.tole);
      if (f.details.phone) expect(json).not.toContain(f.details.phone);
      if (f.details.phone) expect(json).not.toContain(f.details.phone.replace(/\s/g, ""));
    }
    for (const code of Object.values(tokenCode)) expect(json).not.toContain(code);
  });

  it("merge small removal categories into other", () => {
    const totals = publicTotals(project(buildNamuna().events), PALIKA_ID);
    expect(totals.wards[1]!.removedByCategory).toEqual({ other: 1 });
  });
});
