import { Hono, type Context } from "hono";
import {
  authorize, can, forVolunteer, HAZARDS, project, publicTotals, parseIncoming, ulid,
  type Actor, type EventType, type Hazard, type Incoming, type JunkiriEvent, type Role,
} from "@junkiri/core";
import { bipadDistrictId, bipadIncident, bipadIncidents, BipadUnavailable } from "./bipad";
import type { Db, Queryable } from "./db";
import { deliver, deliverAll, enqueueTokens, queueBroadcast, receive, smsLang, smsProvider, type SmsConfig, type SmsDeps, type SmsProvider } from "./sms";
import { hashPassword, newEnrolmentCode, newId, newToken, normaliseCode, dbRateLimiter, sameSecret, sha256, slug, verifyPassword } from "./security";

export interface Config {
  // Required to create a palika. Without it, setup is closed.
  setupCode?: string;
  // SMS_PROVIDER and friends. Without them, the simulator: nothing leaves Junkiri.
  sms?: SmsConfig;
  // Tests pass their own provider.
  smsProvider?: SmsProvider;
  // Keys the rate-limit hashes (RATE_LIMIT_SECRET).
  rateLimitSecret?: string;
  // Tests pass their own, so they never reach the real BIPAD Portal.
  bipadFetch?: typeof fetch;
}

interface Session {
  userId: string;
  palikaId: string;
  role: Exclude<Role, "system" | "authority_viewer">;
  displayName: string;
  orgName: string;
  wards: number[] | null; // null = every ward
  deviceId: string | null;
  kind: "web" | "device";
  tokenHash: string;
}

type Env = { Variables: { session: Session } };

const STAFF_ROLES = ["palika_admin", "palika_officer", "ward_officer", "partner_coordinator"] as const;
const WEB_SESSION_HOURS = 12;
const ENROLMENT_HOURS = 72;
const PULL_LIMIT = 500;
// Reserved for the demo seed (seed-demo.ts), which resets this palika.
export const DEMO_PALIKA_ID = "namuna-demo";
// Events that may have no ward: stock, duplicate decisions across two wards,
// and the palika-wide response record.
const WARDLESS = new Set<EventType>(["stock.received", "duplicate.resolved", "duplicate.reopened", "response.opened", "response.updated", "response.closed", "response.reopened"]);
const PUSH_LIMIT = 200;
const isDemoPalika = (id: string) => id === DEMO_PALIKA_ID || id.endsWith("-demo");

const ip = (c: Context) => c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
const bad = (c: Context, status: 400 | 401 | 403 | 404 | 409 | 429 | 502, error: string) => c.json({ error }, status);

async function body<T>(c: Context): Promise<T | null> {
  try {
    return (await c.req.json()) as T;
  } catch {
    return null;
  }
}

interface EventRow {
  seq: number;
  id: string;
  palika_id: string;
  type: string;
  ward_id: number | null;
  actor: Actor;
  occurred_at: Date | string;
  received_at: Date | string;
  payload: unknown;
}

const iso = (d: Date | string) => (d instanceof Date ? d.toISOString() : new Date(d).toISOString());
const toEvent = (r: EventRow): JunkiriEvent =>
  ({ id: r.id, type: r.type, palikaId: r.palika_id, wardId: r.ward_id, actor: r.actor, occurredAt: iso(r.occurred_at), seq: Number(r.seq), receivedAt: iso(r.received_at), payload: r.payload }) as JunkiriEvent;

const EVENT_COLUMNS = "seq::int as seq, id, palika_id, type, ward_id, actor, occurred_at, received_at, payload";

