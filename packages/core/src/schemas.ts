import { z } from "zod";
import type { Action } from "./access";
import type { EventType, JunkiriEvent } from "./events";
import type { Role } from "./types";

// Server-side checks for every incoming event: shape first (zod), then who
// may do it and in which ward. The server sets the actor from the session.

const int0 = z.number().int().min(0).max(100);
const ward = z.number().int().min(1).max(40);
const id = z.string().min(1).max(64);
const items = z.object({ food: int0, tarp: int0, hygiene: int0 });

export const familyDetailsSchema = z.object({
  head: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(24).nullable(),
  ward,
  tole: z.string().trim().min(1).max(80),
  size: z.number().int().min(1).max(40),
  members: z.object({ women: int0, childrenUnder5: int0, elderly: int0, disabled: int0 }),
  house: z.enum(["none", "damaged", "destroyed"]),
  flags: z.object({ displaced: z.boolean(), foodLost: z.boolean(), pregnant: z.boolean(), womenHeaded: z.boolean() }),
  consent: z.boolean().optional(),
});

const count = z.number().int().min(0).max(10_000_000);
const responseDetails = z.object({
  hazard: z.enum(["flood", "landslide", "earthquake", "fire", "windstorm", "coldwave", "other"]),
  startedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(s)), "startedOn must be a date"),
  wards: z.array(ward).min(1).max(40).refine((w) => new Set(w).size === w.length, "wards must not repeat"),
  source: z.object({
    kind: z.enum(["bipad", "dhm", "committee", "other"]),
    reference: z.string().trim().max(160),
    bipad: z.object({
      id: z.number().int().min(1),
      title: z.string().max(300),
      titleNe: z.string().max(300),
      incidentOn: z.string().max(40),
      loss: z.object({ deaths: count, missing: count, injured: count, familiesAffected: count, familiesEvacuated: count, familiesRelocated: count, housesDestroyed: count, housesDamaged: count }).nullable(),
      fetchedAt: z.string().max(40),
    }).nullable(),
  }).refine((s) => (s.kind === "bipad" ? s.bipad !== null : s.reference.length > 0), "an official source needs a BIPAD incident or a reference"),
});

const payloads = {
  "family.registered": z.object({ familyId: id, details: familyDetailsSchema.refine((d) => d.consent === true, "consent is required") }),
  "family.updated": z.object({ familyId: id, changes: familyDetailsSchema.partial().omit({ ward: true }) }),
  "family.confirmed": z.object({ familyId: id }),
  "duplicate.resolved": z.object({ a: id, b: id, outcome: z.enum(["same", "different"]), keep: id.nullable() }),
  "duplicate.reopened": z.object({ a: id, b: id }),
  "family.removed": z.object({ familyId: id, category: z.enum(["moved_away", "not_affected", "duplicate_entry", "other"]), reason: z.string().trim().min(1).max(300) }),
  "family.restored": z.object({ familyId: id }),
  "stock.received": z.object({ items: items.partial(), source: z.string().trim().min(1).max(120) }),
  "token.issued": z.object({ code: z.string().regex(/^[2-9A-HJKMNP-Z]{3}-[2-9A-HJKMNP-Z]{3}$/), familyId: id, roundId: id, items, place: z.string().max(120), window: z.string().max(120), channel: z.enum(["sms", "paper"]) }),
  "token.redeemed": z.object({ code: z.string().max(10), familyId: id }),
  "token.followed_up": z.object({ code: z.string().max(10), laterEventId: id }),
  "token.printed": z.object({ code: z.string().max(10) }),
  "missed.reported": z.object({ reportId: id, ward, head: z.string().trim().min(1).max(120), phone: z.string().trim().max(24).nullable(), tole: z.string().trim().max(80), note: z.string().trim().max(500) }),
  "missed.resolved": z.object({ reportId: id, outcome: z.enum(["registered", "not_found", "already_listed"]), familyId: id.nullable() }),
  "response.opened": z.object({ responseId: id, details: responseDetails }),
  "response.updated": z.object({ responseId: id, details: responseDetails }),
  "response.closed": z.object({ responseId: id, reason: z.string().trim().min(1).max(300) }),
  "response.reopened": z.object({ responseId: id }),
} satisfies Record<EventType, z.ZodType>;

const envelope = z.object({
  id: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/, "id must be a ULID"),
  type: z.enum(Object.keys(payloads) as [EventType, ...EventType[]]),
  wardId: ward.nullable(),
  occurredAt: z.string().refine((s) => !Number.isNaN(Date.parse(s)), "occurredAt must be a date"),
  payload: z.unknown(),
});

export type Incoming = Pick<JunkiriEvent, "id" | "type" | "wardId" | "occurredAt" | "payload">;

export function parseIncoming(input: unknown): { ok: true; event: Incoming } | { ok: false; reason: string } {
  const env = envelope.safeParse(input);
  if (!env.success) return { ok: false, reason: env.error.issues[0]?.message ?? "invalid event" };
  const body = payloads[env.data.type].safeParse(env.data.payload);
  if (!body.success) return { ok: false, reason: `${env.data.type}: ${body.error.issues[0]?.path.join(".")} ${body.error.issues[0]?.message}` };
  return { ok: true, event: { ...env.data, payload: body.data } as Incoming };
}

const ACTION_FOR: Record<EventType, Action | null> = {
  "family.registered": "register_family",
  "family.updated": "update_family",
  "family.confirmed": "confirm_family",
  "duplicate.resolved": "resolve_duplicate",
  "duplicate.reopened": "resolve_duplicate",
  "family.removed": "remove_family",
  "family.restored": "restore_family",
  "stock.received": "record_stock",
  "token.issued": "issue_tokens",
  "token.redeemed": "redeem_token",
  "token.followed_up": "follow_up_conflict",
  "token.printed": "issue_tokens",
  "missed.reported": null, // only the public form, through the server
  "missed.resolved": "answer_missed",
  "response.opened": "manage_response",
  "response.updated": "manage_response",
  "response.closed": "manage_response",
  "response.reopened": "manage_response",
};

export interface Scope {
  role: Role;
  wards: readonly number[] | null; // null = every ward in the palika
}

// The ward an event touches, worked out by the server (never trusted from the
// client): a registration names its ward; other family events use the ward
// the family was registered in.
export function authorize(e: Incoming, scope: Scope, can: (role: Role, a: Action) => boolean, ward: number | null): string | null {
  const action = ACTION_FOR[e.type];
  if (!action || !can(scope.role, action)) return `${scope.role} may not ${e.type}`;
  if (ward !== null && scope.wards && !scope.wards.includes(ward)) return `ward ${ward} is outside this account's wards`;
  // Ward-scoped roles may not send ward-less events, apart from stock. The
  // response.* events are palika-wide on purpose, so only roles with every
  // ward (palika officer, admin) hold manage_response.
  if (ward === null && scope.wards && e.type !== "stock.received") return "unknown family or ward";
  return null;
}
