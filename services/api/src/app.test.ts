import { beforeAll, describe, expect, it } from "vitest";
import { generateToken, makeEvent, namuna, project, seededRandom, type Actor, type EventType, type JunkiriEvent, type Payloads } from "@junkiri/core";
import { createApp } from "./app";
import { pgliteDb, type Db } from "./db";
import { migrate } from "./migrations";

// Fictional people only. Every request goes through the real routes and a
// real Postgres (PGlite).

const SETUP = "test-setup-code";
let db: Db;
let app: ReturnType<typeof createApp>;
let admin = "";
let palikaId = "";

const fake: Actor = { userId: "fake", displayName: "Fake", role: "palika_admin", orgId: null, deviceId: "fake" };
let clock = Date.parse("2026-12-30T04:00:00Z");
const rnd = seededRandom(9);
function ev<T extends EventType>(type: T, ward: number | null, payload: Payloads[T]): JunkiriEvent {
  clock += 1000;
  return makeEvent({ palikaId: "ignored", actor: fake, now: () => new Date(clock), random: rnd }, type, ward, payload) as JunkiriEvent;
}

async function call(path: string, init: { method?: string; token?: string; body?: unknown } = {}) {
  const res = await app.request(`/api${path}`, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: { "content-type": "application/json", ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  return { status: res.status, json: (await res.json()) as any };
}

const sync = (token: string, events: JunkiriEvent[] = [], cursor = 0) => call("/sync", { token, body: { cursor, events } });

async function addPerson(body: Record<string, unknown>) {
  const r = await call("/people", { token: admin, body });
  expect(r.status, JSON.stringify(r.json)).toBe(201);
  return r.json as { id: string; enrolmentCode?: string };
}
async function login(email: string, password = "long-password-1") {
  const r = await call("/auth/login", { body: { email, password } });
  expect(r.status).toBe(200);
  return r.json.token as string;
}
async function enrolVolunteer(name: string, wards: number[]) {
  const p = await addPerson({ role: "volunteer", name, wards });
  const r = await call("/enrol", { body: { code: p.enrolmentCode!.toLowerCase(), label: "Test phone" } });
  expect(r.status).toBe(201);
  return { token: r.json.token as string, deviceId: r.json.deviceId as string, code: p.enrolmentCode! };
}

const registration = (who: keyof typeof namuna.LIVE_DEMO, familyId: string) =>
  ev("family.registered", namuna.LIVE_DEMO[who].ward, { familyId, details: namuna.detailsFrom(namuna.LIVE_DEMO[who]) });

beforeAll(async () => {
  db = await pgliteDb();
  await migrate(db);
  app = createApp(db, { setupCode: SETUP });
});

describe("setup and sign-in", () => {
  it("refuses a wrong setup code", async () => {
    const r = await call("/setup", { body: { setupCode: "nope", palika: { nameEn: "Test Palika", nameNe: "परीक्षण पालिका", wards: 5 }, admin: { name: "Admin", email: "admin@test.np", password: "long-password-1" } } });
    expect(r.status).toBe(403);
  });

  it("creates a palika and its admin, then signs in", async () => {
    const r = await call("/setup", { body: { setupCode: SETUP, palika: { nameEn: "Test Palika", nameNe: "परीक्षण पालिका", district: "Kailali", wards: 5 }, admin: { name: "Admin", email: "admin@test.np", password: "long-password-1" } } });
    expect(r.status).toBe(201);
    expect(r.json.user.role).toBe("palika_admin");
    palikaId = r.json.palika.id;
    admin = await login("admin@test.np");
    expect((await call("/me", { token: admin })).json.palika.wards).toBe(5);
    expect((await call("/auth/login", { body: { email: "admin@test.np", password: "wrong-password" } })).status).toBe(401);
  });

  it("enrolment codes work once", async () => {
    const p = await addPerson({ role: "volunteer", name: "Asha", wards: [2] });
    expect((await call("/enrol", { body: { code: p.enrolmentCode } })).status).toBe(201);
    expect((await call("/enrol", { body: { code: p.enrolmentCode } })).status).toBe(401);
  });

  it("only the admin manages people", async () => {
    await addPerson({ role: "palika_officer", name: "Kamala", email: "kamala@test.np", password: "long-password-1" });
    const officer = await login("kamala@test.np");
    expect((await call("/people", { token: officer })).status).toBe(403);
    expect((await call("/people", { token: officer, body: { role: "volunteer", name: "X", wards: [1] } })).status).toBe(403);
  });
});

describe("sync", () => {
  it("stores an event once, sets the actor from the session, and keeps volunteers in their wards", async () => {
    const sarita = await enrolVolunteer("Sarita", [3, 4]);
    const inWard = registration("sarita", "fam-a");
    const outside = ev("family.registered", 1, { familyId: "fam-b", details: { ...namuna.detailsFrom(namuna.LIVE_DEMO.sarita), ward: 1 } });
    const decision = ev("duplicate.resolved", 4, { a: "fam-a", b: "fam-a", outcome: "different", keep: null });
    const first = await sync(sarita.token, [inWard, outside, decision]);
    expect(first.status).toBe(200);
    expect(first.json.accepted.map((a: { id: string }) => a.id)).toEqual([inWard.id]);
    expect(first.json.rejected.map((r: { id: string }) => r.id)).toEqual([outside.id, decision.id]);

    const again = await sync(sarita.token, [inWard]);
    expect(again.json.accepted[0].seq).toBe(first.json.accepted[0].seq);
    const [row] = await db.query<{ actor: Actor; n: number }>("select actor, (select count(*)::int from events where id = $1) as n from events where id = $1", [inWard.id]);
    expect(row!.n).toBe(1);
    expect(row!.actor.role).toBe("volunteer");
    expect(row!.actor.displayName).toBe("Sarita");
    expect(row!.actor.deviceId).toBe(sarita.deviceId);
  });

  it("rejects registrations without consent and malformed events", async () => {
    const v = await enrolVolunteer("Mina", [4]);
    const noConsent = ev("family.registered", 4, { familyId: "fam-nc", details: { ...namuna.detailsFrom(namuna.LIVE_DEMO.sarita), consent: false } });
    const r = await sync(v.token, [noConsent, { nonsense: true } as unknown as JunkiriEvent]);
    expect(r.json.accepted).toHaveLength(0);
    expect(r.json.rejected[0].reason).toMatch(/consent/);
  });

  it("two volunteers, one family: both kept and flagged for the office", async () => {
    const dipak = await enrolVolunteer("Dipak", [3, 4, 5]);
    expect((await sync(dipak.token, [registration("dipak", "fam-c")])).json.accepted).toHaveLength(1);
    const officer = await login("kamala@test.np");
    const pulled = await sync(officer);
    const state = project(pulled.json.events);
    expect(state.families.has("fam-a") && state.families.has("fam-c")).toBe(true);
    expect(state.duplicates.some((p) => [p.a, p.b].includes("fam-a") && [p.a, p.b].includes("fam-c"))).toBe(true);

    const resolve = ev("duplicate.resolved", null, { a: "fam-a", b: "fam-c", outcome: "same", keep: "fam-a" });
    expect((await sync(officer, [resolve])).json.accepted).toHaveLength(1);
    const [stored] = await db.query<{ ward_id: number }>("select ward_id from events where id = $1", [resolve.id]);
    expect(stored!.ward_id).toBe(4); // the server worked out the ward
  });

  it("a token used on two phones: both stored, the first counts, the office sees a conflict", async () => {
    const officer = await login("kamala@test.np");
    const code = generateToken(seededRandom(77));
    await sync(officer, [ev("stock.received", null, { items: { food: 10, tarp: 10, hygiene: 10 }, source: "Test stock" }),
      ev("token.issued", 4, { code, familyId: "fam-a", roundId: "r1", items: { food: 2, tarp: 1, hygiene: 1 }, place: "Ward 4 office", window: "tomorrow", channel: "paper" })]);
    const one = await enrolVolunteer("One", [4]);
    const two = await enrolVolunteer("Two", [4]);
    const pull = await sync(one.token);
    expect(pull.json.events.some((e: JunkiriEvent) => e.type === "token.issued")).toBe(true);
    await sync(two.token, [ev("token.redeemed", 4, { code, familyId: "fam-a" })]);
    await sync(one.token, [ev("token.redeemed", 4, { code, familyId: "fam-a" })]);
    const state = project((await sync(officer)).json.events);
    expect(state.families.get("fam-a")!.status).toBe("received");
    expect(state.conflicts).toHaveLength(1);
    expect(state.conflicts[0]!.first.by.displayName).toBe("Two");
  });

  it("partners never receive family events", async () => {
    await addPerson({ role: "partner_coordinator", name: "Ramesh", email: "ramesh@test.np", password: "long-password-1", org: "Red Cross" });
    const partner = await login("ramesh@test.np");
    const pulled = await sync(partner);
    expect(pulled.json.events.length).toBeGreaterThan(0);
    expect(pulled.json.events.every((e: JunkiriEvent) => e.type === "stock.received")).toBe(true);
    const r = await sync(partner, [ev("family.registered", 4, { familyId: "fam-p", details: namuna.detailsFrom(namuna.LIVE_DEMO.sarita) })]);
    expect(r.json.rejected).toHaveLength(1);
  });

  it("a revoked phone is locked out at once", async () => {
    const v = await enrolVolunteer("Lost phone", [4]);
    expect((await sync(v.token)).status).toBe(200);
    expect((await call(`/devices/${v.deviceId}/revoke`, { token: admin, body: {} })).status).toBe(200);
    expect((await sync(v.token)).status).toBe(401);
  });

  it("pages large pulls without skipping events", async () => {
    const officer = await login("kamala@test.np");
    let cursor = 0;
    const seen = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const r = await sync(officer, [], cursor);
      for (const e of r.json.events as JunkiriEvent[]) seen.add(e.id);
      cursor = r.json.cursor;
      if (!r.json.more) break;
    }
    const [{ n }] = (await db.query<{ n: number }>("select count(*)::int as n from events where palika_id = $1", [palikaId])) as [{ n: number }];
    expect(seen.size).toBe(n);
  });
});

describe("public", () => {
  it("missed reports reach the ward office, never volunteers or the public", async () => {
    const r = await call(`/public/palikas/${palikaId}/missed`, { body: { ward: 4, head: "Lalita Devi Rana", phone: "98000 00555", tole: "Ghat Tole", note: "Not visited" } });
    expect(r.status).toBe(201);
    expect(JSON.stringify(r.json)).not.toContain("Lalita");
    await addPerson({ role: "ward_officer", name: "Gita", email: "gita@test.np", password: "long-password-1", wards: [4] });
    const ward = project((await sync(await login("gita@test.np"))).json.events);
    expect(ward.missed.map((m) => m.head)).toContain("Lalita Devi Rana");
    const vol = await enrolVolunteer("Ward 4 helper", [4]);
    expect(project((await sync(vol.token)).json.events).missed).toHaveLength(0);
  });

  it("public totals contain no names, phones, toles or token codes", async () => {
    const r = await call(`/public/palikas/${palikaId}`);
    expect(r.status).toBe(200);
    const json = JSON.stringify(r.json);
    const rows = await db.query<{ type: string; payload: Record<string, any> }>("select type, payload from events where palika_id = $1", [palikaId]);
    for (const { type, payload } of rows) {
      const d = payload.details ?? (type === "missed.reported" ? payload : null);
      if (d) {
        expect(json).not.toContain(d.head);
        if (d.tole) expect(json).not.toContain(d.tole);
        if (d.phone) expect(json).not.toContain(d.phone);
      }
      if (type === "token.issued") expect(json).not.toContain(payload.code);
    }
    expect(r.json.totals.wards).toHaveLength(5);
  });

  it("lists palikas without private details", async () => {
    const r = await call("/public/palikas");
    expect(r.json.palikas[0]).toEqual({ id: palikaId, nameEn: "Test Palika", nameNe: "परीक्षण पालिका", district: "Kailali", wards: 5 });
  });
});

describe("demo seed", () => {
  it("creates the fictional demo palika without touching real palikas", async () => {
    const { seedDemo, DEMO_PALIKA } = await import("./seed-demo");
    const before = await db.query<{ n: number }>("select count(*)::int as n from events where palika_id = $1", [palikaId]);
    const { codes } = await seedDemo(db, "demo-password-1");
    const again = await seedDemo(db, "demo-password-1"); // re-runnable
    expect(Object.keys(again.codes)).toEqual(Object.keys(codes));
    const after = await db.query<{ n: number }>("select count(*)::int as n from events where palika_id = $1", [palikaId]);
    expect(after[0]!.n).toBe(before[0]!.n);
    const demo = (await call(`/public/palikas/${DEMO_PALIKA}`)).json;
    expect(demo.totals.totals.received).toBe(14);
    const enrol = await call("/enrol", { body: { code: again.codes["Sarita"] } });
    expect(enrol.status).toBe(201);
    expect(enrol.json.user.wards).toEqual([3, 4]);
  });
});
