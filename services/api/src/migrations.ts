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
  {
    // SMS to and from families. No full phone numbers and no inbound text are
    // kept here: the number comes from the event log at send time.
    version: "002_sms",
    sql: `
create table sms_messages (
  id text primary key,
  palika_id text not null references palikas(id),
  direction text not null check (direction in ('out', 'in')),
  kind text not null check (kind in ('token', 'reply', 'status', 'missed', 'other')),
  ward_id int,
  family_id text,
  token_code text,
  to_masked text not null default '',
  body text not null default '',
  status text not null check (status in ('queued', 'sent', 'failed', 'blocked', 'received')),
  provider text not null default '',
  provider_ref text not null default '',
  error text not null default '',
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index sms_messages_palika_created on sms_messages (palika_id, created_at desc);
create unique index sms_messages_token_once on sms_messages (palika_id, token_code) where kind = 'token'
`,
  },
  {
    // Rate limits shared by every server instance. Keys are hashed: they hold
    // IP addresses and phone numbers.
    version: "003_rate_limits",
    sql: `
create table rate_limits (
  key_hash text primary key,
  window_start timestamptz not null,
  n int not null
)
`,
  },
  {
    // Each palika's own secret for its inbound SMS webhook, stored hashed.
    version: "004_sms_keys",
    sql: `alter table palikas add column sms_key_hash text`,
  },
  {
    // Server secrets made once, when no environment variable gives them.
    version: "005_app_secrets",
    sql: `create table app_secrets (name text primary key, value text not null)`,
  },
  {
    // Ward messages: who sent one (a staff user id) and which send it belongs to.
    version: "006_sms_broadcast",
    sql: `alter table sms_messages add column sent_by text;
          alter table sms_messages add column broadcast_id text;
          alter table sms_messages drop constraint sms_messages_kind_check;
          alter table sms_messages add constraint sms_messages_kind_check check (kind in ('token', 'reply', 'status', 'missed', 'other', 'broadcast'));
          create index sms_messages_broadcast on sms_messages (palika_id, broadcast_id) where broadcast_id is not null`,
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
