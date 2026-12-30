import { beforeAll, describe, expect, it } from "vitest";
import { generateToken, makeEvent, seededRandom, SMALL_WARD_THRESHOLD, type Actor, type EventType, type JunkiriEvent, type Payloads } from "@junkiri/core";
import * as namuna from "@junkiri/core/fixtures";
import { createApp } from "./app";
import { pgliteDb, type Db } from "./db";
import { migrate } from "./migrations";
import { seedDemo } from "./seed-demo";
import { sparrow, type SmsProvider } from "./sms";

// Fictional families only. Phone numbers here are never sent anywhere: the
// providers below record what they would send.

const SETUP = "sms-setup-code";
const KEY = "inbound-test-key";
const rnd = seededRandom(21);
const fake: Actor = { userId: "fake", displayName: "Fake", role: "palika_admin", orgId: null, deviceId: "fake" };
let clock = Date.parse("2026-12-30T04:00:00Z");
const ev = <T extends EventType>(type: T, ward: number | null, payload: Payloads[T]): JunkiriEvent => {
  clock += 1000;
  return makeEvent({ palikaId: "ignored", actor: fake, now: () => new Date(clock), random: rnd }, type, ward, payload) as JunkiriEvent;
};

type Sent = { to: string; text: string };
function recorder(real: boolean, fail = false): SmsProvider & { sent: Sent[] } {
  const sent: Sent[] = [];
  return { name: real ? "sparrow" : "simulator", real, sent, send: async (to, text) => { sent.push({ to, text }); return fail ? { ok: false, error: "sparrow 1012: No Credits Available" } : { ok: true, ref: "r1" }; } };
}

