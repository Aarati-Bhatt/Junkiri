import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { makeEvent, seededRandom, type Actor, type ResponseDetails } from "@junkiri/core";
import { createApp } from "./app";
import { forgetBipadDistricts } from "./bipad";
import { pgliteDb } from "./db";
import { migrate } from "./migrations";

// A fake BIPAD Portal. Districts, incidents and counts are invented; no test
// reaches the real portal.

const SETUP = "bipad-setup-code";
const incident = (id: number, extra: Record<string, unknown> = {}) => ({
  id, title: `Flood at Namuna Rural Municipality-${id % 5 + 1}`, titleNe: "नमुना गाउँपालिका-३ मा बाढी", incidentOn: "2026-12-26T00:00:00+05:45",
  wards: [1], point: { type: "Point", coordinates: [0, 0] }, createdBy: { name: "should never be kept" },
  loss: { id: 1, peopleDeathCount: 0, peopleMissingCount: 1, peopleInjuredCount: 2, familyAffectedCount: 40, familyEvacuatedCount: 12, familyRelocatedCount: 0, infrastructureDestroyedHouseCount: 3, infrastructureAffectedHouseCount: 9 },
  ...extra,
});

function fakeBipad() {
  const calls: string[] = [];
  let down = false;
  const fetcher = (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    if (down) throw new Error("offline");
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (url.includes("/district/")) return json({ count: 9e18, results: [{ id: 67, title_en: "Kailali", title_ne: "कैलाली" }, { id: 75, title_en: "Kanchanpur", title_ne: "कन्चनपुर" }] });
    const one = url.match(/\/incident\/(\d+)\//);
    if (one) return Number(one[1]) === 900001 ? json(incident(900001)) : json({ detail: "Not found." }, 404);
    if (url.includes("/incident/")) return json({ count: 9e18, results: [incident(900001), incident(900002, { loss: null }), { id: "junk" }] });
    return json({}, 404);
  }) as typeof fetch;
  return { fetcher, calls, setDown: (v: boolean) => { down = v; } };
}

