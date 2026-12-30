import "fake-indexeddb/auto";
import { beforeAll, describe, expect, it } from "vitest";
import Dexie from "dexie";
import { createApp } from "@junkiri/api";
import { pgliteDb } from "@junkiri/api/db";
import { migrate } from "@junkiri/api/migrations";
<<<<<<< HEAD
import { makeEvent, namuna, project, seededRandom, type Actor, type JunkiriEvent } from "@junkiri/core";
import { SyncEngine } from "./engine";
=======
import { makeEvent, project, seededRandom, type Actor, type JunkiriEvent } from "@junkiri/core";
import * as namuna from "@junkiri/core/fixtures";
import { SyncEngine, wipeAccount } from "./engine";
>>>>>>> eeea343364ca506bdbfaff21af2a2feee2d1c9b3
import { createApi, type FetchLike } from "./http";

// The real API in-process on PGlite; the engine talks to it through a fetch
// adapter that can be switched off to simulate losing signal.

let app: ReturnType<typeof createApp>;
let adminToken = "";
const network = { up: true };
const fetchImpl: FetchLike = async (url, init) => {
  if (!network.up) throw new TypeError("Failed to fetch");
  return app.request(url, init);
};
const api = createApi("", fetchImpl);
const actor: Actor = { userId: "client", displayName: "client", role: "volunteer", orgId: null, deviceId: "client" };
let t = Date.parse("2026-12-30T05:00:00Z");
const rnd = seededRandom(5);
const register = (who: keyof typeof namuna.LIVE_DEMO, familyId: string, ward?: number): JunkiriEvent => {
  t += 1000;
  const details = { ...namuna.detailsFrom(namuna.LIVE_DEMO[who]), ...(ward ? { ward } : {}) };
  return makeEvent({ palikaId: "x", actor, now: () => new Date(t), random: rnd }, "family.registered", details.ward, { familyId, details }) as JunkiriEvent;
};

async function volunteer(name: string, wards: number[]) {
  const person = await api.post<{ enrolmentCode: string }>("/people", { role: "volunteer", name, wards }, adminToken);
  const enrol = await api.post<{ token: string; deviceId: string; palika: { id: string }; user: { id: string } }>("/enrol", { code: person.enrolmentCode });
  return new SyncEngine(`${enrol.palika.id}.${enrol.user.id}.${enrol.deviceId}`, enrol.token, api, { intervalMs: 60_000 });
}

beforeAll(async () => {
  const db = await pgliteDb();
  await migrate(db);
  app = createApp(db, { setupCode: "s" });
  const setup = await api.post<{ token: string }>("/setup", { setupCode: "s", palika: { nameEn: "Sync Palika", nameNe: "सिंक पालिका", wards: 5 }, admin: { name: "Admin", email: "a@sync.np", password: "long-password-1" } });
  adminToken = setup.token;
  await api.post("/people", { role: "palika_officer", name: "Officer", email: "o@sync.np", password: "long-password-1" }, adminToken);
});

