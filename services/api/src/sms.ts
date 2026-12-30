// SMS for families: token messages out, status and missed-family messages in.
//
// Privacy (services/api/AGENTS.md, rules 6 and 7):
// - The queue keeps no phone number. The number is looked up in the event log
//   at send time and only the last three digits are stored.
// - A family's own message text is never stored or logged: only what kind of
//   message it was. Outbound text is stored, for the office to see what was sent.
// - A reply speaks only of the token that was asked about.
// - Demo palikas and the fictional 900 numbers never reach a real provider.
import {
  broadcastAudience, broadcastLimit, BROADCAST_MIN, isRealNepaliMobile, maskNumber, parseInbound, parseIncoming, project, smsNumber, tokenStatus, ulid, SMS_ACTOR_ID,
  type Actor, type JunkiriEvent, type State,
} from "@junkiri/core";
import { replySms, tokenSms, type SmsReply } from "@junkiri/i18n/sms";
import type { Lang } from "@junkiri/i18n/text";
import type { Db, Queryable } from "./db";
import { newId } from "./security";

export type SmsResult = { ok: true; ref: string } | { ok: false; error: string };

export interface SmsProvider {
  name: "simulator" | "sparrow" | "none";
  // True when messages leave Junkiri and cost money.
  real: boolean;
  send(to: string, text: string): Promise<SmsResult>;
}

export interface SmsConfig {
  provider?: string;
  sparrowToken?: string;
  sparrowFrom?: string;
  // Shared secret in the inbound webhook URL (?key=...).
  inboundKey?: string;
  lang?: string;
  // The number or shortcode families text, shown on the public page.
  number?: string;
}

export const simulator: SmsProvider = {
  name: "simulator",
  real: false,
  send: async () => ({ ok: true, ref: `sim-${newId("x").slice(2, 10)}` }),
};

export const smsOff: SmsProvider = { name: "none", real: false, send: async () => ({ ok: false, error: "SMS is switched off" }) };

// Sparrow SMS API v2 (docs.sparrowsms.com): POST /v2/sms/ with token, from, to, text.
// 200 means queued; 403 carries a response_code and a short reason.
export function sparrow(token: string, from: string, fetcher: typeof fetch = fetch): SmsProvider {
  return {
    name: "sparrow",
    real: true,
    async send(to, text) {
      try {
        const res = await fetcher("https://api.sparrowsms.com/v2/sms/", {
          method: "POST",
          body: new URLSearchParams({ token, from, to, text }),
          signal: AbortSignal.timeout(8000),
        });
        const json = (await res.json().catch(() => ({}))) as { response_code?: number; response?: string };
        if (res.ok && json.response_code === 200) return { ok: true, ref: `sparrow-${Date.now()}` };
        return { ok: false, error: `sparrow ${json.response_code ?? res.status}: ${String(json.response ?? "").replace(/\d{5,}/g, "…").slice(0, 80)}` };
      } catch (e) {
        return { ok: false, error: e instanceof Error && e.name === "TimeoutError" ? "sparrow timeout" : "sparrow unreachable" };
      }
    },
  };
}

export function smsProvider(c: SmsConfig): SmsProvider {
  if (c.provider === "none") return smsOff;
  if (c.provider === "sparrow") {
    if (!c.sparrowToken || !c.sparrowFrom) throw new Error("SMS_PROVIDER=sparrow needs SPARROW_TOKEN and SPARROW_FROM");
    return sparrow(c.sparrowToken, c.sparrowFrom);
  }
  return simulator;
}

export const smsLang = (c: SmsConfig): Lang => (c.lang === "en" ? "en" : "ne");
const isDemoPalika = (palikaId: string) => palikaId.endsWith("-demo");
const MAX_ATTEMPTS = 3;
const BATCH = 50;

// Queue one message per SMS token. Called inside the sync transaction, so a
// token and its message are stored together, and re-sending a batch is safe.
export async function enqueueTokens(q: Queryable, palikaId: string, events: JunkiriEvent[]) {
  for (const e of events) {
    if (e.type !== "token.issued" || e.payload.channel !== "sms") continue;
    await q.query(
      `insert into sms_messages (id, palika_id, direction, kind, ward_id, family_id, token_code, status)
       values ($1, $2, 'out', 'token', $3, $4, $5, 'queued') on conflict do nothing`,
      [newId("sms"), palikaId, e.wardId, e.payload.familyId, e.payload.code]);
  }
}

async function palikaState(db: Queryable, palikaId: string, toEvent: (r: never) => JunkiriEvent, columns: string): Promise<State> {
  const rows = await db.query<never>(`select ${columns} from events where palika_id = $1 order by seq`, [palikaId]);
  return project(rows.map(toEvent));
}

export interface SmsDeps {
  db: Db;
  provider: SmsProvider;
  lang: Lang;
  toEvent: (r: never) => JunkiriEvent;
  columns: string;
}

