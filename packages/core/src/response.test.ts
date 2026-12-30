import { describe, expect, it } from "vitest";
import { can } from "./access";
import { makeEvent, type EventContext, type JunkiriEvent } from "./events";
import { ACTORS, buildNamuna, PALIKA_ID } from "./fixtures/namuna";
import { seededRandom } from "./ids";
import { publicTotals } from "./privacy";
import { currentResponse, project } from "./projections";
import { situationReport } from "./report";
import { BIPAD_HAZARD, HAZARDS, type ResponseDetails } from "./response";
import { authorize, parseIncoming } from "./schemas";
import type { Actor } from "./types";

let tick = 0;
const ctx = (actor: Actor): EventContext => ({ palikaId: PALIKA_ID, actor, now: () => new Date(Date.UTC(2026, 11, 28, 5, tick++)), random: seededRandom(900 + tick) });

// A made-up BIPAD incident: the id, title and counts are invented.
const bipad = {
  id: 900001, title: "Flood at Namuna Rural Municipality-3", titleNe: "नमुना गाउँपालिका-३ मा बाढी", incidentOn: "2026-12-26T00:00:00+05:45",
  loss: { deaths: 0, missing: 1, injured: 2, familiesAffected: 40, familiesEvacuated: 12, familiesRelocated: 0, housesDestroyed: 3, housesDamaged: 9 },
  fetchedAt: "2026-12-28T05:00:00.000Z",
};
const fromBipad: ResponseDetails = { hazard: "flood", startedOn: "2026-12-26", wards: [3, 4], source: { kind: "bipad", reference: "", bipad } };
const fromCommittee: ResponseDetails = { hazard: "flood", startedOn: "2026-12-26", wards: [3, 4, 5], source: { kind: "committee", reference: "Decision 4, demo meeting", bipad: null } };

const opened = (details = fromBipad, id = "resp-1") => makeEvent(ctx(ACTORS.kamala), "response.opened", null, { responseId: id, details });
const withSeq = (events: JunkiriEvent[]) => events.map((e, i) => ({ ...e, seq: 1000 + i }));

describe("response projection", () => {
  it("starts with no response", () => {
    expect(currentResponse(project([]))).toBeNull();
  });

  it("opens, updates with the latest record, closes and reopens, keeping each step", () => {
    const open = opened();
    const update = makeEvent(ctx(ACTORS.kamala), "response.updated", null, { responseId: "resp-1", details: fromCommittee });
    const close = makeEvent(ctx(ACTORS.kamala), "response.closed", null, { responseId: "resp-1", reason: "Relief finished" });
    let r = currentResponse(project(withSeq([open, update, close])))!;
    expect(r.details.source.kind).toBe("committee");
    expect(r.details.wards).toEqual([3, 4, 5]);
    expect(r.closed?.reason).toBe("Relief finished");
    const reopen = makeEvent(ctx(ACTORS.kamala), "response.reopened", null, { responseId: "resp-1" });
    r = currentResponse(project(withSeq([open, update, close, reopen])))!;
    expect(r.closed).toBeNull();
    expect(r.history).toEqual([open.id, update.id, close.id, reopen.id]);
  });

  it("keeps the first of two offline openings with the same id", () => {
    const a = opened(fromBipad);
    const b = opened(fromCommittee);
    const [first, second] = withSeq([b, a]);
    expect(currentResponse(project([second!, first!]))!.details.source.kind).toBe("committee");
  });

  it("shows the latest open response before a newer closed one", () => {
    const one = opened(fromBipad, "resp-1");
    const two = opened(fromCommittee, "resp-2");
    const closeTwo = makeEvent(ctx(ACTORS.kamala), "response.closed", null, { responseId: "resp-2", reason: "Opened by mistake" });
    expect(currentResponse(project(withSeq([one, two, closeTwo])))!.id).toBe("resp-1");
  });

  it("ignores updates to a response that was never opened", () => {
    const stray = makeEvent(ctx(ACTORS.kamala), "response.updated", null, { responseId: "nope", details: fromBipad });
    expect(project([stray]).responses).toEqual([]);
  });
});

