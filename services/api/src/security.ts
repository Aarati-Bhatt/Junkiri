import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { TOKEN_ALPHABET } from "@junkiri/core";
import type { Queryable } from "./db";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 32);
  return `scrypt:${salt.toString("base64url")}:${hash.toString("base64url")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const [kind, salt, hash] = (stored ?? "").split(":");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const actual = await scrypt(password, Buffer.from(salt, "base64url"), expected.length);
  return timingSafeEqual(actual, expected);
}

export const newToken = () => randomBytes(32).toString("base64url");
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(sha256(a));
  const y = Buffer.from(sha256(b));
  return timingSafeEqual(x, y);
}

// Enrolment codes: 8 characters from the token alphabet (no 0 O 1 I L), shown as ABCD-EFGH.
export function newEnrolmentCode(): string {
  const bytes = randomBytes(8);
  const raw = [...bytes].map((b) => TOKEN_ALPHABET[b % TOKEN_ALPHABET.length]).join("");
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}
export const normaliseCode = (code: string) => code.toUpperCase().replace(/[^0-9A-Z]/g, "");

export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(9).toString("base64url")}`;
}

export function slug(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "palika";
}

// Fixed-window limiter kept in Postgres, so every server instance (and every
// cold start on Vercel) shares the same counts. Keys are hashed before storage:
// they hold IP addresses and phone numbers.
// The HMAC secret: RATE_LIMIT_SECRET when set, else one random secret made once
// and kept in the database. The database secret still stops guessing from a hash
// alone, but not from a full copy of the database: set the variable in production.
const secrets = new WeakMap<Queryable, Promise<string>>();
function limitSecret(db: Queryable, configured?: string): Promise<string> {
  if (configured) return Promise.resolve(configured);
  let p = secrets.get(db);
  if (!p) {
    p = (async () => {
      await db.query("insert into app_secrets (name, value) values ('rate_limit', $1) on conflict (name) do nothing", [randomBytes(32).toString("base64url")]);
      const [row] = await db.query<{ value: string }>("select value from app_secrets where name = 'rate_limit'");
      return row!.value;
    })();
    secrets.set(db, p);
  }
  return p;
}

export function dbRateLimiter(db: Queryable, limit: number, windowMs: number, secret?: string) {
  return async (key: string): Promise<boolean> => {
    const keyHash = createHmac("sha256", await limitSecret(db, secret)).update(key).digest("base64url");
    const [row] = await db.query<{ n: number }>(
      `insert into rate_limits (key_hash, window_start, n) values ($1, now(), 1)
       on conflict (key_hash) do update set
         n = case when rate_limits.window_start < now() - ($2 || ' milliseconds')::interval then 1 else rate_limits.n + 1 end,
         window_start = case when rate_limits.window_start < now() - ($2 || ' milliseconds')::interval then now() else rate_limits.window_start end
       returning n`, [keyHash, String(windowMs)]);
    // Now and then, drop windows long over, so the table stays small.
    if (Math.random() < 0.01) await db.query("delete from rate_limits where window_start < now() - interval '1 day'");
    return (row?.n ?? 1) <= limit;
  };
}

// In-memory version, for code without a database. Per process only.
export function rateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (key: string): boolean => {
    const now = Date.now();
    const h = hits.get(key);
    if (!h || h.reset < now) {
      hits.set(key, { n: 1, reset: now + windowMs });
      return true;
    }
    h.n += 1;
    return h.n <= limit;
  };
}