export function createApp(db: Db, config: Config = {}) {
  const app = new Hono<Env>().basePath("/api");
  // Limit keys are HMAC'd with a secret, so a stored hash can't be guessed back
  // to a phone number or an IP. RATE_LIMIT_SECRET in production; otherwise one
  // random secret kept in the database (see services/api/README.md).
  const limitSecret = config.rateLimitSecret;
  const limitLogin = dbRateLimiter(db, 10, 10 * 60_000, limitSecret);
  const limitEnrol = dbRateLimiter(db, 10, 10 * 60_000, limitSecret);
  const limitMissed = dbRateLimiter(db, 5, 60 * 60_000, limitSecret);
  const publicCache = new Map<string, { at: number; body: unknown }>();
  // Per number, and per palika so a changing sender number can't get round it.
  // Kept in Postgres, shared by every server instance.
  const limitSms = dbRateLimiter(db, 10, 60 * 60_000, limitSecret);
  const limitSmsPalika = dbRateLimiter(db, 300, 60 * 60_000, limitSecret);
  // Ward messages cost money per family: a few an hour per palika is plenty.
  const limitBroadcast = dbRateLimiter(db, 6, 60 * 60_000, limitSecret);
  const sms: SmsDeps = {
    db, provider: config.smsProvider ?? smsProvider(config.sms ?? {}), lang: smsLang(config.sms ?? {}),
    toEvent: toEvent as (r: never) => JunkiriEvent, columns: EVENT_COLUMNS,
  };

  app.onError((err, c) => {
    console.error(JSON.stringify({ level: "error", route: c.req.path, message: err.message }));
    return c.json({ error: "Something went wrong" }, 500);
  });

  app.get("/health", (c) => c.json({ ok: true }));

  // ---------- Sessions ----------

  async function createSession(q: Queryable, userId: string, kind: "web" | "device", deviceId: string | null): Promise<string> {
    const token = newToken();
    const expires = kind === "web" ? new Date(Date.now() + WEB_SESSION_HOURS * 3_600_000) : null;
    await q.query("insert into sessions (token_hash, user_id, device_id, kind, expires_at) values ($1, $2, $3, $4, $5)", [sha256(token), userId, deviceId, kind, expires]);
    return token;
  }

  // A minute early, so the browser ends the session before the server refuses it.
  const webExpiry = () => new Date(Date.now() + WEB_SESSION_HOURS * 3_600_000 - 60_000).toISOString();

  async function me(palikaId: string, userId: string) {
    const [u] = await db.query<{ id: string; role: string; display_name: string; org_name: string; wards: number[]; email: string | null }>(
      "select id, role, display_name, org_name, wards, email from users where id = $1", [userId]);
    const [p] = await db.query<{ id: string; name_en: string; name_ne: string; district: string; wards: number; contact: string }>(
      "select id, name_en, name_ne, district, wards, contact from palikas where id = $1", [palikaId]);
    return {
      user: { id: u!.id, role: u!.role, name: u!.display_name, org: u!.org_name, wards: u!.wards, email: u!.email },
      palika: { id: p!.id, nameEn: p!.name_en, nameNe: p!.name_ne, district: p!.district, wards: p!.wards, contact: p!.contact },
    };
  }

  const auth = async (c: Context<Env>, next: () => Promise<void>) => {
    const token = c.req.header("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return bad(c, 401, "Sign in first");
    const tokenHash = sha256(token);
    const [row] = await db.query<{ user_id: string; palika_id: string; role: Session["role"]; display_name: string; org_name: string; wards: number[]; device_id: string | null; kind: Session["kind"] }>(
      `select s.user_id, u.palika_id, u.role, u.display_name, u.org_name, u.wards, s.device_id, s.kind
         from sessions s join users u on u.id = s.user_id
         left join devices d on d.id = s.device_id
        where s.token_hash = $1 and s.revoked_at is null and (s.expires_at is null or s.expires_at > now())
          and u.active and (s.device_id is null or d.revoked_at is null)`, [tokenHash]);
    if (!row) return bad(c, 401, "Session ended. Sign in again");
    const wardScoped = row.role === "volunteer" || row.role === "ward_officer";
    c.set("session", { userId: row.user_id, palikaId: row.palika_id, role: row.role, displayName: row.display_name, orgName: row.org_name, wards: wardScoped ? row.wards : null, deviceId: row.device_id, kind: row.kind, tokenHash });
    await next();
  };

  // ---------- Setup and sign-in ----------

  app.post("/setup", async (c) => {
    if (!await limitLogin(`setup:${ip(c)}`)) return bad(c, 429, "Too many attempts. Wait a few minutes");
    const b = await body<{ setupCode?: string; palika?: { nameEn?: string; nameNe?: string; district?: string; wards?: number; contact?: string }; admin?: { name?: string; email?: string; password?: string } }>(c);
    if (!config.setupCode) return bad(c, 403, "Setup is closed on this server");
    if (!b?.setupCode || !sameSecret(b.setupCode, config.setupCode)) return bad(c, 403, "Wrong setup code");
    const p = b.palika ?? {};
    const a = b.admin ?? {};
    const wards = Number(p.wards);
    if (!p.nameEn?.trim() || !p.nameNe?.trim() || !Number.isInteger(wards) || wards < 1 || wards > 40) return bad(c, 400, "Palika name (English and Nepali) and 1–40 wards are needed");
    if (!a.name?.trim() || !a.email?.includes("@") || (a.password?.length ?? 0) < 8) return bad(c, 400, "Admin name, email and a password of 8+ characters are needed");
    const email = a.email.trim().toLowerCase();
    if ((await db.query("select 1 from users where email = $1", [email])).length) return bad(c, 409, "That email is already used");
    let palikaId = DEMO_PALIKA_ID;
    // The demo seed owns and resets "namuna-demo", and "-demo" palikas never send
    // real SMS, so setup must never produce either.
    while (palikaId === DEMO_PALIKA_ID || palikaId.endsWith("-demo")) palikaId = `${slug(p.nameEn)}-${newId("x").slice(2, 6).toLowerCase()}`;
    const userId = newId("usr");
    const hash = await hashPassword(a.password!);
    const token = await db.tx(async (q) => {
      await q.query("insert into palikas (id, name_en, name_ne, district, wards, contact) values ($1, $2, $3, $4, $5, $6)", [palikaId, p.nameEn!.trim(), p.nameNe!.trim(), p.district?.trim() ?? "", wards, p.contact?.trim() ?? ""]);
      await q.query("insert into users (id, palika_id, role, display_name, email, password_hash) values ($1, $2, 'palika_admin', $3, $4, $5)", [userId, palikaId, a.name!.trim(), email, hash]);
      return createSession(q, userId, "web", null);
    });
    return c.json({ token, expiresAt: webExpiry(), ...(await me(palikaId, userId)) }, 201);
  });

  app.post("/auth/login", async (c) => {
    if (!await limitLogin(`login:${ip(c)}`)) return bad(c, 429, "Too many attempts. Wait a few minutes");
    const b = await body<{ email?: string; password?: string }>(c);
    const email = b?.email?.trim().toLowerCase() ?? "";
    const [u] = await db.query<{ id: string; palika_id: string; password_hash: string | null; role: string; active: boolean }>(
      "select id, palika_id, password_hash, role, active from users where email = $1", [email]);
    const ok = u && u.active && u.role !== "volunteer" && (await verifyPassword(b?.password ?? "", u.password_hash));
    if (!ok) return bad(c, 401, "Email or password is wrong");
    const token = await createSession(db, u.id, "web", null);
    return c.json({ token, expiresAt: webExpiry(), ...(await me(u.palika_id, u.id)) });
  });

  app.post("/enrol", async (c) => {
    if (!await limitEnrol(`enrol:${ip(c)}`)) return bad(c, 429, "Too many attempts. Wait a few minutes");
    const b = await body<{ code?: string; label?: string }>(c);
    const codeHash = sha256(normaliseCode(b?.code ?? ""));
    const result = await db.tx(async (q) => {
      const [row] = await q.query<{ user_id: string; palika_id: string }>(
        `update enrolment_codes e set used_at = now() from users u
          where e.code_hash = $1 and e.used_at is null and e.expires_at > now() and u.id = e.user_id and u.active and u.role = 'volunteer'
          returning e.user_id, u.palika_id`, [codeHash]);
      if (!row) return null;
      const deviceId = newId("dev");
      await q.query("insert into devices (id, user_id, label) values ($1, $2, $3)", [deviceId, row.user_id, (b?.label ?? "").slice(0, 60)]);
      const token = await createSession(q, row.user_id, "device", deviceId);
      return { token, deviceId, ...row };
    });
    if (!result) return bad(c, 401, "This code is wrong, used or expired. Ask the palika for a new one");
    return c.json({ token: result.token, deviceId: result.deviceId, ...(await me(result.palika_id, result.user_id)) }, 201);
  });

  app.post("/auth/logout", auth, async (c) => {
    await db.query("update sessions set revoked_at = now() where token_hash = $1", [c.get("session").tokenHash]);
    return c.json({ ok: true });
  });

  app.get("/me", auth, async (c) => {
    const s = c.get("session");
    return c.json({ ...(await me(s.palikaId, s.userId)), deviceId: s.deviceId });
  });

  // ---------- People and devices (palika admin) ----------

  const adminOnly = async (c: Context<Env>, next: () => Promise<void>) => {
    if (c.get("session").role !== "palika_admin") return bad(c, 403, "Only the palika admin can do this");
    await next();
  };

  app.get("/people", auth, adminOnly, async (c) => {
    const s = c.get("session");
    const people = await db.query("select id, role, display_name as name, email, org_name as org, wards, active, created_at as \"createdAt\" from users where palika_id = $1 order by created_at", [s.palikaId]);
    const devices = await db.query(
      "select d.id, d.user_id as \"userId\", d.label, d.enrolled_at as \"enrolledAt\", d.last_seen_at as \"lastSeenAt\", d.revoked_at as \"revokedAt\" from devices d join users u on u.id = d.user_id where u.palika_id = $1 order by d.enrolled_at", [s.palikaId]);
    return c.json({ people, devices });
  });

  async function enrolmentCode(q: Queryable, userId: string): Promise<string> {
    const code = newEnrolmentCode();
    await q.query("insert into enrolment_codes (code_hash, user_id, expires_at) values ($1, $2, $3)", [sha256(normaliseCode(code)), userId, new Date(Date.now() + ENROLMENT_HOURS * 3_600_000)]);
    return code;
  }

  app.post("/people", auth, adminOnly, async (c) => {
    const s = c.get("session");
    const b = await body<{ role?: string; name?: string; email?: string; password?: string; wards?: number[]; org?: string }>(c);
    const role = b?.role;
    const name = b?.name?.trim();
    const [palika] = await db.query<{ wards: number }>("select wards from palikas where id = $1", [s.palikaId]);
    const wards = [...new Set((b?.wards ?? []).map(Number))].filter((w) => Number.isInteger(w) && w >= 1 && w <= palika!.wards).sort((x, y) => x - y);
    if (!name) return bad(c, 400, "A name is needed");
    if (role === "volunteer") {
      if (!wards.length) return bad(c, 400, "Choose at least one ward");
      const id = newId("usr");
      const code = await db.tx(async (q) => {
        await q.query("insert into users (id, palika_id, role, display_name, org_name, wards) values ($1, $2, 'volunteer', $3, $4, $5)", [id, s.palikaId, name, b?.org?.trim() ?? "", wards]);
        return enrolmentCode(q, id);
      });
      return c.json({ id, enrolmentCode: code, expiresInHours: ENROLMENT_HOURS }, 201);
    }
    if (!STAFF_ROLES.includes(role as (typeof STAFF_ROLES)[number])) return bad(c, 400, "Unknown role");
    const email = b?.email?.trim().toLowerCase() ?? "";
    if (!email.includes("@") || (b?.password?.length ?? 0) < 8) return bad(c, 400, "Email and a password of 8+ characters are needed");
    if (role === "ward_officer" && wards.length !== 1) return bad(c, 400, "A ward officer has exactly one ward");
    if ((await db.query("select 1 from users where email = $1", [email])).length) return bad(c, 409, "That email is already used");
    const id = newId("usr");
    await db.query("insert into users (id, palika_id, role, display_name, email, password_hash, org_name, wards) values ($1, $2, $3, $4, $5, $6, $7, $8)",
      [id, s.palikaId, role, name, email, await hashPassword(b!.password!), b?.org?.trim() ?? "", role === "ward_officer" ? wards : []]);
    return c.json({ id }, 201);
  });

  app.post("/people/:id/enrolment", auth, adminOnly, async (c) => {
    const s = c.get("session");
    const [u] = await db.query("select 1 from users where id = $1 and palika_id = $2 and role = 'volunteer' and active", [(c.req.param("id") ?? ""), s.palikaId]);
    if (!u) return bad(c, 404, "No such volunteer");
    return c.json({ enrolmentCode: await enrolmentCode(db, (c.req.param("id") ?? "")), expiresInHours: ENROLMENT_HOURS }, 201);
  });

  app.post("/people/:id/deactivate", auth, adminOnly, async (c) => {
    const s = c.get("session");
    const id = (c.req.param("id") ?? "");
    if (id === s.userId) return bad(c, 400, "You cannot deactivate yourself");
    const rows = await db.query("update users set active = false where id = $1 and palika_id = $2 returning id", [id, s.palikaId]);
    if (!rows.length) return bad(c, 404, "No such person");
    await db.query("update sessions set revoked_at = now() where user_id = $1 and revoked_at is null", [id]);
    return c.json({ ok: true });
  });

  app.post("/devices/:id/revoke", auth, adminOnly, async (c) => {
    const s = c.get("session");
    const rows = await db.query("update devices d set revoked_at = now() from users u where d.id = $1 and u.id = d.user_id and u.palika_id = $2 returning d.id", [(c.req.param("id") ?? ""), s.palikaId]);
    if (!rows.length) return bad(c, 404, "No such phone");
    await db.query("update sessions set revoked_at = now() where device_id = $1", [(c.req.param("id") ?? "")]);
    return c.json({ ok: true });
  });

  // ---------- Sync ----------

  async function wardFor(q: Queryable, palikaId: string, e: Incoming, batch: Map<string, number>): Promise<number | null> {
    const p = e.payload as Record<string, unknown>;
    const familyWard = async (familyId: string) => {
      if (batch.has(familyId)) return batch.get(familyId)!;
      const [r] = await q.query<{ ward: number }>("select (payload->'details'->>'ward')::int as ward from events where palika_id = $1 and type = 'family.registered' and payload->>'familyId' = $2 order by seq limit 1", [palikaId, familyId]);
      return r?.ward ?? null;
    };
    switch (e.type) {
      case "family.registered": return (p.details as { ward: number }).ward;
      case "stock.received": return null;
      case "duplicate.resolved":
      case "duplicate.reopened": {
        const a = await familyWard(String(p.a));
        const b = await familyWard(String(p.b));
        return a !== null && a === b ? a : null;
      }
      case "token.followed_up":
      case "token.printed": {
        const [r] = await q.query<{ family: string }>("select payload->>'familyId' as family from events where palika_id = $1 and type = 'token.issued' and payload->>'code' = $2", [palikaId, String(p.code)]);
        return r ? familyWard(r.family) : null;
      }
      case "missed.resolved": {
        const [r] = await q.query<{ ward: number }>("select (payload->>'ward')::int as ward from events where palika_id = $1 and type = 'missed.reported' and payload->>'reportId' = $2", [palikaId, String(p.reportId)]);
        return r?.ward ?? null;
      }
      default: return typeof p.familyId === "string" ? familyWard(p.familyId) : null;
    }
  }

  app.post("/sync", auth, async (c) => {
    const s = c.get("session");
    const b = await body<{ cursor?: number; events?: unknown[] }>(c);
    const incoming = Array.isArray(b?.events) ? b!.events.slice(0, PUSH_LIMIT) : [];
    const cursor = Math.max(0, Number(b?.cursor) || 0);
    const actor: Actor = { userId: s.userId, displayName: s.displayName, role: s.role, orgId: s.orgName || null, deviceId: s.deviceId ?? `web:${s.userId}` };
    const accepted: { id: string; seq: number }[] = [];
    const rejected: { id: string; reason: string }[] = [];
    const tokens: JunkiriEvent[] = [];

    if (incoming.length) {
      await db.tx(async (q) => {
        // One writer per palika at a time, so seq order equals commit order and
        // a pulling client never skips an event.
        await q.query("select pg_advisory_xact_lock(hashtext($1))", [s.palikaId]);
        const batchWards = new Map<string, number>();
        let wardCount: number | null = null;
        for (const raw of incoming) {
          const rawId = typeof (raw as { id?: unknown })?.id === "string" ? (raw as { id: string }).id : "?";
          const [existing] = await q.query<{ seq: number }>("select seq::int as seq from events where id = $1 and palika_id = $2", [rawId, s.palikaId]);
          if (existing) {
            accepted.push({ id: rawId, seq: existing.seq });
            continue;
          }
          const parsed = parseIncoming(raw);
          if (!parsed.ok) {
            rejected.push({ id: rawId, reason: parsed.reason });
            continue;
          }
          const e = parsed.event;
          const p = e.payload as { familyId?: unknown };
          if (e.type === "family.registered") {
            const familyId = String(p.familyId);
            const [taken] = batchWards.has(familyId) ? [true] : await q.query("select 1 from events where palika_id = $1 and type = 'family.registered' and payload->>'familyId' = $2", [s.palikaId, familyId]);
            if (taken) {
              rejected.push({ id: e.id, reason: "family id already registered" });
              continue;
            }
          }
          const ward = await wardFor(q, s.palikaId, e, batchWards);
          // Every family and token event must belong to a known family's ward, or it
          // could reach the wrong ward's phones and officers.
          if (ward === null && !WARDLESS.has(e.type)) {
            rejected.push({ id: e.id, reason: "unknown family" });
            continue;
          }
          const denied = authorize(e, { role: s.role, wards: s.wards }, can, ward);
          if (denied) {
            rejected.push({ id: e.id, reason: denied });
            continue;
          }
          if ((e.type === "response.opened" || e.type === "response.updated") && isDemoPalika(s.palikaId) && (e.payload as { details: { source: { kind: string } } }).details.source.kind === "bipad") {
            // Real BIPAD incidents name real places; the demo palikas stay fictional.
            rejected.push({ id: e.id, reason: "demo palikas cannot link a real BIPAD incident" });
            continue;
          }
          if (e.type === "response.opened" || e.type === "response.updated") {
            wardCount ??= (await q.query<{ wards: number }>("select wards from palikas where id = $1", [s.palikaId]))[0]?.wards ?? 0;
            if ((e.payload as { details: { wards: number[] } }).details.wards.some((w) => w > wardCount!)) {
              rejected.push({ id: e.id, reason: "ward outside this palika" });
              continue;
            }
          }
          if (e.type === "family.registered") batchWards.set((e.payload as { familyId: string }).familyId, ward!);
          const [row] = await q.query<{ seq: number }>(
            "insert into events (id, palika_id, type, ward_id, actor, occurred_at, payload) values ($1, $2, $3, $4, $5::jsonb, $6, $7::jsonb) on conflict (id) do nothing returning seq::int as seq",
            [e.id, s.palikaId, e.type, ward, JSON.stringify(actor), e.occurredAt, JSON.stringify(e.payload)]);
          if (row) {
            accepted.push({ id: e.id, seq: row.seq });
            if (e.type === "token.issued") tokens.push({ ...e, wardId: ward } as JunkiriEvent);
          } else rejected.push({ id: e.id, reason: "id already used" });
        }
        // Queued with the tokens, in the same transaction: a token is never stored without its message.
        await enqueueTokens(q, s.palikaId, tokens);
      });
      publicCache.delete(s.palikaId);
      // Sent before replying, so a serverless instance doesn't freeze mid-send.
      if (tokens.length) await deliver(sms, s.palikaId);
    }

    // Down-sync, scoped by role. Partners never receive family events.
    const scope =
      s.role === "partner_coordinator" ? "and type = 'stock.received' and actor->>'orgId' = $4"
      : s.role === "volunteer" ? "and ward_id = any($4::int[]) and type not like 'missed.%'"
      : s.role === "ward_officer" ? "and (ward_id = any($4::int[]) or ward_id is null)"
      : "";
    // Read the high-water mark first and only pull up to it: an event committed
    // after this point gets a higher seq and arrives on the next pull.
    const [top] = await db.query<{ seq: number }>("select coalesce(max(seq), 0)::int as seq from events where palika_id = $1", [s.palikaId]);
    const params: unknown[] = [s.palikaId, cursor, top!.seq];
    if (scope.includes("$4")) params.push(s.role === "partner_coordinator" ? s.orgName : s.wards);
    const rows = await db.query<EventRow>(`select ${EVENT_COLUMNS} from events where palika_id = $1 and seq > $2 and seq <= $3 ${scope} order by seq limit ${PULL_LIMIT + 1}`, params);
    const more = rows.length > PULL_LIMIT;
    const events = rows.slice(0, PULL_LIMIT).map(toEvent).map((e) => (s.role === "volunteer" ? forVolunteer(e, s.userId) : e));
    // When nothing in scope is newer, jump to the high-water mark so the next pull starts there.
    const nextCursor = more ? events[events.length - 1]!.seq! : Math.max(cursor, top!.seq);
    if (s.deviceId) await db.query("update devices set last_seen_at = now() where id = $1", [s.deviceId]);
    return c.json({ accepted, rejected, events, cursor: nextCursor, more });
  });

  // ---------- BIPAD ----------

  // Look-ups for linking a response to its BIPAD incident. Only the roles that
  // record a response; nothing about families goes out.
  const bipadFetch = config.bipadFetch ?? fetch;
  const limitBipad = dbRateLimiter(db, 60, 10 * 60_000, limitSecret);
  const responseStaff = async (c: Context<Env>, next: () => Promise<void>) => {
    const s = c.get("session");
    if (!can(s.role, "manage_response")) return bad(c, 403, "Your role cannot record a response");
    if (!await limitBipad(`bipad:${s.palikaId}`)) return bad(c, 429, "Too many look-ups. Wait a few minutes");
    await next();
  };
  const bipadDown = (c: Context, e: unknown) => {
    if (e instanceof BipadUnavailable) return bad(c, 502, "The BIPAD Portal is not answering");
    throw e;
  };

  app.get("/bipad/incidents", auth, responseStaff, async (c) => {
    const hazard = c.req.query("hazard") ?? "flood";
    if (!HAZARDS.includes(hazard as Hazard)) return bad(c, 400, "Unknown hazard");
    const [p] = await db.query<{ district: string }>("select district from palikas where id = $1", [c.get("session").palikaId]);
    const district = p?.district ?? "";
    try {
      const id = await bipadDistrictId(bipadFetch, district);
      if (id === null) return c.json({ district, found: false, incidents: [] });
      return c.json({ district, found: true, incidents: await bipadIncidents(bipadFetch, id, hazard as Hazard, new Date()) });
    } catch (e) {
      return bipadDown(c, e);
    }
  });

  app.get("/bipad/incidents/:id", auth, responseStaff, async (c) => {
    const raw = c.req.param("id") ?? "";
    if (!/^\d{1,9}$/.test(raw)) return bad(c, 400, "An incident number is digits only");
    try {
      const incident = await bipadIncident(bipadFetch, Number(raw), new Date());
      return incident ? c.json(incident) : bad(c, 404, "BIPAD has no incident with that number");
    } catch (e) {
      return bipadDown(c, e);
    }
  });

  // ---------- Demo ----------

  // "Reset demo data": only the demo palika's own admin, only for the demo
  // palikas, whose data is all fictional. Accounts stay; families, tokens and
  // messages go back to the start.
  const limitReset = dbRateLimiter(db, 6, 10 * 60_000, limitSecret);
  app.post("/demo/reset", auth, async (c) => {
    const s = c.get("session");
    if (s.palikaId !== DEMO_PALIKA_ID || s.role !== "palika_admin") return bad(c, 403, "Only the demo palika's admin can reset it");
    if (!await limitReset(`reset:${s.userId}`)) return bad(c, 429, "Too many resets. Wait a few minutes");
    // Loaded here because seed-demo imports from this file.
    const { resetDemoData, DEMO_PALIKA_IDS } = await import("./seed-demo");
    await resetDemoData(db, s.userId);
    for (const id of DEMO_PALIKA_IDS) publicCache.delete(id);
    return c.json({ ok: true });
  });

  // ---------- SMS ----------

  const smsStaff = async (c: Context<Env>, next: () => Promise<void>) => {
    if (!["palika_admin", "palika_officer", "ward_officer"].includes(c.get("session").role)) return bad(c, 403, "Your role cannot see messages");
    await next();
  };

  // The message log, for office staff. A ward officer sees token messages for
  // their ward; family messages carry no ward, so only palika staff see those.
  app.get("/sms", auth, smsStaff, async (c) => {
    const s = c.get("session");
    const wardScope = s.wards ? "and ward_id = any($2::int[])" : "";
    const rows = await db.query(
      `select id, direction, kind, ward_id as ward, family_id as "familyId", token_code as code, to_masked as "to", body, status, error, attempts,
              created_at as "createdAt", sent_at as "sentAt"
         from sms_messages where palika_id = $1 ${wardScope} order by created_at desc limit 200`, s.wards ? [s.palikaId, s.wards] : [s.palikaId]);
    const demo = s.palikaId.endsWith("-demo");
    return c.json({ provider: demo ? "simulator" : sms.provider.name, messages: rows });
  });

  app.post("/sms/:id/retry", auth, smsStaff, async (c) => {
    const s = c.get("session");
    const wardScope = s.wards ? "and ward_id = any($3::int[])" : "";
    const rows = await db.query(`update sms_messages set status = 'queued', attempts = 0, error = '' where id = $1 and palika_id = $2 and kind in ('token', 'broadcast') and status in ('failed', 'blocked') ${wardScope} returning id`,
      s.wards ? [c.req.param("id"), s.palikaId, s.wards] : [c.req.param("id"), s.palikaId]);
    if (!rows.length) return bad(c, 404, "No such message to send again");
    await deliver(sms, s.palikaId);
    return c.json({ ok: true });
  });

  // A message to every family in one ward still waiting on an SMS token, such as
  // "distribution moved to the school". A ward officer may message only their wards.
  app.post("/sms/broadcast", auth, smsStaff, async (c) => {
    const s = c.get("session");
    const b = await body<{ ward?: unknown; text?: unknown }>(c);
    const ward = Number(b?.ward);
    if (s.wards && !s.wards.includes(ward)) return bad(c, 403, "Not your ward");
    const [p] = await db.query<{ wards: number }>("select wards from palikas where id = $1", [s.palikaId]);
    const r = await queueBroadcast(sms, s.palikaId, ward, p?.wards ?? 0, typeof b?.text === "string" ? b.text : "", s.userId, () => limitBroadcast(`broadcast:${s.palikaId}`));
    if (!r.ok && r.error === "limit") return bad(c, 429, "Too many ward messages this hour");
    if (!r.ok) return r.error === "nobody" ? bad(c, 409, "Nobody in this ward is waiting on an SMS token") : bad(c, 400, r.error === "ward" ? "No such ward" : "Message length");
    await deliverAll(sms, s.palikaId);
    return c.json(r, 201);
  });

  // A new webhook key for this palika, shown once. Making one stops the old one.
  app.post("/sms/key", auth, adminOnly, async (c) => {
    const s = c.get("session");
    if (s.palikaId.endsWith("-demo")) return bad(c, 403, "Demo palikas take no real messages");
    const key = newToken();
    await db.query("update palikas set sms_key_hash = $2 where id = $1", [s.palikaId, sha256(key)]);
    return c.json({ key, path: `/api/sms/inbound/${s.palikaId}?key=${key}` }, 201);
  });

  async function inbound(palikaId: string, from: string, text: string) {
    const [p] = await db.query<{ wards: number; contact: string }>("select wards, contact from palikas where id = $1", [palikaId]);
    if (!p) return undefined;
    // Per number: too many messages get no reply, so nobody can run up costs or guess codes.
    const allowed = (await limitSmsPalika(`sms:${palikaId}`)) && await limitSms(`sms:${palikaId}:${from.replace(/\D/g, "").slice(-10)}`);
    const reply = await receive(sms, palikaId, p.wards, /\d{6}/.test(p.contact.replace(/[^\d]/g, "")) ? p.contact : "", from, text, allowed);
    if (reply !== null) publicCache.delete(palikaId);
    return reply;
  }

  // The provider's webhook. Sparrow calls it with GET ?from=&text= and sends our
  // plain-text response back to the family as the reply (200, at most 160 characters).
  app.on(["GET", "POST"], "/sms/inbound/:palikaId", async (c) => {
    // Never into a demo palika: anything real sent there would be readable with
    // the shared demo sign-ins. "Try as a family" is the demo's only way in.
    if ((c.req.param("palikaId") ?? "").endsWith("-demo")) return bad(c, 404, "No such palika");
    // The palika's own key (made in the console), or the server-wide SMS_INBOUND_KEY.
    const key = c.req.query("key") ?? "";
    const [own] = await db.query<{ sms_key_hash: string | null }>("select sms_key_hash from palikas where id = $1", [c.req.param("palikaId") ?? ""]);
    const ok = (own?.sms_key_hash && key && sameSecret(sha256(key), own.sms_key_hash)) || (config.sms?.inboundKey && sameSecret(key, config.sms.inboundKey));
    if (!ok) return bad(c, 403, "Wrong key");
    const form = c.req.method === "POST" ? await c.req.parseBody().catch(() => ({} as Record<string, unknown>)) : {};
    const from = String(c.req.query("from") ?? form.from ?? "");
    const text = String(c.req.query("text") ?? form.text ?? "");
    const reply = await inbound(c.req.param("palikaId") ?? "", from, text);
    if (reply === undefined) return bad(c, 404, "No such palika");
    return c.text(reply ?? "", 200);
  });

  // "Try as a family" in the console. Demo palikas only: on a real palika it
  // would look up other wards' tokens and file reports without the officer as actor.
  app.post("/sms/try", auth, smsStaff, async (c) => {
    const s = c.get("session");
    if (!s.palikaId.endsWith("-demo")) return bad(c, 403, "Only in demo palikas");
    const b = await body<{ from?: string; text?: string }>(c);
    const text = String(b?.text ?? "").slice(0, 320);
    const reply = await inbound(s.palikaId, String(b?.from ?? "9000000000"), text);
    return c.json({ reply: reply ?? null });
  });

  // ---------- Public: aggregates only ----------

  app.get("/public/palikas", async (c) => {
    const rows = await db.query("select id, name_en as \"nameEn\", name_ne as \"nameNe\", district, wards from palikas order by created_at");
    return c.json({ palikas: rows });
  });

  app.get("/public/palikas/:id", async (c) => {
    const id = (c.req.param("id") ?? "");
    const cached = publicCache.get(id);
    if (cached && Date.now() - cached.at < 10_000) return c.json(cached.body);
    const [p] = await db.query<{ id: string; name_en: string; name_ne: string; district: string; wards: number; contact: string }>(
      "select id, name_en, name_ne, district, wards, contact from palikas where id = $1", [id]);
    if (!p) return bad(c, 404, "No such palika");
    const rows = await db.query<EventRow>(`select ${EVENT_COLUMNS} from events where palika_id = $1 order by seq`, [id]);
    const totals = publicTotals(project(rows.map(toEvent)), id, undefined, p.wards);
    // The SMS number only where real messages go out: never for a demo palika.
    const smsNumber = sms.provider.real && !id.endsWith("-demo") ? config.sms?.number || null : null;
    const out = { palika: { id: p.id, nameEn: p.name_en, nameNe: p.name_ne, district: p.district, wards: p.wards, contact: p.contact, smsNumber }, totals, updatedAt: new Date().toISOString() };
    publicCache.set(id, { at: Date.now(), body: out });
    return c.json(out);
  });

  app.post("/public/palikas/:id/missed", async (c) => {
    if (!await limitMissed(`missed:${ip(c)}`)) return bad(c, 429, "Too many reports from here. Please call the ward office");
    const id = (c.req.param("id") ?? "");
    const [p] = await db.query<{ wards: number }>("select wards from palikas where id = $1", [id]);
    if (!p) return bad(c, 404, "No such palika");
    const b = await body<{ ward?: number; head?: string; phone?: string; tole?: string; note?: string }>(c);
    const now = new Date();
    const candidate = {
      id: ulid(now.getTime(), Math.random), type: "missed.reported", wardId: Number(b?.ward), occurredAt: now.toISOString(),
      payload: { reportId: newId("mis"), ward: Number(b?.ward), head: b?.head ?? "", phone: b?.phone?.trim() || null, tole: b?.tole ?? "", note: b?.note ?? "" },
    };
    const parsed = parseIncoming(candidate);
    if (!parsed.ok || Number(b?.ward) > p.wards) return bad(c, 400, "Choose a ward and write the family head's name");
    const actor: Actor = { userId: "public", displayName: "Public form", role: "system", orgId: null, deviceId: "public" };
    // Same lock as /sync: every write to a palika's log takes it, so seq order
    // equals commit order and a pull never skips an event.
    await db.tx(async (q) => {
      await q.query("select pg_advisory_xact_lock(hashtext($1))", [id]);
      await q.query("insert into events (id, palika_id, type, ward_id, actor, occurred_at, payload) values ($1, $2, $3, $4, $5::jsonb, $6, $7::jsonb)",
        [candidate.id, id, candidate.type, candidate.wardId, JSON.stringify(actor), candidate.occurredAt, JSON.stringify(parsed.event.payload)]);
    });
    publicCache.delete(id);
    // No echo of what was sent.
    return c.json({ ok: true }, 201);
  });

  return app;
}
