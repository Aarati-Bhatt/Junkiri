import type { Actor, FamilyDetails, ItemCounts, RemovalCategory } from "./types";
import { ulid, type Random } from "./ids";
import type { ResponseDetails } from "./response";

// Every action is one event. Events are append-only and never edited.
// Possible duplicates and double-used tokens are not events: projections
// derive them from the log, and only a person's decision is recorded.

export interface Payloads {
  "family.registered": { familyId: string; details: FamilyDetails };
  "family.updated": { familyId: string; changes: Partial<FamilyDetails> };
  "family.confirmed": { familyId: string };
  "duplicate.resolved": { a: string; b: string; outcome: "same" | "different"; keep: string | null };
  // Undoes a duplicate decision: both records are back and the pair returns to the queue.
  "duplicate.reopened": { a: string; b: string };
  "family.removed": { familyId: string; category: RemovalCategory; reason: string };
  "family.restored": { familyId: string };
  "stock.received": { items: Partial<ItemCounts>; source: string };
  "token.issued": {
    code: string;
    familyId: string;
    roundId: string;
    items: ItemCounts;
    place: string;
    window: string;
    channel: "sms" | "paper";
  };
  "token.redeemed": { code: string; familyId: string };
  // The office followed up a token used twice (identified by the later use).
  "token.followed_up": { code: string; laterEventId: string };
  // A paper slip was printed for this token: who printed names, and when.
  "token.printed": { code: string };
  // From the public "Not on the list?" form. Office only: holds a name.
  "missed.reported": { reportId: string; ward: number; head: string; phone: string | null; tole: string; note: string };
  "missed.resolved": { reportId: string; outcome: "registered" | "not_found" | "already_listed"; familyId: string | null };
  // The palika records that relief has started, and on whose word. A later
  // update carries the whole record again; the latest one counts.
  "response.opened": { responseId: string; details: ResponseDetails };
  "response.updated": { responseId: string; details: ResponseDetails };
  "response.closed": { responseId: string; reason: string };
  "response.reopened": { responseId: string };
}

export type EventType = keyof Payloads;

export interface EventEnvelope<T extends EventType = EventType> {
  id: string;
  type: T;
  palikaId: string;
  wardId: number | null;
  actor: Actor;
  occurredAt: string;
  // Set by the hub (server) on arrival. Canonical order. Absent while unsent.
  seq?: number;
  receivedAt?: string;
  payload: Payloads[T];
}

export type JunkiriEvent = { [T in EventType]: EventEnvelope<T> }[EventType];

export interface EventContext {
  palikaId: string;
  actor: Actor;
  now: () => Date;
  random: Random;
}

export function makeEvent<T extends EventType>(
  ctx: EventContext,
  type: T,
  wardId: number | null,
  payload: Payloads[T],
): EventEnvelope<T> {
  const now = ctx.now();
  return {
    id: ulid(now.getTime(), ctx.random),
    type,
    palikaId: ctx.palikaId,
    wardId,
    actor: ctx.actor,
    occurredAt: now.toISOString(),
    payload,
  };
}

// Canonical order: server arrival (seq) first; unsent local events after,
// in the order they were created.
export function orderEvents(events: readonly JunkiriEvent[]): JunkiriEvent[] {
  return [...events].sort((x, y) => {
    const sx = x.seq ?? Number.POSITIVE_INFINITY;
    const sy = y.seq ?? Number.POSITIVE_INFINITY;
    if (sx !== sy) return sx - sy;
    return x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
  });
}
