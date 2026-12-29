import { describe, expect, it } from "vitest";
import { makeEvent, type EventContext } from "./events";
import { ACTORS, buildNamuna, detailsFrom, LIVE_DEMO, PALIKA_ID } from "./fixtures/namuna";
import { seededRandom } from "./ids";
import { forVolunteer } from "./privacy";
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
