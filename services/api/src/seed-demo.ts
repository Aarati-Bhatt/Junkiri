// Creates (or recreates) the separate demo palika "Namuna Palika (demo)" with
// FICTIONAL families, for judging and testing. It only ever touches the palika
// with id "namuna-demo": real palikas are never changed.
//
//   npm run seed:demo -w @junkiri/api              # local PGlite
//   DATABASE_URL=... npm run seed:demo -w @junkiri/api
//
// To take the demo away again: npm run demo:remove (see remove-demo.ts).
//
// Prints the demo sign-in details once. Set DEMO_PASSWORD to choose the
// password; otherwise a random one is generated.
import { randomBytes } from "node:crypto";
import type { Actor } from "@junkiri/core";
import * as namuna from "@junkiri/core/fixtures";
import { neonDb, pgliteDb, type Db, type Queryable } from "./db";
import { DEMO_PALIKA_ID } from "./app";
import { migrate } from "./migrations";
import { hashPassword, newEnrolmentCode, normaliseCode, sha256 } from "./security";

export const DEMO_PALIKA = DEMO_PALIKA_ID;

// Two more fictional demo palikas, so the public page has more than one to show.
// No staff or phones: counts only, built from the Namuna events with some wards
// and hand-overs left out so each palika's numbers differ.
// "Udaharan" means example and "Abhyas" means practice; neither is a real palika.
export const EXTRA_DEMO_PALIKAS = [
  { id: "udaharan-demo", nameEn: "Udaharan Palika (demo)", nameNe: "उदाहरण पालिका (डेमो)", wards: 5,
    keep: (e: { type: string; wardId: number | null }) => e.wardId !== 1 && !(e.type === "token.redeemed" && (e.wardId ?? 0) >= 3) },
  { id: "abhyas-demo", nameEn: "Abhyas Palika (demo)", nameNe: "अभ्यास पालिका (डेमो)", wards: 5,
    keep: (e: { type: string; wardId: number | null }) => e.wardId !== 5 },
] as const;

export const DEMO_PALIKA_IDS: readonly string[] = [DEMO_PALIKA, ...EXTRA_DEMO_PALIKAS.map((x) => x.id)];

// Deletes the demo palikas' own rows, children first. Hard deletes are safe only
// because every row here is fictional seed data; real palikas are never matched.
async function clearDemo(q: Queryable) {
  await q.query("delete from enrolment_codes where user_id in (select id from users where palika_id = $1)", [DEMO_PALIKA]);
  await q.query("delete from sessions where user_id in (select id from users where palika_id = $1)", [DEMO_PALIKA]);
  await q.query("delete from devices where user_id in (select id from users where palika_id = $1)", [DEMO_PALIKA]);
  await q.query("delete from events where palika_id = any($1)", [DEMO_PALIKA_IDS]);
  await q.query("delete from sms_messages where palika_id = any($1)", [DEMO_PALIKA_IDS]);
  await q.query("delete from users where palika_id = $1", [DEMO_PALIKA]);
  await q.query("delete from palikas where id = any($1)", [DEMO_PALIKA_IDS]);
}

// Removes the demo palikas, their staff, phones, sessions and events. Returns how
// many demo palikas were there, so a second run can say there was nothing to do.
export async function removeDemo(db: Db): Promise<{ palikas: number }> {
  return db.tx(async (q) => {
    const found = await q.query<{ n: number }>("select count(*)::int as n from palikas where id = any($1)", [DEMO_PALIKA_IDS]);
    await clearDemo(q);
    return { palikas: found[0]?.n ?? 0 };
  });
}

export async function seedDemo(db: Db, password: string) {
  const ids = { admin: "usr_demo_admin", kamala: "usr_demo_kamala", gita: "usr_demo_gita", ramesh: "usr_demo_ramesh", sarita: "usr_demo_sarita", dipak: "usr_demo_dipak" };
  const hash = await hashPassword(password);
  const codes: Record<string, string> = {};
  await db.tx(async (q) => {
    await clearDemo(q);

    await q.query("insert into palikas (id, name_en, name_ne, district, wards, contact) values ($1, $2, $3, $4, $5, $6)",
      [DEMO_PALIKA, "Namuna Palika (demo)", "नमुना पालिका (डेमो)", "Kailali", 5, "Demo only. All families and people are fictional."]);
    const staff: [string, string, string, string, string, number[]][] = [
      [ids.admin, "palika_admin", "Demo Admin", "admin@namuna-demo.example", "", []],
      [ids.kamala, "palika_officer", "Kamala", "kamala@namuna-demo.example", "", []],
      [ids.gita, "ward_officer", "Gita, Ward 4 secretary", "gita@namuna-demo.example", "", [4]],
      [ids.ramesh, "partner_coordinator", "Ramesh, Red Cross Kailali", "ramesh@namuna-demo.example", "Nepal Red Cross, Kailali", []],
    ];
    for (const [id, role, name, email, org, wards] of staff) {
      await q.query("insert into users (id, palika_id, role, display_name, email, password_hash, org_name, wards) values ($1, $2, $3, $4, $5, $6, $7, $8)", [id, DEMO_PALIKA, role, name, email, hash, org, wards]);
    }
    for (const [id, name, org, wards] of [[ids.sarita, "Sarita", "", [3, 4]], [ids.dipak, "Dipak (Red Cross)", "Nepal Red Cross, Kailali", [3, 4, 5]]] as const) {
      await q.query("insert into users (id, palika_id, role, display_name, org_name, wards) values ($1, $2, 'volunteer', $3, $4, $5)", [id, DEMO_PALIKA, name, org, [...wards]]);
      const code = newEnrolmentCode();
      await q.query("insert into enrolment_codes (code_hash, user_id, expires_at) values ($1, $2, now() + interval '14 days')", [sha256(normaliseCode(code)), id]);
      codes[name] = code;
    }

    for (const x of EXTRA_DEMO_PALIKAS) {
      await q.query("insert into palikas (id, name_en, name_ne, district, wards, contact) values ($1, $2, $3, $4, $5, $6)",
        [x.id, x.nameEn, x.nameNe, "Kailali", x.wards, "Demo only. All families and people are fictional."]);
    }
    await insertDemoEvents(q);
  });
  return { codes };
}