// Send what is waiting for one palika. Runs after a sync commits, and again
// when someone presses "Send again". Never throws.
export async function deliver(d: SmsDeps, palikaId: string): Promise<number> {
  const waiting = await d.db.query<{ id: string; kind: "token" | "broadcast"; token_code: string | null; family_id: string; body: string | null; attempts: number }>(
    `select id, kind, token_code, family_id, body, attempts from sms_messages
      where palika_id = $1 and direction = 'out' and kind in ('token', 'broadcast') and status in ('queued', 'failed') and attempts < $2
      order by created_at limit ${BATCH}`, [palikaId, MAX_ATTEMPTS]);
  if (!waiting.length) return 0;
  const state = await palikaState(d.db, palikaId, d.toEvent, d.columns);
  // A demo palika always uses the simulator, whatever the server is set to,
// so the demo works even where real SMS is off.
  const provider = isDemoPalika(palikaId) ? simulator : d.provider;
  if (provider.name === "none") return 0;
  for (const m of waiting) {
    if (m.kind === "broadcast") { await deliverBroadcast(d.db, provider, state, m); continue; }
    const token = m.token_code ? state.tokens.get(m.token_code) : undefined;
    const family = token ? state.families.get(token.familyId) : undefined;
    const to = smsNumber(family?.details.phone ?? null);
    const finish = (status: "sent" | "failed" | "blocked", extra: { body?: string; ref?: string; error?: string; masked?: string }) =>
      d.db.query(
        `update sms_messages set status = $2, body = coalesce($3, body), provider = $4, provider_ref = coalesce($5, provider_ref), error = coalesce($6, ''),
                attempts = attempts + 1, to_masked = coalesce($7, to_masked), sent_at = case when $2 = 'sent' then now() else sent_at end
          where id = $1`,
        [m.id, status, extra.body ?? null, provider.name, extra.ref ?? null, extra.error ?? null, extra.masked ?? null]);
    if (!token || !family || family.removal || token.redeemed) { await finish("blocked", { error: "token no longer open" }); continue; }
    if (!to) { await finish("blocked", { error: "no phone number" }); continue; }
    if (provider.real && !isRealNepaliMobile(to)) { await finish("blocked", { error: "not a real mobile number", masked: maskNumber(to) }); continue; }
    const body = tokenSms(d.lang, { code: token.code, items: token.items, ward: family.details.ward });
    const r = await provider.send(to, body);
    await finish(r.ok ? "sent" : "failed", { body, masked: maskNumber(to), ...(r.ok ? { ref: r.ref } : { error: r.error }) });
  }
  return waiting.length;
}

// A ward message can reach more families than one batch. Ten batches is 500
// messages, which is more than one ward in any palika we know of.
export async function deliverAll(d: SmsDeps, palikaId: string): Promise<void> {
  for (let i = 0; i < 10; i++) if ((await deliver(d, palikaId)) < BATCH) return;
}

// One family's copy of a ward message. Checked again at send time: a family
// removed or served since the office pressed Send is not messaged.
async function deliverBroadcast(db: Db, provider: SmsProvider, state: State, m: { id: string; family_id: string; body: string | null }) {
  const family = state.families.get(m.family_id);
  const to = smsNumber(family?.details.phone ?? null);
  const finish = (status: "sent" | "failed" | "blocked", extra: { ref?: string; error?: string; masked?: string }) =>
    db.query(
      `update sms_messages set status = $2, provider = $3, provider_ref = coalesce($4, provider_ref), error = coalesce($5, ''),
              attempts = attempts + 1, to_masked = coalesce($6, to_masked), sent_at = case when $2 = 'sent' then now() else sent_at end
        where id = $1`,
      [m.id, status, provider.name, extra.ref ?? null, extra.error ?? null, extra.masked ?? null]);
  const open = family?.openToken ? state.tokens.get(family.openToken) : undefined;
  if (!family || family.removal || family.mergedInto || !open || open.redeemed) return finish("blocked", { error: "family no longer waiting" });
  if (!to || !m.body) return finish("blocked", { error: "no phone number" });
  if (provider.real && !isRealNepaliMobile(to)) return finish("blocked", { error: "not a real mobile number", masked: maskNumber(to) });
  const r = await provider.send(to, m.body);
  return finish(r.ok ? "sent" : "failed", { masked: maskNumber(to), ...(r.ok ? { ref: r.ref } : { error: r.error }) });
}

export type BroadcastResult = { ok: true; id: string; queued: number; paper: number } | { ok: false; error: "length" | "ward" | "nobody" | "limit" };