describe("sync engine against the real API", () => {
  it("keeps records on the phone with no signal and sends them once it returns", async () => {
    const phone = await volunteer("Sarita", [3, 4]);
    network.up = false;
    await phone.append([register("sarita", "fam-1")]);
    await phone.sync();
    expect(phone.status.online).toBe(false);
    expect(phone.status.outbox).toBe(1);

    network.up = true;
    await phone.sync();
    expect(phone.status.online).toBe(true);
    expect(phone.status.outbox).toBe(0);
    const stored = (await phone.events()).find((e) => e.payload && "familyId" in e.payload && e.payload.familyId === "fam-1");
    expect(stored?.seq).toBeGreaterThan(0);
  });

  it("two phones, one family: the office sees both records and a possible duplicate", async () => {
    const a = await volunteer("A", [4]);
    const b = await volunteer("B", [4]);
    await a.append([register("sarita", "fam-a")]);
    await b.append([register("dipak", "fam-b")]);
    await Promise.all([a.sync(), b.sync()]);
    const login = await api.post<{ token: string; palika: { id: string }; user: { id: string } }>("/auth/login", { email: "o@sync.np", password: "long-password-1" });
    const office = new SyncEngine(`${login.palika.id}.${login.user.id}.web`, login.token, api);
    await office.sync();
    const state = project(await office.events());
    expect(state.duplicates.some((p) => [p.a, p.b].includes("fam-a") && [p.a, p.b].includes("fam-b"))).toBe(true);
    // Each phone also receives the other's record for its ward.
    await a.sync();
    expect(project(await a.events()).families.has("fam-b")).toBe(true);
  });

  it("keeps a refused record visible, with the reason, instead of losing it", async () => {
    const phone = await volunteer("Out of ward", [2]);
    await phone.append([register("sarita", "fam-x", 4)]);
    await phone.sync();
    expect(phone.status.outbox).toBe(0);
    expect(phone.status.rejected).toBe(1);
    const [r] = await phone.rejectedEvents();
    expect(r!.reason).toMatch(/ward 4/);
    expect(project(await phone.events()).families.has("fam-x")).toBe(false);
  });

  it("signs a revoked phone out", async () => {
    let signedOut = false;
    const person = await api.post<{ id: string; enrolmentCode: string }>("/people", { role: "volunteer", name: "Lost", wards: [1] }, adminToken);
    const enrol = await api.post<{ token: string; deviceId: string }>("/enrol", { code: person.enrolmentCode });
    const phone = new SyncEngine(`lost.${enrol.deviceId}`, enrol.token, api, { onSignedOut: () => { signedOut = true; } });
    await phone.sync();
    await api.post(`/devices/${enrol.deviceId}/revoke`, {}, adminToken);
    await phone.sync();
    expect(phone.status.signedOut).toBe(true);
    expect(signedOut).toBe(true);
  });

  it("wipes the account's local data on sign-out", async () => {
    const phone = await volunteer("Shared laptop", [3]);
    await phone.append([register("sarita", "fam-w", 3)]);
    const name = phone.db.name;
    await phone.destroy();
    expect(await Dexie.exists(name)).toBe(false);
  });
<<<<<<< HEAD
=======

  it("signing out in one tab ends the other tabs too, and nothing is downloaded again", async () => {
    const tabA = await volunteer("Two tabs", [3]);
    await tabA.append([register("sarita", "fam-t", 3)]);
    let ended = false;
    const tabB = new SyncEngine(tabA.account, "same-token", api, { intervalMs: 60_000, onSignedOut: () => { ended = true; } });
    await tabB.refresh();
    await tabA.destroy();
    await new Promise((r) => setTimeout(r, 50));
    expect(ended).toBe(true);
    await tabB.sync(); // a late timer in the other tab must not bring the data back
    expect(await Dexie.exists(tabA.db.name)).toBe(false);
  });

  it("drops copies pulled before redaction and pulls them again, keeping unsent records", async () => {
    const account = "old.phone.v1";
    const v1 = new Dexie(`junkiri.${account}`);
    v1.version(1).stores({ events: "id, seq", outbox: "id", rejected: "id", meta: "key" });
    const pulled = { ...register("dipak", "fam-old", 3), seq: 5 };
    const unsent = register("sarita", "fam-new", 3);
    await v1.table("events").bulkPut([pulled, unsent]);
    await v1.table("outbox").put(unsent);
    await v1.table("meta").put({ key: "cursor", value: 5 });
    v1.close();
    const engine = new SyncEngine(account, "token", api, { intervalMs: 60_000 });
    const ids = (await engine.events()).map((e) => e.id);
    expect(ids).toEqual([unsent.id]);
    expect(await engine.db.meta.get("cursor")).toBeUndefined();
    expect(await engine.db.outbox.count()).toBe(1);
    await engine.destroy();
  });

  it("wipes a locked phone without an engine", async () => {
    const phone = await volunteer("Locked phone", [3]);
    await phone.append([register("sarita", "fam-l", 3)]);
    phone.stop();
    await wipeAccount(phone.account);
    expect(await Dexie.exists(phone.db.name)).toBe(false);
  });
>>>>>>> eeea343364ca506bdbfaff21af2a2feee2d1c9b3
});
