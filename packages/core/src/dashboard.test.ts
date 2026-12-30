import { describe, expect, it } from "vitest";
import { dashboard, nepalDay, wardsByNeed } from "./dashboard";
import { makeEvent } from "./events";
import { ACTORS, buildNamuna, PALIKA_ID } from "./fixtures/namuna";
import { seededRandom } from "./ids";
import { planRound, project, wardTotals } from "./projections";
import type { ResponseDetails } from "./response";

const { events } = buildNamuna();
const state = project(events);
const now = new Date("2026-12-30T06:00:00Z"); // 30 Dec, 11:45 Nepal time

describe("dashboard", () => {
  it("counts days in Nepal time", () => {
    expect(nepalDay("2026-12-29T18:00:00Z")).toBe("2026-12-29");
    expect(nepalDay("2026-12-29T18:20:00Z")).toBe("2026-12-30"); // after midnight in Kathmandu
  });

  it("ends the trend on today, and its last point matches the ward totals", () => {
    const d = dashboard(state, { wardCount: 5, now, days: 7 });
    expect(d.days).toHaveLength(7);
    expect(d.days.at(-1)!.day).toBe("2026-12-30");
    const rows = wardTotals(state, 5);
    expect(d.days.at(-1)!.listed).toBe(rows.reduce((s, w) => s + w.families, 0));
    expect(d.days.at(-1)!.received).toBe(rows.reduce((s, w) => s + w.received, 0));
    // Cumulative lines never go down.
    for (let i = 1; i < d.days.length; i++) {
      expect(d.days[i]!.listed).toBeGreaterThanOrEqual(d.days[i - 1]!.listed);
      expect(d.days[i]!.received).toBeGreaterThanOrEqual(d.days[i - 1]!.received);
    }
  });

  it("weights each ward's gap by the need points of families with nothing yet", () => {
    const d = dashboard(state, { wardCount: 5, now });
    for (const w of d.wards) {
      const nothing = [...state.families.values()].filter((f) => f.details.ward === w.ward && !f.mergedInto && !f.removal && f.status === "nothing");
      expect(w.needPoints).toBe(nothing.reduce((s, f) => s + f.points, 0));
      expect(w.oldestWaitDays === null).toBe(nothing.length === 0);
    }
  });

  it("orders wards by uncovered need, without touching the family order", () => {
    const sorted = wardsByNeed(dashboard(state, { wardCount: 5, now }).wards);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i - 1]!.needPoints).toBeGreaterThanOrEqual(sorted[i]!.needPoints);
  });

  it("flags a ward where nobody has received anything or holds a token", () => {
    const d = dashboard(state, { wardCount: 5, now });
    const untouched = d.wards.filter((w) => w.families > 0 && w.received === 0 && w.token === 0).map((w) => w.ward);
    expect(d.attention.filter((a) => a.kind === "ward_untouched").map((a) => a.kind === "ward_untouched" && a.ward)).toEqual(untouched);
  });

  it("finds tokens not collected after two days", () => {
    const early = dashboard(state, { wardCount: 5, now: new Date("2026-12-26T12:00:00Z") });
    const late = dashboard(state, { wardCount: 5, now: new Date("2027-01-05T12:00:00Z") });
    const open = late.wards.reduce((s, w) => s + w.openTokens, 0);
    expect(early.attention.some((a) => a.kind === "stale_tokens")).toBe(false);
    if (open) expect(late.attention.find((a) => a.kind === "stale_tokens")).toMatchObject({ n: open });
  });

  it("passes on decisions and the stock shortage it is given", () => {
    const waiting = planRound(state).candidates.filter((c) => !c.covered).length;
    const d = dashboard(state, { wardCount: 5, now, decisions: 3, waitingForStock: waiting });
    expect(d.attention[0]).toEqual({ kind: "decisions", n: 3 });
    if (waiting) expect(d.attention).toContainEqual({ kind: "shortage", waiting });
  });

  it("only counts the wards in scope for a ward officer", () => {
    const d = dashboard(state, { wardCount: 5, now, wards: [4] });
    expect(d.wards.map((w) => w.ward)).toEqual([4]);
    expect(d.days.at(-1)!.listed).toBe(wardTotals(state, 5)[3]!.families);
  });
});

describe("dashboard and the response", () => {
  const ctx = { palikaId: PALIKA_ID, actor: ACTORS.kamala, now: () => new Date("2026-12-29T00:00:00Z"), random: seededRandom(77) };
  const withResponse = (details: ResponseDetails) => project([...events, makeEvent(ctx, "response.updated", null, { responseId: "resp-namuna-flood", details })]);
  const loss = { deaths: 0, missing: 0, injured: 0, familiesAffected: 60, familiesEvacuated: 0, familiesRelocated: 0, housesDestroyed: 0, housesDamaged: 0 };
  const bipad = (familiesAffected: number): ResponseDetails => ({
    hazard: "flood", startedOn: "2026-12-26", wards: [3, 4, 5],
    source: { kind: "bipad", reference: "", bipad: { id: 900001, title: "Made-up incident", titleNe: "", incidentOn: "2026-12-26", loss: { ...loss, familiesAffected }, fetchedAt: "2026-12-29T00:00:00Z" } },
  });

  it("counts the response day from its start date, day 1 being the start", () => {
    expect(dashboard(state, { wardCount: 5, now }).responseDay).toBe(5); // 26 to 30 Dec
  });

  it("marks the affected wards and the families listed outside them", () => {
    const d = dashboard(state, { wardCount: 5, now });
    expect(d.wards.filter((w) => w.affected).map((w) => w.ward)).toEqual([3, 4, 5]);
    const outside = d.wards.filter((w) => !w.affected).reduce((s, w) => s + w.families, 0);
    expect(d.attention).toContainEqual({ kind: "outside_wards", n: outside });
  });

  it("compares BIPAD's families affected with the list, and flags only a shortfall", () => {
    const listed = dashboard(state, { wardCount: 5, now }).wards.filter((w) => [3, 4, 5].includes(w.ward)).reduce((s, w) => s + w.families, 0);
    const more = dashboard(withResponse(bipad(listed + 10)), { wardCount: 5, now });
    expect(more.official).toEqual({ familiesAffected: listed + 10, listedInAffectedWards: listed });
    expect(more.attention).toContainEqual({ kind: "official_gap", official: listed + 10, listed });
    const fewer = dashboard(withResponse(bipad(1)), { wardCount: 5, now });
    expect(fewer.attention.some((a) => a.kind === "official_gap")).toBe(false);
  });

  it("has no official count for a committee decision, or for a ward officer", () => {
    expect(dashboard(state, { wardCount: 5, now }).official).toBeNull();
    expect(dashboard(withResponse(bipad(60)), { wardCount: 5, now, wards: [4] }).official).toBeNull();
  });

  it("drops the response day and affected wards once the response is closed", () => {
    const closed = project([...events, makeEvent(ctx, "response.closed", null, { responseId: "resp-namuna-flood", reason: "Done" })]);
    const d = dashboard(closed, { wardCount: 5, now });
    expect(d.responseDay).toBeNull();
    expect(d.wards.some((w) => w.affected)).toBe(false);
  });
});