async function world(provider: SmsProvider, palikaName = "Sms Test Palika") {
  const db: Db = await pgliteDb();
  await migrate(db);
  const app = createApp(db, { setupCode: SETUP, sms: { inboundKey: KEY, lang: "en" }, smsProvider: provider });
  const call = async (path: string, init: { method?: string; token?: string; body?: unknown } = {}) => {
    const res = await app.request(`/api${path}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: { "content-type": "application/json", ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* plain-text reply */ }
    return { status: res.status, json, text };
  };
  const setup = await call("/setup", { body: { setupCode: SETUP, palika: { nameEn: palikaName, nameNe: "परीक्षण", district: "Kailali", wards: 5, contact: "091-520000" }, admin: { name: "Admin", email: `admin@${Date.now()}${Math.random()}.example`, password: "long-password-1" } } });
  expect(setup.status).toBe(201);
  return { db, app, call, admin: setup.json.token as string, palikaId: setup.json.palika.id as string };
}

const family = (familyId: string, phone: string | null, ward = 4) =>
  ev("family.registered", ward, { familyId, details: { ...namuna.detailsFrom(namuna.LIVE_DEMO.sarita), ward, phone } });
const token = (familyId: string, ward = 4, channel: "sms" | "paper" = "sms") => {
  const code = generateToken(rnd);
  return { code, event: ev("token.issued", ward, { code, familyId, roundId: "r1", items: { food: 2, tarp: 1, hygiene: 0 }, place: "Ward 4 office", window: "tomorrow", channel }) };
};

describe("token SMS", () => {
  let w: Awaited<ReturnType<typeof world>>;
  const provider = recorder(false);
  beforeAll(async () => { w = await world(provider); });

  it("sends one message per SMS token when tokens sync, and none for paper", async () => {
    const a = token("fam-1"), b = token("fam-2", 4, "paper");
    const r = await w.call("/sync", { token: w.admin, body: { cursor: 0, events: [family("fam-1", "90000 00301"), family("fam-2", null), a.event, b.event] } });
    expect(r.json.accepted).toHaveLength(4);
    expect(provider.sent).toHaveLength(1);
    expect(provider.sent[0]!.to).toBe("9000000301");
    expect(provider.sent[0]!.text).toContain(a.code);
    expect(provider.sent[0]!.text).toContain("Ward 4 office");
    // Syncing the same batch again sends nothing new.
    await w.call("/sync", { token: w.admin, body: { cursor: 0, events: [a.event] } });
    expect(provider.sent).toHaveLength(1);
  });

  it("keeps no full phone number in the message log", async () => {
    const rows = await w.db.query<Record<string, unknown>>("select * from sms_messages");
    const all = JSON.stringify(rows);
    expect(all).not.toContain("9000000301");
    expect(all).not.toContain("90000 00301");
    expect(rows.find((x) => x.kind === "token")!.to_masked).toBe("•••301");
  });

  it("shows the log to office staff only, scoped to a ward officer's ward", async () => {
    const log = await w.call("/sms", { token: w.admin });
    expect(log.status).toBe(200);
    expect(log.json.provider).toBe("simulator");
    expect(log.json.messages[0]).toMatchObject({ kind: "token", status: "sent", to: "•••301", ward: 4 });
    await w.call("/people", { token: w.admin, body: { role: "ward_officer", name: "Ward 2", email: "w2@sms.example", password: "long-password-1", wards: [2] } });
    await w.call("/people", { token: w.admin, body: { role: "partner_coordinator", name: "Partner", email: "p@sms.example", password: "long-password-1", org: "Red Cross" } });
    const ward2 = (await w.call("/auth/login", { body: { email: "w2@sms.example", password: "long-password-1" } })).json.token;
    const partner = (await w.call("/auth/login", { body: { email: "p@sms.example", password: "long-password-1" } })).json.token;
    expect((await w.call("/sms", { token: ward2 })).json.messages).toHaveLength(0);
    expect((await w.call("/sms", { token: partner })).status).toBe(403);
  });
});

describe("ward messages", () => {
  let w: Awaited<ReturnType<typeof world>>;
  const provider = recorder(false);
  const text = "Distribution moved to the school, 2 pm today.";
  beforeAll(async () => {
    w = await world(provider);
    const a = token("fam-a"), b = token("fam-b"), c = token("fam-c", 4, "paper"), d = token("fam-d", 2), gone = token("fam-e");
    await w.call("/sync", { token: w.admin, body: { cursor: 0, events: [
      family("fam-a", "9000000401"), family("fam-b", "9000000402"), family("fam-c", null), family("fam-d", "9000000403", 2), family("fam-e", "9000000404"),
      a.event, b.event, c.event, d.event, gone.event,
      ev("token.redeemed", 4, { code: gone.code, familyId: "fam-e" }),
    ] } });
    provider.sent.length = 0;
  });

  it("go to every family in the ward still waiting on an SMS token, and no one else", async () => {
    const r = await w.call("/sms/broadcast", { token: w.admin, body: { ward: 4, text } });
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ queued: 2, paper: 1 });
    expect(provider.sent.map((m) => m.to).sort()).toEqual(["9000000401", "9000000402"]);
    expect(provider.sent.every((m) => m.text === text)).toBe(true);
    const rows = await w.db.query<{ kind: string; to_masked: string; sent_by: string; status: string }>("select kind, to_masked, sent_by, status from sms_messages where kind = 'broadcast'");
    expect(rows).toHaveLength(2);
    expect(rows.every((x) => x.status === "sent" && x.to_masked.startsWith("•••") && x.sent_by)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain("9000000401");
  });

  it("refuse an empty or too long message, a ward with nobody waiting, and another ward's officer", async () => {
    expect((await w.call("/sms/broadcast", { token: w.admin, body: { ward: 4, text: "hi" } })).status).toBe(400);
    expect((await w.call("/sms/broadcast", { token: w.admin, body: { ward: 4, text: "क".repeat(135) } })).status).toBe(400);
    expect((await w.call("/sms/broadcast", { token: w.admin, body: { ward: 9, text } })).status).toBe(400);
    expect((await w.call("/sms/broadcast", { token: w.admin, body: { ward: 1, text } })).status).toBe(409);
    await w.call("/people", { token: w.admin, body: { role: "ward_officer", name: "Ward 2", email: "bc2@sms.example", password: "long-password-1", wards: [2] } });
    const ward2 = (await w.call("/auth/login", { body: { email: "bc2@sms.example", password: "long-password-1" } })).json.token;
    expect((await w.call("/sms/broadcast", { token: ward2, body: { ward: 4, text } })).status).toBe(403);
    const own = await w.call("/sms/broadcast", { token: ward2, body: { ward: 2, text } });
    expect(own.json).toMatchObject({ queued: 1, paper: 0 });
  });

  it("refuse volunteers and partners", async () => {
    const vol = await w.call("/people", { token: w.admin, body: { role: "volunteer", name: "Vol", wards: [4] } });
    const phone = (await w.call("/enrol", { body: { code: vol.json.enrolmentCode } })).json.token;
    await w.call("/people", { token: w.admin, body: { role: "partner_coordinator", name: "Partner", email: "bcp@sms.example", password: "long-password-1", org: "Red Cross" } });
    const partner = (await w.call("/auth/login", { body: { email: "bcp@sms.example", password: "long-password-1" } })).json.token;
    expect(phone).toBeTruthy();
    expect((await w.call("/sms/broadcast", { token: phone, body: { ward: 4, text } })).status).toBe(403);
    expect((await w.call("/sms/broadcast", { token: partner, body: { ward: 4, text } })).status).toBe(403);
  });

  it("stop after a few ward messages an hour, so a slip of the hand cannot run up costs", async () => {
    // Refused messages do not count towards the limit.
    for (let i = 0; i < 8; i++) expect((await w.call("/sms/broadcast", { token: w.admin, body: { ward: 4, text: "x" } })).status).toBe(400);
    let last = 0;
    for (let i = 0; i < 6; i++) last = (await w.call("/sms/broadcast", { token: w.admin, body: { ward: 4, text } })).status;
    expect(last).toBe(429);
  });
});

describe("a real provider", () => {
  it("never sends to the fictional 900 numbers, and retries a failed message", async () => {
    const failing = recorder(true, true);
    const w = await world(failing);
    const fictional = token("fam-f");
    await w.call("/sync", { token: w.admin, body: { cursor: 0, events: [family("fam-f", "90000 00302"), fictional.event] } });
    expect(failing.sent).toHaveLength(0);
    let log = (await w.call("/sms", { token: w.admin })).json.messages;
    expect(log[0]).toMatchObject({ status: "blocked", error: "not a real mobile number" });

    // A real-format number, used only inside this test: the recorder fails it.
    const real = token("fam-r");
    await w.call("/sync", { token: w.admin, body: { cursor: 0, events: [family("fam-r", "+977 980-0000001"), real.event] } });
    expect(failing.sent.map((s) => s.to)).toEqual(["9800000001"]);
    log = (await w.call("/sms", { token: w.admin })).json.messages;
    const failed = log.find((m: { code: string }) => m.code === real.code);
    expect(failed).toMatchObject({ status: "failed", error: "sparrow 1012: No Credits Available", attempts: 1 });
    expect((await w.call(`/sms/${failed.id}/retry`, { token: w.admin, method: "POST" })).status).toBe(200);
    expect(failing.sent).toHaveLength(2);
    // "Try as a family" is refused where real messages are sent.
    expect((await w.call("/sms/try", { token: w.admin, body: { from: "9000000000", text: "JK" } })).status).toBe(403);
  });

  it("talks to Sparrow with form fields, and reads its error codes", async () => {
    const calls: { url: string; body: string }[] = [];
    const ok = sparrow("tok", "Junkiri", (async (url: string, init: RequestInit) => {
      calls.push({ url, body: String(init.body) });
      return new Response(JSON.stringify({ count: 1, response_code: 200, response: "1 mesages has been queued for delivery" }), { status: 200 });
    }) as unknown as typeof fetch);
    expect((await ok.send("9800000001", "hello")).ok).toBe(true);
    expect(calls[0]!.url).toBe("https://api.sparrowsms.com/v2/sms/");
    expect(Object.fromEntries(new URLSearchParams(calls[0]!.body))).toEqual({ token: "tok", from: "Junkiri", to: "9800000001", text: "hello" });
    const denied = sparrow("bad", "Junkiri", (async () => new Response(JSON.stringify({ response_code: 1002, response: "Invalid Token" }), { status: 403 })) as unknown as typeof fetch);
    expect(await denied.send("9800000001", "hello")).toEqual({ ok: false, error: "sparrow 1002: Invalid Token" });
  });
});

describe("messages from families", () => {
  let w: Awaited<ReturnType<typeof world>>;
  let open = "", used = "";
  beforeAll(async () => {
    w = await world(recorder(false));
    const a = token("fam-a"), b = token("fam-b");
    await w.call("/sync", { token: w.admin, body: { cursor: 0, events: [family("fam-a", "90000 00303"), family("fam-b", "90000 00304"), a.event, b.event, ev("token.redeemed", 4, { code: b.code, familyId: "fam-b" })] } });
    open = a.code; used = b.code;
  });
  const inbound = (from: string, text: string, key = KEY) => w.call(`/sms/inbound/${w.palikaId}?key=${key}&from=${encodeURIComponent(from)}&text=${encodeURIComponent(text)}`);

  it("accept the palika's own key, which only its admin can make, and stop the old one", async () => {
    const first = await w.call("/sms/key", { token: w.admin, method: "POST" });
    expect(first.status).toBe(201);
    expect(first.json.path).toBe(`/api/sms/inbound/${w.palikaId}?key=${first.json.key}`);
    expect((await inbound("9000000406", `JK ${open}`, first.json.key)).status).toBe(200);
    const second = await w.call("/sms/key", { token: w.admin, method: "POST" });
    expect((await inbound("9000000406", `JK ${open}`, first.json.key)).status).toBe(403);
    expect((await inbound("9000000406", `JK ${open}`, second.json.key)).status).toBe(200);
    const [row] = await w.db.query<{ sms_key_hash: string }>("select sms_key_hash from palikas where id = $1", [w.palikaId]);
    expect(row!.sms_key_hash).not.toBe(second.json.key);
  });

  it("refuse a webhook call without the right key", async () => {
    expect((await inbound("9000000401", `JK ${open}`, "wrong")).status).toBe(403);
  });

  it("reply with the status of the token asked about, and nothing else", async () => {
    const r = await inbound("9000000401", `jk ${open.toLowerCase()}`);
    expect(r.status).toBe(200);
    expect(r.text).toContain(`Token ${open} is ready`);
    expect(r.text).not.toMatch(/Bishnu|Ghat|00303/);
    expect((await inbound("9000000401", `JK ${used}`)).text).toContain("already collected");
    expect((await inbound("9000000401", `JK ${generateToken(seededRandom(99))}`)).text).toContain("was not found");
    expect((await inbound("9000000401", "hello")).text).toContain("Send JK and your token code");
  });

  it("reply in Nepali when the family writes in Nepali", async () => {
    expect((await inbound("9000000402", `जेके ${open}`)).text).toContain("तयार छ");
  });

  it("turn JK MISSED into a report for the ward office, with the number to call back", async () => {
    const r = await inbound("9000000403", "JK MISSED 3 Sita Rana");
    expect(r.text).toContain("ward 3 office will check");
    const pull = await w.call("/sync", { token: w.admin, body: { cursor: 0, events: [] } });
    const report = pull.json.events.find((e: JunkiriEvent) => e.type === "missed.reported");
    expect(report.payload).toMatchObject({ ward: 3, head: "Sita Rana", phone: "9000000403" });
    expect(report.actor.userId).toBe("sms");
    expect((await inbound("9000000403", "JK MISSED 9 Sita")).text).toContain("wards 1 to 5");
    expect((await inbound("9000000403", "JK MISSED 3")).text).toContain("Example: JK MISSED 4 Ram Thapa");
  });

  it("never store what a family wrote, only what kind of message it was", async () => {
    const rows = await w.db.query<Record<string, unknown>>("select * from sms_messages where direction = 'in'");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((x) => x.body === "")).toBe(true);
    const all = JSON.stringify(await w.db.query("select * from sms_messages"));
    expect(all).not.toContain("Sita");
    expect(all).not.toContain("9000000403");
  });

  it("keep the public page free of anything personal from SMS: tokens, numbers, names", async () => {
    const pub = await w.call(`/public/palikas/${w.palikaId}`);
    expect(pub.status).toBe(200);
    for (const secret of [open, used, "Sita Rana", "9000000403", "90000 00303", "Ram Bahadur"]) expect(pub.text).not.toContain(secret);
    for (const v of Object.values(pub.json.totals.tokens) as (number | null)[]) expect(v === null || v === 0 || v >= SMALL_WARD_THRESHOLD).toBe(true);
    expect(pub.json.palika.smsNumber).toBeNull();
  });

  it("keep rate-limit keys hashed, so no number is stored there", async () => {
    const all = JSON.stringify(await w.db.query("select * from rate_limits"));
    expect(all).not.toContain("9000000401");
    expect(all).not.toContain(w.palikaId);
  });

  it("stop replying to a number that sends too many messages", async () => {
    let last = "";
    for (let i = 0; i < 12; i++) last = (await inbound("9000000499", "JK")).text;
    expect(last).toBe("");
  });

  it("refuse \"Try as a family\" on a real palika", async () => {
    expect((await w.call("/sms/try", { token: w.admin, body: { from: "9000000405", text: `JK ${open}` } })).status).toBe(403);
  });

  it("stop replying to a whole palika past its hourly cap, whatever the sender number", async () => {
    let last = "x";
    for (let i = 0; i < 310; i++) last = (await inbound(`90000${String(10000 + i)}`, "JK")).text;
    expect(last).toBe("");
  });
});

describe("demo palikas", () => {
  it("let staff try it as a family, and never use a real provider", async () => {
    const real = recorder(true);
    const db: Db = await pgliteDb();
    await migrate(db);
    await seedDemo(db, "demo-password-1");
    const app = createApp(db, { sms: { lang: "en", inboundKey: "k", number: "31000" }, smsProvider: real });
    const req = async (path: string, token: string | null, body?: unknown) => {
      const res = await app.request(`/api${path}`, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
      return (await res.json()) as any;
    };
    const token = (await req("/auth/login", null, { email: "admin@namuna-demo.example", password: "demo-password-1" })).token as string;
    const log = await req("/sms", token);
    expect(log.provider).toBe("simulator");
    const pull = await req("/sync", token, { cursor: 0, events: [] });
    const open = pull.events.find((e: JunkiriEvent) => e.type === "token.issued" && !pull.events.some((r: JunkiriEvent) => r.type === "token.redeemed" && (r.payload as { code: string }).code === (e.payload as { code: string }).code));
    const r = await req("/sms/try", token, { from: "9000000405", text: `JK ${open.payload.code}` });
    expect(r.reply).toContain(open.payload.code);
    expect(real.sent).toHaveLength(0);
    // Real messages never reach a demo palika: no webhook, even with the server key, and no key of its own.
    const hook = await app.request(`/api/sms/inbound/namuna-demo?key=k&from=9800000001&text=JK`);
    expect(hook.status).toBe(404);
    const key = await app.request("/api/sms/key", { method: "POST", headers: { authorization: `Bearer ${token}` } });
    expect(key.status).toBe(403);
    // Its public page never shows an SMS number, even with a real provider on.
    expect((await req("/public/palikas/namuna-demo", null)).palika.smsNumber).toBeNull();
  });
});

describe("the public SMS number", () => {
  it("shows only for a real palika with real SMS on", async () => {
    const w = await world(recorder(true), "Number Test Palika");
    const app2 = createApp(w.db, { sms: { number: "31000" }, smsProvider: recorder(true) });
    const res = await app2.request(`/api/public/palikas/${w.palikaId}`);
    expect(((await res.json()) as any).palika.smsNumber).toBe("31000");
    const off = createApp(w.db, { sms: { number: "31000" }, smsProvider: recorder(false) });
    expect(((await (await off.request(`/api/public/palikas/${w.palikaId}`)).json()) as any).palika.smsNumber).toBeNull();
  });
});

describe("demo reset", () => {
  it("ends other demo staff sessions, keeps the admin's, and never touches a real palika", async () => {
    const w = await world(recorder(false), "Untouched Palika");
    const realEvents = (await w.db.query<{ n: number }>("select count(*)::int as n from events where palika_id = $1", [w.palikaId]))[0]!.n;
    await seedDemo(w.db, "demo-password-1");
    const app = createApp(w.db, {});
    const login = async (email: string) => ((await (await app.request("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "demo-password-1" }) })).json()) as any).token as string;
    const admin = await login("admin@namuna-demo.example"), kamala = await login("kamala@namuna-demo.example");
    const r = await app.request("/api/demo/reset", { method: "POST", headers: { authorization: `Bearer ${admin}` } });
    expect(r.status).toBe(200);
    expect((await app.request("/api/me", { headers: { authorization: `Bearer ${admin}` } })).status).toBe(200);
    expect((await app.request("/api/me", { headers: { authorization: `Bearer ${kamala}` } })).status).toBe(401);
    expect((await w.db.query<{ n: number }>("select count(*)::int as n from events where palika_id = $1", [w.palikaId]))[0]!.n).toBe(realEvents);
    // A real palika's admin can't reset anything.
    expect((await app.request("/api/demo/reset", { method: "POST", headers: { authorization: `Bearer ${w.admin}` } })).status).toBe(403);
  });
});
