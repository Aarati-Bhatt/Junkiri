import { beforeAll, describe, expect, it } from "vitest";
import { generateToken, makeEvent, project, seededRandom, SMALL_WARD_THRESHOLD, type Actor, type EventType, type JunkiriEvent, type Payloads, type PublicWard } from "@junkiri/core";
import * as namuna from "@junkiri/core/fixtures";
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

// Asserts that a palika's public response holds nothing personal from its events.
async function expectNothingPersonal(id: string) {
  const r = await call(`/public/palikas/${id}`);
  expect(r.status).toBe(200);
  const json = JSON.stringify(r.json);
  const rows = await db.query<{ type: string; payload: Record<string, any> }>("select type, payload from events where palika_id = $1", [id]);
  expect(rows.length).toBeGreaterThan(0);
  for (const { type, payload } of rows) {
    const d = payload.details ?? (type === "missed.reported" ? payload : null);
    if (d) {
      expect(json).not.toContain(d.head);
      if (d.tole) expect(json).not.toContain(d.tole);
      if (d.phone) expect(json).not.toContain(d.phone);
      if (d.note) expect(json).not.toContain(d.note);
    }
    if (type === "family.removed") expect(json).not.toContain(payload.reason);
    // The response: its typed reference, the close reason and BIPAD's title are free text.
    if (type === "response.opened" || type === "response.updated") {
      if (payload.details.source.reference) expect(json).not.toContain(payload.details.source.reference);
      const b = payload.details.source.bipad;
      if (b?.title) expect(json).not.toContain(b.title);
      if (b?.titleNe) expect(json).not.toContain(b.titleNe);
    }
    if (type === "response.closed") expect(json).not.toContain(payload.reason);
    if (type === "token.issued") expect(json).not.toContain(payload.code);
  }
  // The small-ward rule: no people counts at all for a ward with too few families,
  // never a count of 1 or 2 as a number, and removal categories below the threshold
  // only inside "other".
  for (const w of r.json.totals.wards as PublicWard[]) {
    if (w.families < SMALL_WARD_THRESHOLD) expect(w.people).toBeNull();
    for (const v of Object.values(w.people ?? {})) {
      if (v !== null) expect(v === 0 || v >= SMALL_WARD_THRESHOLD).toBe(true);
    }
    for (const [category, n] of Object.entries(w.removedByCategory)) {
      if (category !== "other") expect(n).toBeGreaterThanOrEqual(SMALL_WARD_THRESHOLD);
    }
  }
  return r.json;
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

  it("phones never receive removal reasons, or the phone numbers of families others registered", async () => {
    const vol = await enrolVolunteer("Ward 4 phone", [4]);
    const famA = `fam_${"A".repeat(26)}`;
    const famB = `fam_${"B".repeat(26)}`;
    const own = ev("family.registered", 4, { familyId: famB, details: { ...namuna.detailsFrom(namuna.LIVE_DEMO.sarita), head: "Own Test Family", phone: "90000 00888" } });
    const pushed = await sync(admin, [
      ev("family.registered", 4, { familyId: famA, details: { ...namuna.detailsFrom(namuna.LIVE_DEMO.sarita), head: "Office Test Family", phone: "90000 00777" } }),
      ev("family.removed", 4, { familyId: famA, category: "moved_away", reason: "Moved to relatives in a test town" }),
    ]);
    expect(pushed.json.rejected).toEqual([]);
    expect((await sync(vol.token, [own])).json.rejected).toEqual([]);
    const body = JSON.stringify((await sync(vol.token)).json);
    expect(body).toContain("Office Test Family");
    expect(body).not.toContain("90000 00777");
    expect(body).not.toContain("Moved to relatives");
    expect(body).toContain("90000 00888"); // the volunteer's own registration keeps its phone
    // The office still sees everything.
    expect(JSON.stringify((await sync(admin)).json)).toContain("Moved to relatives");
  });

  it("registers a family id once, and refuses events for unknown families", async () => {
    const famC = `fam_${"C".repeat(26)}`;
    const first = ev("family.registered", 2, { familyId: famC, details: { ...namuna.detailsFrom(namuna.LIVE_DEMO.sarita), ward: 2 } });
    const again = ev("family.registered", 3, { familyId: famC, details: { ...namuna.detailsFrom(namuna.LIVE_DEMO.sarita), ward: 3 } });
    const ghost = ev("family.confirmed", null, { familyId: `fam_${"Z".repeat(26)}` });
    const r = await sync(admin, [first, again, ghost]);
    expect(r.json.accepted.map((a: { id: string }) => a.id)).toEqual([first.id]);
    expect(r.json.rejected).toEqual([{ id: again.id, reason: "family id already registered" }, { id: ghost.id, reason: "unknown family" }]);
  });

  it("a ward officer receives their own ward and ward-less events only", async () => {
    await addPerson({ role: "ward_officer", name: "Ward 2 officer", email: "ward2@test.np", password: "long-password-1", wards: [2] });
    const officer = await login("ward2@test.np");
    const events: JunkiriEvent[] = (await sync(officer)).json.events;
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => e.wardId === 2 || e.wardId === null)).toBe(true);
    const families = events.filter((e) => e.type === "family.registered");
    expect(families.length).toBeGreaterThan(0);
    expect(families.every((e) => e.type === "family.registered" && e.payload.details.ward === 2)).toBe(true);
  });

  it("partners never receive family events", async () => {
    await addPerson({ role: "partner_coordinator", name: "Ramesh", email: "ramesh@test.np", password: "long-password-1", org: "Red Cross" });
    const partner = await login("ramesh@test.np");
    const mine = ev("stock.received", null, { items: { food: 5, tarp: 0, hygiene: 0 }, source: "Red Cross" });
    expect((await sync(partner, [mine])).json.rejected).toEqual([]);
    expect((await sync(admin, [ev("stock.received", null, { items: { food: 9, tarp: 0, hygiene: 0 }, source: "Palika store" })])).json.rejected).toEqual([]);
    const pulled = await sync(partner);
    // Only their own organisation's entries; palika-wide totals come from the public aggregates.
    expect(pulled.json.events.map((e: JunkiriEvent) => e.id)).toEqual([mine.id]);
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
    const r = await call(`/public/palikas/${palikaId}/missed`, { body: { ward: 4, head: "Lalita Devi Rana", phone: "90000 00555", tole: "Ghat Tole", note: "Not visited" } });
    expect(r.status).toBe(201);
    expect(JSON.stringify(r.json)).not.toContain("Lalita");
    await addPerson({ role: "ward_officer", name: "Gita", email: "gita@test.np", password: "long-password-1", wards: [4] });
    const ward = project((await sync(await login("gita@test.np"))).json.events);
    expect(ward.missed.map((m) => m.head)).toContain("Lalita Devi Rana");
    const vol = await enrolVolunteer("Ward 4 helper", [4]);
    expect(project((await sync(vol.token)).json.events).missed).toHaveLength(0);
  });

  it("public totals contain no names, phones, toles, notes, reasons or token codes", async () => {
    // A response linked to a (made-up) BIPAD incident whose title names a tole, then closed with a reason.
    const bipad = { id: 900003, title: "Flood at Test Tole Gamma, Test Palika-4", titleNe: "टेस्ट टोल गामा, परीक्षण-४ मा बाढी", incidentOn: "2026-12-26T00:00:00+05:45", loss: null, fetchedAt: "2026-12-30T04:00:00.000Z" };
    const opened = ev("response.opened", null, { responseId: "resp-test", details: { hazard: "flood", startedOn: "2026-12-26", wards: [4], source: { kind: "bipad", reference: "Note for Test Household Delta", bipad } } });
    const closed = ev("response.closed", null, { responseId: "resp-test", reason: "Closed after visiting Test Household Delta" });
    expect((await sync(admin, [opened, closed])).json.rejected).toEqual([]);
    const json = await expectNothingPersonal(palikaId);
    expect(json.totals.response).toMatchObject({ source: { kind: "bipad", bipad: { id: 900003 } } });
    // Response events are palika-wide: never on a volunteer phone or a partner's copy.
    await db.query("delete from rate_limits"); // earlier tests used up this IP's enrolments
    const vol = await enrolVolunteer("Ward 4 response check", [4]);
    expect((await sync(vol.token)).json.events.filter((e: JunkiriEvent) => e.type.startsWith("response."))).toHaveLength(0);
    expect((await sync(await login("ramesh@test.np"))).json.events.filter((e: JunkiriEvent) => e.type.startsWith("response."))).toHaveLength(0);
    expect(json.totals.wards).toHaveLength(5);
    // This palika has wards with one or two families: their people counts are hidden.
    const small = (json.totals.wards as PublicWard[]).filter((w) => w.families > 0 && w.families < SMALL_WARD_THRESHOLD);
    expect(small.length).toBeGreaterThan(0);
    for (const w of small) expect(w.people).toBeNull();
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
    const demo = await expectNothingPersonal(DEMO_PALIKA);
    expect(demo.totals.totals.received).toBe(14);
    // The extra demo palikas: public counts only, each different, nothing personal.
    const { EXTRA_DEMO_PALIKAS } = await import("./seed-demo");
    const received = new Set([14]);
    for (const x of EXTRA_DEMO_PALIKAS) {
      const extra = await expectNothingPersonal(x.id);
      expect(extra.totals.totals.families).toBeGreaterThan(0);
      received.add(extra.totals.totals.received);
    }
    expect(received.size).toBe(3);
    const users = await db.query<{ n: number }>("select count(*)::int as n from users where palika_id = any($1)", [EXTRA_DEMO_PALIKAS.map((x) => x.id)]);
    expect(users[0]!.n).toBe(0);
    // Limits live in Postgres and are shared by every instance: clear the earlier tests' enrolments.
    await db.query("delete from rate_limits");
    const res = await createApp(db, {}).request("/api/enrol", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: again.codes["Sarita"] }) });
    expect(res.status).toBe(201);
    expect(((await res.json()) as { user: { wards: number[] } }).user.wards).toEqual([3, 4]);
  });

  it("removes every demo row and leaves real palikas alone", async () => {
    const { seedDemo, removeDemo, DEMO_PALIKA_IDS } = await import("./seed-demo");
    await seedDemo(db, "demo-password-1");
    const count = async (sql: string, ids: readonly string[]) => (await db.query<{ n: number }>(sql, [ids]))[0]!.n;
    const realEvents = await count("select count(*)::int as n from events where palika_id = any($1)", [palikaId]);
    const realUsers = await count("select count(*)::int as n from users where palika_id = any($1)", [palikaId]);

    expect(await removeDemo(db)).toEqual({ palikas: 3 });
    expect(await count("select count(*)::int as n from palikas where id = any($1)", DEMO_PALIKA_IDS)).toBe(0);
    expect(await count("select count(*)::int as n from events where palika_id = any($1)", DEMO_PALIKA_IDS)).toBe(0);
    expect(await count("select count(*)::int as n from users where palika_id = any($1)", DEMO_PALIKA_IDS)).toBe(0);
    expect(await count("select count(*)::int as n from enrolment_codes where user_id = any($1)", ["usr_demo_sarita", "usr_demo_dipak"])).toBe(0);
    expect(await count("select count(*)::int as n from events where palika_id = any($1)", [palikaId])).toBe(realEvents);
    expect(await count("select count(*)::int as n from users where palika_id = any($1)", [palikaId])).toBe(realUsers);
    // Demo sign-ins stop working.
    const r = await createApp(db, {}).request("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "admin@namuna-demo.example", password: "demo-password-1" }) });
    expect(r.status).not.toBe(200);
    // A second run has nothing to do, and seeding again still works.
    expect(await removeDemo(db)).toEqual({ palikas: 0 });
    await seedDemo(db, "demo-password-1");
    expect(await count("select count(*)::int as n from palikas where id = any($1)", DEMO_PALIKA_IDS)).toBe(3);
  });
});