async function world(district: string) {
  const db = await pgliteDb();
  await migrate(db);
  const bipad = fakeBipad();
  const app = createApp(db, { setupCode: SETUP, bipadFetch: bipad.fetcher });
  const call = async (path: string, init: { token?: string; body?: unknown } = {}) => {
    const res = await app.request(`/api${path}`, {
      method: init.body ? "POST" : "GET",
      headers: { "content-type": "application/json", ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    return { status: res.status, json: (await res.json().catch(() => null)) as any };
  };
  const setup = await call("/setup", { body: { setupCode: SETUP, palika: { nameEn: "Bipad Test Palika", nameNe: "परीक्षण", district, wards: 5 }, admin: { name: "Admin", email: `admin@${Math.random()}.example`, password: "long-password-1" } } });
  expect(setup.status).toBe(201);
  return { call, bipad, admin: setup.json.token as string };
}

describe("BIPAD look-ups", () => {
  beforeEach(() => forgetBipadDistricts());

  it("lists the district's incidents, keeping only the fields Junkiri needs", async () => {
    const w = await world("Kailali");
    const r = await w.call("/bipad/incidents?hazard=flood", { token: w.admin });
    expect(r.status).toBe(200);
    expect(r.json.found).toBe(true);
    expect(r.json.incidents.map((i: { id: number }) => i.id)).toEqual([900001, 900002]);
    expect(r.json.incidents[0].loss).toEqual({ deaths: 0, missing: 1, injured: 2, familiesAffected: 40, familiesEvacuated: 12, familiesRelocated: 0, housesDestroyed: 3, housesDamaged: 9 });
    expect(r.json.incidents[1].loss).toBeNull();
    expect(JSON.stringify(r.json)).not.toContain("should never be kept");
    const list = w.bipad.calls.find((u) => u.includes("/incident/?"))!;
    expect(list).toContain("district=67");
    expect(list).toContain("hazard=11");
  });

  it("matches the district written in Nepali too, and says when there is no such district", async () => {
    const ne = await world("कैलाली");
    expect((await ne.call("/bipad/incidents", { token: ne.admin })).json.found).toBe(true);
    forgetBipadDistricts();
    const none = await world("Namuna District");
    const r = await none.call("/bipad/incidents", { token: none.admin });
    expect(r.json).toEqual({ district: "Namuna District", found: false, incidents: [] });
  });

  it("looks up one incident by number", async () => {
    const w = await world("Kailali");
    expect((await w.call("/bipad/incidents/900001", { token: w.admin })).json.title).toContain("Namuna");
    expect((await w.call("/bipad/incidents/123", { token: w.admin })).status).toBe(404);
    expect((await w.call("/bipad/incidents/12a", { token: w.admin })).status).toBe(400);
    expect((await w.call("/bipad/incidents?hazard=volcano", { token: w.admin })).status).toBe(400);
  });

  it("answers 502 when BIPAD is down", async () => {
    const w = await world("Kailali");
    w.bipad.setDown(true);
    expect((await w.call("/bipad/incidents", { token: w.admin })).status).toBe(502);
    expect((await w.call("/bipad/incidents/900001", { token: w.admin })).status).toBe(502);
  });

  it("is only for the roles that record a response", async () => {
    const w = await world("Kailali");
    expect((await w.call("/bipad/incidents")).status).toBe(401);
    await w.call("/people", { token: w.admin, body: { role: "ward_officer", name: "Ward 2", email: "w2@bipad.example", password: "long-password-1", wards: [2] } });
    await w.call("/people", { token: w.admin, body: { role: "partner_coordinator", name: "Partner", email: "p@bipad.example", password: "long-password-1", org: "Red Cross" } });
    await w.call("/people", { token: w.admin, body: { role: "palika_officer", name: "Officer", email: "o@bipad.example", password: "long-password-1" } });
    const login = async (email: string) => (await w.call("/auth/login", { body: { email, password: "long-password-1" } })).json.token as string;
    expect((await w.call("/bipad/incidents", { token: await login("w2@bipad.example") })).status).toBe(403);
    expect((await w.call("/bipad/incidents", { token: await login("p@bipad.example") })).status).toBe(403);
    expect((await w.call("/bipad/incidents", { token: await login("o@bipad.example") })).status).toBe(200);
    const vol = await w.call("/people", { token: w.admin, body: { role: "volunteer", name: "Vol", wards: [4] } });
    const phone = (await w.call("/enrol", { body: { code: vol.json.enrolmentCode } })).json.token;
    expect((await w.call("/bipad/incidents", { token: phone })).status).toBe(403);
  });
});

describe("response events through sync", () => {
  let w: Awaited<ReturnType<typeof world>>;
  beforeAll(async () => { w = await world("Kailali"); });
  const actor: Actor = { userId: "x", displayName: "x", role: "palika_admin", orgId: null, deviceId: "x" };
  let clock = Date.parse("2026-12-30T04:00:00Z");
  const opened = (details: ResponseDetails) =>
    makeEvent({ palikaId: "ignored", actor, now: () => new Date(clock += 1000), random: seededRandom(clock) }, "response.opened", null, { responseId: `r-${clock}`, details });
  const details: ResponseDetails = { hazard: "flood", startedOn: "2026-12-26", wards: [3, 4], source: { kind: "committee", reference: "Decision 4, demo meeting", bipad: null } };

  it("accepts a response with no ward, and shows it publicly without the typed reference", async () => {
    const r = await w.call("/sync", { token: w.admin, body: { cursor: 0, events: [opened(details)] } });
    expect(r.json.rejected).toEqual([]);
    const me = await w.call("/me", { token: w.admin });
    const pub = await w.call(`/public/palikas/${me.json.palika.id}`);
    expect(pub.json.totals.response).toMatchObject({ hazard: "flood", wards: [3, 4], source: { kind: "committee", bipad: null } });
    expect(JSON.stringify(pub.json)).not.toContain("Decision 4");
  });

  it("rejects a ward the palika does not have", async () => {
    const r = await w.call("/sync", { token: w.admin, body: { cursor: 0, events: [opened({ ...details, wards: [4, 9] })] } });
    expect(r.json.rejected[0].reason).toBe("ward outside this palika");
  });

  it("rejects a response from a ward officer", async () => {
    await w.call("/people", { token: w.admin, body: { role: "ward_officer", name: "Ward 3", email: "w3@bipad.example", password: "long-password-1", wards: [3] } });
    const ward3 = (await w.call("/auth/login", { body: { email: "w3@bipad.example", password: "long-password-1" } })).json.token;
    const r = await w.call("/sync", { token: ward3, body: { cursor: 0, events: [opened(details)] } });
    expect(r.json.rejected[0].reason).toContain("may not response.opened");
  });
});

describe("the demo palika", () => {
  it("can look up BIPAD but never link a real incident, so the demo stays fictional", async () => {
    const db = await pgliteDb();
    await migrate(db);
    const { seedDemo } = await import("./seed-demo");
    await seedDemo(db, "demo-password-1");
    const app = createApp(db, { bipadFetch: fakeBipad().fetcher });
    const call = async (path: string, token?: string, body?: unknown) => {
      const res = await app.request(`/api${path}`, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
      return (await res.json()) as any;
    };
    const token = (await call("/auth/login", undefined, { email: "kamala@namuna-demo.example", password: "demo-password-1" })).token as string;
    expect((await call("/bipad/incidents", token)).found).toBe(true);
    const actor: Actor = { userId: "x", displayName: "x", role: "palika_officer", orgId: null, deviceId: "x" };
    const e = makeEvent({ palikaId: "ignored", actor, now: () => new Date(), random: seededRandom(3) }, "response.updated", null, {
      responseId: "resp-namuna-flood",
      details: { hazard: "flood", startedOn: "2026-12-26", wards: [3], source: { kind: "bipad", reference: "", bipad: { id: 900001, title: "t", titleNe: "t", incidentOn: "2026-12-26", loss: null, fetchedAt: "2026-12-30" } } },
    });
    const r = await call("/sync", token, { cursor: 0, events: [e] });
    expect(r.rejected[0].reason).toBe("demo palikas cannot link a real BIPAD incident");
  });
});
