import type { Db } from "./db";

// Migrations are additive and run in order. Never edit an applied migration:
// add a new one.
export const MIGRATIONS: { version: string; sql: string }[] = [
  {
    version: "001_init",
    sql: `
create table palikas (
  id text primary key,
  name_en text not null,
  name_ne text not null,
  district text not null default '',
  wards int not null check (wards between 1 and 40),
  contact text not null default '',
  created_at timestamptz not null default now()
);

create table users (
  id text primary key,
  palika_id text not null references palikas(id),
  role text not null check (role in ('palika_admin', 'palika_officer', 'ward_officer', 'partner_coordinator', 'volunteer')),
  display_name text not null,
  email text unique,
  password_hash text,
  org_name text not null default '',
  wards int[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table devices (
  id text primary key,
  user_id text not null references users(id),
  label text not null default '',
  enrolled_at timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at timestamptz
);

-- Only hashes of tokens and codes are stored. A leaked table opens nothing.
create table sessions (
  token_hash text primary key,
  user_id text not null references users(id),
  device_id text references devices(id),
  kind text not null check (kind in ('web', 'device')),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz
);

create table enrolment_codes (
  code_hash text primary key,
  user_id text not null references users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);

-- The event log: append-only. seq is the canonical arrival order.
create table events (
  seq bigint generated always as identity unique,
  id text primary key,
  palika_id text not null references palikas(id),
  type text not null,
  ward_id int,
  actor jsonb not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  payload jsonb not null
);
create index events_palika_seq on events (palika_id, seq);
create index events_palika_ward_seq on events (palika_id, ward_id, seq);
create index events_family on events (palika_id, (payload->>'familyId'));
`,
  },
];

export async function migrate(db: Db): Promise<string[]> {
  await db.exec("create table if not exists schema_migrations (version text primary key, applied_at timestamptz not null default now())");
  const done = new Set((await db.query<{ version: string }>("select version from schema_migrations")).map((r) => r.version));
  const applied: string[] = [];
  for (const m of MIGRATIONS) {
    if (done.has(m.version)) continue;
    await db.tx(async (q) => {
      for (const stmt of m.sql.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) await q.query(stmt);
      await q.query("insert into schema_migrations (version) values ($1)", [m.version]);
    });
    applied.push(m.version);
  }
  return applied;
}
