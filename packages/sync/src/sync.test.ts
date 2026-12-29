import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { makeEvent, namuna, project, seededRandom, type Actor } from "@junkiri/core";
import { deviceAppend, outboxCount, setOnline, syncDevice } from "./device";
import { ensureSeeded, hubEvents, hubPush, resetDemo } from "./store";

const ctx = (actor: Actor, seed: number) => ({ palikaId: namuna.PALIKA_ID, actor, now: () => new Date("2026-12-28T05:00:00Z"), random: seededRandom(seed) });
const register = (actor: Actor, seed: number, who: keyof typeof namuna.LIVE_DEMO) =>
  makeEvent(ctx(actor, seed), "family.registered", 4, { familyId: `fam-${who}`, details: namuna.detailsFrom(namuna.LIVE_DEMO[who]) });

beforeEach(async () => {
  await resetDemo(["sarita", "dipak"]);
  await ensureSeeded();
});

describe("in-browser sync", () => {
  it("keeps records on the phone while offline, and sends them once signal returns", async () => {
    await setOnline("sarita", false);
    await deviceAppend("sarita", [register(namuna.ACTORS.sarita, 1, "sarita")]);
    expect(await syncDevice("sarita", [3, 4])).toBeNull();
    expect(await outboxCount("sarita")).toBe(1);

    await setOnline("sarita", true);
    const report = await syncDevice("sarita", [3, 4]);
    expect(report?.sent).toBe(1);
    expect(await outboxCount("sarita")).toBe(0);
    expect(project(await hubEvents()).families.has("fam-sarita")).toBe(true);
  });

  it("stores each event once, even when a batch is sent again", async () => {
    const e = register(namuna.ACTORS.sarita, 2, "sarita");
    const first = await hubPush([e]);
    const again = await hubPush([e]);
    expect(again.accepted[0]!.seq).toBe(first.accepted[0]!.seq);
    expect((await hubEvents()).filter((x) => x.id === e.id)).toHaveLength(1);
  });

  it("two offline phones registering one family: both kept, flagged, nothing merged", async () => {
    await setOnline("sarita", false);
    await setOnline("dipak", false);
    await deviceAppend("sarita", [register(namuna.ACTORS.sarita, 3, "sarita")]);
    await deviceAppend("dipak", [register(namuna.ACTORS.dipak, 4, "dipak")]);
    await setOnline("sarita", true);
    await setOnline("dipak", true);
    await syncDevice("sarita", [3, 4]);
    await syncDevice("dipak", [3, 4, 5]);
    const state = project(await hubEvents());
    expect(state.families.has("fam-sarita") && state.families.has("fam-dipak")).toBe(true);
    expect(state.duplicates.some((p) => [p.a, p.b].includes("fam-sarita") && [p.a, p.b].includes("fam-dipak"))).toBe(true);
  });

  it("only sends a phone the events for its own wards", async () => {
    await syncDevice("sarita", [3, 4]);
    const { deviceEvents } = await import("./device");
    const wards = new Set((await deviceEvents("sarita")).map((e) => e.wardId));
    expect([...wards].every((w) => w === null || w === 3 || w === 4)).toBe(true);
  });
});
