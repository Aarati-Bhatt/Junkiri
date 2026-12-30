import { describe, expect, it } from "vitest";
import { buildNamuna, PALIKA_ID } from "./fixtures/namuna";
import { makeEvent } from "./events";
import { seededRandom } from "./ids";
import { project, wardTotals } from "./projections";
import { situationReport } from "./report";

const { events } = buildNamuna();
const state = project(events);
const now = new Date("2026-12-28T12:00:00Z");

describe("situation report", () => {
  it("adds up to the same totals as the ward table", () => {
    const r = situationReport(state, { wardCount: 5, now });
    const rows = wardTotals(state, 5);
    expect(r.totals.families).toBe(rows.reduce((s, w) => s + w.families, 0));
    expect(r.totals.received + r.totals.token + r.totals.nothing).toBe(r.totals.families);
    expect(r.tokens.openSms + r.tokens.openPaper).toBe(r.tokens.open);
    expect(r.totals.people).toBeGreaterThanOrEqual(r.totals.families);
  });

  it("holds no name, phone, tole or token code", () => {
    const text = JSON.stringify(situationReport(state, { wardCount: 5, now }));
    for (const f of state.families.values()) {
      expect(text).not.toContain(f.details.head);
      if (f.details.phone) expect(text).not.toContain(f.details.phone);
      if (f.details.tole) expect(text).not.toContain(f.details.tole);
    }
    for (const code of state.tokens.keys()) expect(text).not.toContain(code);
  });

  it("counts only what happened inside the window", () => {
    const all = situationReport(state, { wardCount: 5, now, hours: 24 * 30 });
    const none = situationReport(state, { wardCount: 5, now: new Date("2026-12-20T00:00:00Z") });
    expect(all.window.registered).toBe(all.totals.families);
    expect(all.window.handedOver).toBe(all.tokens.collected);
    expect(none.window).toMatchObject({ registered: 0, handedOver: 0, tokensIssued: 0, missedReported: 0 });
  });

  it("keeps a ward officer to their own wards", () => {
    const r = situationReport(state, { wardCount: 5, now, wards: [3] });
    expect(r.wards.map((w) => w.ward)).toEqual([3]);
    expect(r.totals.families).toBe(wardTotals(state, 5)[2]!.families);
  });

  it("counts a removed family by category, not among the families", () => {
    const f = [...state.families.values()].find((x) => !x.removal && !x.mergedInto)!;
    const actor = { userId: "u-k", displayName: "Kamala", role: "palika_officer" as const, orgId: null, deviceId: "web" };
    const removed = makeEvent({ palikaId: PALIKA_ID, actor, now: () => now, random: seededRandom(3) }, "family.removed", f.details.ward, { familyId: f.id, category: "moved_away", reason: "Moved" });
    const before = situationReport(state, { wardCount: 5, now });
    const after = situationReport(project([...events, removed]), { wardCount: 5, now });
    expect(after.totals.families).toBe(before.totals.families - 1);
    expect(after.removedBy.moved_away).toBe((before.removedBy.moved_away ?? 0) + 1);
  });
});