describe("response validation", () => {
  const parse = (details: unknown) => parseIncoming({ ...opened(), payload: { responseId: "resp-1", details } });

  it("accepts a BIPAD incident or a decision with its reference", () => {
    expect(parse(fromBipad).ok).toBe(true);
    expect(parse(fromCommittee).ok).toBe(true);
  });

  it("accepts every kind of disaster, not only floods, and rejects an unknown one", () => {
    for (const hazard of HAZARDS) expect(parse({ ...fromCommittee, hazard }).ok).toBe(true);
    expect(HAZARDS).toEqual(expect.arrayContaining(["flood", "landslide", "earthquake", "fire", "windstorm", "coldwave", "other"]));
    expect(parse({ ...fromCommittee, hazard: "meteor" }).ok).toBe(false);
  });

  it("maps each disaster to BIPAD's own hazard id, and other to none", () => {
    expect(BIPAD_HAZARD).toEqual({ flood: 11, landslide: 17, earthquake: 8, fire: 10, windstorm: 24, coldwave: 6, other: null });
  });

  it("needs the BIPAD incident when the source is BIPAD", () => {
    expect(parse({ ...fromBipad, source: { kind: "bipad", reference: "", bipad: null } }).ok).toBe(false);
  });

  it("needs a reference for any other source", () => {
    expect(parse({ ...fromCommittee, source: { kind: "committee", reference: "  ", bipad: null } }).ok).toBe(false);
    expect(parse({ ...fromCommittee, source: { kind: "dhm", reference: "", bipad: null } }).ok).toBe(false);
  });

  it("rejects no wards, repeated wards and a bad date", () => {
    expect(parse({ ...fromBipad, wards: [] }).ok).toBe(false);
    expect(parse({ ...fromBipad, wards: [3, 3] }).ok).toBe(false);
    expect(parse({ ...fromBipad, startedOn: "26/12/2026" }).ok).toBe(false);
  });

  it("lets only the palika officer and admin record a response", () => {
    const e = opened();
    for (const [actor, allowed] of [[ACTORS.kamala, true], [ACTORS.gita, false], [ACTORS.ramesh, false], [ACTORS.sarita, false]] as const) {
      const wards = actor.role === "palika_officer" ? null : [4];
      expect(authorize(e, { role: actor.role, wards }, can, null) === null).toBe(allowed);
    }
  });
});

describe("response on the public page and in the report", () => {
  // The Namuna fixture opens a response at the end; most tests here bring their own.
  const all = buildNamuna().events;
  const events = all.filter((e) => !e.type.startsWith("response."));

  it("comes with the demo story, on a committee decision", () => {
    expect(publicTotals(project(all), PALIKA_ID).response?.source).toEqual({ kind: "committee", bipad: null });
  });

  it("shows the disaster, wards and BIPAD incident publicly, but not the typed reference or who recorded it", () => {
    const pub = publicTotals(project([...events, opened({ ...fromBipad, source: { ...fromBipad.source, reference: "Note from the officer" } })]), PALIKA_ID).response!;
    expect(pub).toEqual({ hazard: "flood", startedOn: "2026-12-26", wards: [3, 4], closedOn: null, source: { kind: "bipad", bipad: { id: 900001, incidentOn: bipad.incidentOn } } });
    const text = JSON.stringify(pub);
    expect(text).not.toContain("Note from the officer");
    expect(text).not.toContain(ACTORS.kamala.displayName);
    // BIPAD titles are free text that can name a tole: only the number goes out.
    expect(text).not.toContain(bipad.title);
    expect(text).not.toContain(bipad.titleNe);
  });

  it("gives a committee decision publicly as its kind only", () => {
    const pub = publicTotals(project([...events, opened(fromCommittee)]), PALIKA_ID).response!;
    expect(pub.source).toEqual({ kind: "committee", bipad: null });
    expect(JSON.stringify(pub)).not.toContain("Decision 4");
  });

  it("is null on the public page until a response is opened", () => {
    expect(publicTotals(project(events), PALIKA_ID).response).toBeNull();
  });

  it("carries the whole record, with BIPAD's losses, in the internal report", () => {
    const r = situationReport(project([...events, opened(fromCommittee)]), { wardCount: 5, now: new Date("2026-12-28T12:00:00Z") });
    expect(r.response?.details.source.reference).toBe("Decision 4, demo meeting");
    expect(situationReport(project([...events, opened()]), { wardCount: 5, now: new Date() }).response?.details.source.bipad?.loss?.familiesAffected).toBe(40);
  });
});
