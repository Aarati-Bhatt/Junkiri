// Creates (or recreates) the separate demo palika "Namuna Palika (demo)" with
// FICTIONAL families, for judging and testing. It only ever touches the palika
// with id "namuna-demo": real palikas are never changed.
//
//   npm run seed:demo -w @junkiri/api              # local PGlite
//   DATABASE_URL=... npm run seed:demo -w @junkiri/api
//
// Prints the demo sign-in details once. Set DEMO_PASSWORD to choose the
// password; otherwise a random one is generated.
import { randomBytes } from "node:crypto";
import type { Actor } from "@junkiri/core";
import * as namuna from "@junkiri/core/fixtures";
import { neonDb, pgliteDb, type Db } from "./db";
import { DEMO_PALIKA_ID } from "./app";
import { migrate } from "./migrations";
import { hashPassword, newEnrolmentCode, normaliseCode, sha256 } from "./security";

export const DEMO_PALIKA = DEMO_PALIKA_ID;

export async function seedDemo(db: Db, password: string) {
  const ids = { admin: "usr_demo_admin", kamala: "usr_demo_kamala", gita: "usr_demo_gita", ramesh: "usr_demo_ramesh", sarita: "usr_demo_sarita", dipak: "usr_demo_dipak" };
  const hash = await hashPassword(password);
  const codes: Record<string, string> = {};
  await db.tx(async (q) => {
    // Remove only the demo palika's own rows, children first.
    await q.query("delete from enrolment_codes where user_id in (select id from users where palika_id = $1)", [DEMO_PALIKA]);
    await q.query("delete from sessions where user_id in (select id from users where palika_id = $1)", [DEMO_PALIKA]);
    await q.query("delete from devices where user_id in (select id from users where palika_id = $1)", [DEMO_PALIKA]);
    await q.query("delete from events where palika_id = $1", [DEMO_PALIKA]);
    await q.query("delete from users where palika_id = $1", [DEMO_PALIKA]);
    await q.query("delete from palikas where id = $1", [DEMO_PALIKA]);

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

    // The fictional Namuna events, with actors pointed at the demo accounts.
    const actorMap: Record<string, string> = { "u-sarita": ids.sarita, "u-dipak": ids.dipak, "u-kamala": ids.kamala, "u-gita": ids.gita, "u-ramesh": ids.ramesh };
    for (const e of namuna.buildNamuna().events) {
      const actor: Actor = { ...e.actor, userId: actorMap[e.actor.userId] ?? e.actor.userId };
      await q.query("insert into events (id, palika_id, type, ward_id, actor, occurred_at, received_at, payload) values ($1, $2, $3, $4, $5::jsonb, $6, $6, $7::jsonb)",
        [e.id, DEMO_PALIKA, e.type, e.wardId, JSON.stringify(actor), e.occurredAt, JSON.stringify(e.payload)]);
    }
  });
  return { codes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.env.DATABASE_URL;
  const db = url ? await neonDb(url) : await pgliteDb(process.env.PGLITE_DIR ?? new URL("../.data/junkiri", import.meta.url).pathname);
  await migrate(db);
  const password = process.env.DEMO_PASSWORD ?? randomBytes(9).toString("base64url");
  const { codes } = await seedDemo(db, password);
  console.log(`
Demo palika ready: Namuna Palika (demo), id ${DEMO_PALIKA}. Fictional data only.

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