const DEMO_USER_IDS: Record<string, string> = { "u-sarita": "usr_demo_sarita", "u-dipak": "usr_demo_dipak", "u-kamala": "usr_demo_kamala", "u-gita": "usr_demo_gita", "u-ramesh": "usr_demo_ramesh" };

// The fictional Namuna events, with actors pointed at the demo accounts, and the
// public-only copies for the extra demo palikas.
async function insertDemoEvents(q: Queryable) {
  for (const e of namuna.buildNamuna().events) {
    const actor: Actor = { ...e.actor, userId: DEMO_USER_IDS[e.actor.userId] ?? e.actor.userId };
    await q.query("insert into events (id, palika_id, type, ward_id, actor, occurred_at, received_at, payload) values ($1, $2, $3, $4, $5::jsonb, $6, $6, $7::jsonb)",
      [e.id, DEMO_PALIKA, e.type, e.wardId, JSON.stringify(actor), e.occurredAt, JSON.stringify(e.payload)]);
  }
  for (const x of EXTRA_DEMO_PALIKAS) {
    // Only the Namuna demo has a response; the others show counts alone.
    for (const e of namuna.buildNamuna().events.filter((e) => x.keep(e) && !e.type.startsWith("response."))) {
      // Event ids are unique across palikas, so each copy gets its palika's prefix.
      await q.query("insert into events (id, palika_id, type, ward_id, actor, occurred_at, received_at, payload) values ($1, $2, $3, $4, $5::jsonb, $6, $6, $7::jsonb)",
        [`${x.id}-${e.id}`, x.id, e.type, e.wardId, JSON.stringify(e.actor), e.occurredAt, JSON.stringify(e.payload)]);
    }
  }
}

// "Reset demo data", from the console: the demo palikas' families, tokens and
// messages go back to the start, and the accounts stay. Phones enrolled in the
// demo are revoked, so none keeps a copy of a story that no longer exists
// (they wipe themselves on next open). Fictional data only: real palikas are
// never touched, which the palika ids guarantee.
export async function resetDemoData(db: Db, keepSessionOf?: string): Promise<void> {
  await db.tx(async (q) => {
    await q.query("select pg_advisory_xact_lock(hashtext($1))", [DEMO_PALIKA]);
    await q.query("delete from events where palika_id = any($1)", [DEMO_PALIKA_IDS]);
    await q.query("delete from sms_messages where palika_id = any($1)", [DEMO_PALIKA_IDS]);
    await q.query("update devices set revoked_at = now() where revoked_at is null and user_id in (select id from users where palika_id = $1)", [DEMO_PALIKA]);
    // Other demo staff consoles hold the old story too: end their sessions, so
    // they wipe their copy and sign in to the new one. The admin who reset stays.
    await q.query("update sessions set revoked_at = now() where revoked_at is null and user_id in (select id from users where palika_id = $1) and user_id is distinct from $2", [DEMO_PALIKA, keepSessionOf ?? null]);
    await insertDemoEvents(q);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.env.DATABASE_URL;
  const db = url ? await neonDb(url) : await pgliteDb(process.env.PGLITE_DIR ?? new URL("../.data/junkiri", import.meta.url).pathname);
  await migrate(db);
  const password = process.env.DEMO_PASSWORD ?? randomBytes(9).toString("base64url");
  const { codes } = await seedDemo(db, password);
  console.log(`
Demo palika ready: Namuna Palika (demo), id ${DEMO_PALIKA}. Fictional data only.\nAlso on the public page only (no sign-ins): ${EXTRA_DEMO_PALIKAS.map((x) => x.nameEn).join(", ")}.

Palika console sign-in (password for all four): ${password}
  admin@namuna-demo.example    palika admin
  kamala@namuna-demo.example   palika officer
  gita@namuna-demo.example     ward 4 officer
  ramesh@namuna-demo.example   partner (Red Cross)

Volunteer enrolment codes (valid 14 days, one phone each):
${Object.entries(codes).map(([n, c]) => `  ${c}   ${n}`).join("\n")}
`);
  await db.close();
}