// Queue a ward message for every family there still waiting on an SMS token.
// The text is the officer's own, stored once per copy so the log shows what
// each family got. Recipients are decided here from the event log, never sent by the browser.
// allow() is the rate limit, asked only once the message is valid, so a
// mistyped request never uses up the palika's sends for the hour.
export async function queueBroadcast(d: SmsDeps, palikaId: string, ward: number, wardCount: number, raw: string, sentBy: string, allow: () => Promise<boolean>): Promise<BroadcastResult> {
  const text = raw.normalize("NFC").replace(/[ \t]+/g, " ").trim();
  if (!Number.isInteger(ward) || ward < 1 || ward > wardCount) return { ok: false, error: "ward" };
  if (text.length < BROADCAST_MIN || text.length > broadcastLimit(text)) return { ok: false, error: "length" };
  const state = await palikaState(d.db, palikaId, d.toEvent, d.columns);
  const audience = broadcastAudience(state, ward);
  if (!audience.familyIds.length) return { ok: false, error: "nobody" };
  if (!(await allow())) return { ok: false, error: "limit" };
  const id = newId("bc");
  await d.db.tx(async (q) => {
    for (const familyId of audience.familyIds) {
      await q.query(
        `insert into sms_messages (id, palika_id, direction, kind, ward_id, family_id, body, status, sent_by, broadcast_id)
         values ($1, $2, 'out', 'broadcast', $3, $4, $5, 'queued', $6, $7)`,
        [newId("sms"), palikaId, ward, familyId, text, sentBy, id]);
    }
  });
  return { ok: true, id, queued: audience.familyIds.length, paper: audience.paper };
}

// A family's message to the palika number. Returns the reply text, or null
// when this number has sent too many messages (no reply, so no cost).
export async function receive(d: SmsDeps, palikaId: string, wards: number, contact: string, fromRaw: string, text: string, allowed: boolean): Promise<string | null> {
  const from = smsNumber(fromRaw);
  const cmd = parseInbound(text);
  const kind = cmd.kind === "status" || cmd.kind === "bad_code" ? "status" : cmd.kind === "missed" || cmd.kind === "missed_incomplete" ? "missed" : "other";
  // Over the limit: no reply and no row, so a flood neither costs nor fills the table.
  if (!allowed) return null;
  // Log the kind of message, never its words.
  await d.db.query("insert into sms_messages (id, palika_id, direction, kind, to_masked, status, provider) values ($1, $2, 'in', $3, $4, 'received', $5)",
    [newId("sms"), palikaId, kind, from ? maskNumber(from) : "", d.provider.name]);
  // Reply in Nepali when the family wrote in Nepali, else in the server's language.
  const lang: Lang = /[\u0900-\u097F]/.test(text) ? "ne" : d.lang;
  let reply: SmsReply;
  if (cmd.kind === "status") {
    const st = tokenStatus(await palikaState(d.db, palikaId, d.toEvent, d.columns), cmd.code);
    reply = st.kind === "ready" ? { kind: "ready", code: cmd.code, items: st.token.items, ward: st.ward }
      : st.kind === "collected" ? { kind: "collected", code: cmd.code, at: st.at }
      : { kind: "unknown", code: cmd.code, contact };
  } else if (cmd.kind === "bad_code") {
    reply = { kind: "bad_code", contact };
  } else if (cmd.kind === "missed") {
    if (cmd.ward > wards) reply = { kind: "missed_bad_ward", wards };
    else {
      await reportMissed(d.db, palikaId, cmd.ward, cmd.name, from);
      reply = { kind: "missed_ok", ward: cmd.ward };
    }
  } else reply = { kind: cmd.kind === "missed_incomplete" ? "missed_incomplete" : "help" };
  const body = replySms(lang, reply);
  await d.db.query("insert into sms_messages (id, palika_id, direction, kind, to_masked, body, status, provider, sent_at) values ($1, $2, 'out', 'reply', $3, $4, 'sent', $5, now())",
    [newId("sms"), palikaId, from ? maskNumber(from) : "", body, d.provider.name]);
  return body;
}

// A missed family reported by SMS: the same event as the public form, with the
// sender's number so the ward office can call back. Takes the palika lock like /sync.
async function reportMissed(db: Db, palikaId: string, ward: number, head: string, from: string | null) {
  const now = new Date();
  const actor: Actor = { userId: SMS_ACTOR_ID, displayName: "SMS", role: "system", orgId: null, deviceId: "sms" };
  // Checked by the same schema as every other event before it is stored.
  const parsed = parseIncoming({ id: ulid(now.getTime(), Math.random), type: "missed.reported", wardId: ward, occurredAt: now.toISOString(),
    payload: { reportId: newId("mis"), ward, head, phone: from, tole: "", note: "" } });
  if (!parsed.ok) return;
  const e = parsed.event;
  await db.tx(async (q) => {
    await q.query("select pg_advisory_xact_lock(hashtext($1))", [palikaId]);
    await q.query("insert into events (id, palika_id, type, ward_id, actor, occurred_at, payload) values ($1, $2, $3, $4, $5::jsonb, $6, $7::jsonb)",
      [e.id, palikaId, e.type, ward, JSON.stringify(actor), e.occurredAt, JSON.stringify(e.payload)]);
  });
}
