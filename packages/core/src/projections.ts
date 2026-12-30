import { compareFamilies, type DuplicateMatch } from "./duplicates";
import { orderEvents, type JunkiriEvent } from "./events";
import { byPriority, packageFor, pointsFor, type PointsKey } from "./priority";
import type { ResponseDetails } from "./response";
import type { Actor, FamilyDetails, FamilyStatus, ItemCounts, ItemId, RemovalCategory } from "./types";

// Projections rebuild every view from the event log. Pure functions:
// the same events always give the same state, on any device.

export interface Stamp {
  by: Actor;
  at: string;
  eventId: string;
  synced: boolean;
}

export interface FamilyView {
  id: string;
  details: FamilyDetails;
  points: number;
  pointParts: PointsKey[];
  status: FamilyStatus;
  confirmed: boolean;
  registered: Stamp;
  registeredSeq: number;
  roundsReceived: number;
  openToken: string | null;
  removal: (Stamp & { category: RemovalCategory; reason: string }) | null;
  mergedInto: string | null;
  history: string[];
}

export interface TokenView {
  code: string;
  familyId: string;
  roundId: string;
  items: ItemCounts;
  place: string;
  window: string;
  channel: "sms" | "paper";
  issued: Stamp;
  redeemed: Stamp | null;
  laterRedemptions: Stamp[];
}

export interface StockView {
  received: ItemCounts;
  handedOver: ItemCounts;
  promised: ItemCounts;
  available: ItemCounts;
  sources: { source: string; items: Partial<ItemCounts>; at: string }[];
}

export interface DuplicatePair {
  a: string;
  b: string;
  match: DuplicateMatch;
}

export interface MissedReport {
  id: string;
  ward: number;
  head: string;
  phone: string | null;
  tole: string;
  note: string;
  at: string;
  resolved: boolean;
  // The public form, or a family's own SMS (actor "sms", set by the server).
  via: "form" | "sms";
}

export interface TokenConflict {
  code: string;
  familyId: string;
  first: Stamp;
  later: Stamp;
}

export interface ResponseView {
  id: string;
  details: ResponseDetails;
  opened: Stamp;
  updated: Stamp | null;
  closed: (Stamp & { reason: string }) | null;
  history: string[];
}

export interface State {
  families: Map<string, FamilyView>;
  tokens: Map<string, TokenView>;
  stock: StockView;
  duplicates: DuplicatePair[];
  conflicts: TokenConflict[];
  missed: MissedReport[];
  // In the order they were opened.
  responses: ResponseView[];
  lastSeq: number;
  eventCount: number;
}

// The server's actor for messages that families send by SMS.
export const SMS_ACTOR_ID = "sms";

export const ITEMS: ItemId[] = ["food", "tarp", "hygiene"];
export const zeroItems = (): ItemCounts => ({ food: 0, tarp: 0, hygiene: 0 });
const addItems = (into: ItemCounts, add: Partial<ItemCounts>, sign = 1) => {
  for (const k of ITEMS) into[k] += sign * (add[k] ?? 0);
};

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

const stamp = (e: JunkiriEvent): Stamp => ({ by: e.actor, at: e.occurredAt, eventId: e.id, synced: e.seq !== undefined });

export function project(events: readonly JunkiriEvent[]): State {
  const ordered = orderEvents(events);
  const families = new Map<string, FamilyView>();
  const tokens = new Map<string, TokenView>();
  const resolved = new Set<string>();
  const conflicts: TokenConflict[] = [];
  const followedUp = new Set<string>();
  const missed = new Map<string, MissedReport>();
  const responses = new Map<string, ResponseView>();
  const stock: StockView = { received: zeroItems(), handedOver: zeroItems(), promised: zeroItems(), available: zeroItems(), sources: [] };
  let lastSeq = 0;
  let unsentIndex = 0;

  for (const e of ordered) {
    if (e.seq !== undefined) lastSeq = Math.max(lastSeq, e.seq);
    const fam = "familyId" in e.payload && typeof e.payload.familyId === "string" ? families.get(e.payload.familyId) : undefined;
    fam?.history.push(e.id);
    switch (e.type) {
      case "family.registered": {
        if (families.has(e.payload.familyId)) break;
        families.set(e.payload.familyId, {
          id: e.payload.familyId,
          details: e.payload.details,
          points: 0,
          pointParts: [],
          status: "nothing",
          confirmed: false,
          registered: stamp(e),
          registeredSeq: e.seq ?? 1_000_000 + unsentIndex++,
          roundsReceived: 0,
          openToken: null,
          removal: null,
          mergedInto: null,
          history: [e.id],
        });
        break;
      }
      case "family.updated":
        if (fam) fam.details = { ...fam.details, ...e.payload.changes };
        break;
      case "family.confirmed":
        if (fam) fam.confirmed = true;
        break;
      case "family.removed":
        if (fam) fam.removal = { ...stamp(e), category: e.payload.category, reason: e.payload.reason };
        break;
      case "family.restored":
        if (fam) fam.removal = null;
        break;
      case "duplicate.resolved": {
        const { a, b, outcome, keep } = e.payload;
        resolved.add(pairKey(a, b));
        if (outcome === "same" && keep) {
          const other = families.get(keep === a ? b : a);
          if (other) other.mergedInto = keep;
          families.get(a)?.history.push(e.id);
          families.get(b)?.history.push(e.id);
        }
        break;
      }
      case "duplicate.reopened": {
        const { a, b } = e.payload;
        resolved.delete(pairKey(a, b));
        for (const [x, y] of [[a, b], [b, a]] as const) {
          const f = families.get(x);
          if (f?.mergedInto === y) f.mergedInto = null;
          f?.history.push(e.id);
        }
        break;
      }
      case "stock.received":
        addItems(stock.received, e.payload.items);
        stock.sources.push({ source: e.payload.source, items: e.payload.items, at: e.occurredAt });
        break;
      case "token.issued": {
        const p = e.payload;
        if (tokens.has(p.code)) break;
        tokens.set(p.code, { ...p, issued: stamp(e), redeemed: null, laterRedemptions: [] });
        const target = families.get(p.familyId);
        if (target) target.openToken = p.code;
        break;
      }
      case "missed.reported":
        missed.set(e.payload.reportId, { id: e.payload.reportId, ward: e.payload.ward, head: e.payload.head, phone: e.payload.phone, tole: e.payload.tole, note: e.payload.note, at: e.occurredAt, resolved: false, via: e.actor.userId === SMS_ACTOR_ID ? "sms" : "form" });
        break;
      case "missed.resolved": {
        const m = missed.get(e.payload.reportId);
        if (m) m.resolved = true;
        break;
      }
      case "response.opened":
        // Two offline openings of one id: the first to reach the hub counts.
        if (!responses.has(e.payload.responseId)) responses.set(e.payload.responseId, { id: e.payload.responseId, details: e.payload.details, opened: stamp(e), updated: null, closed: null, history: [e.id] });
        break;
      case "response.updated": {
        const r = responses.get(e.payload.responseId);
        if (r) Object.assign(r, { details: e.payload.details, updated: stamp(e) }).history.push(e.id);
        break;
      }
      case "response.closed": {
        const r = responses.get(e.payload.responseId);
        if (r) Object.assign(r, { closed: { ...stamp(e), reason: e.payload.reason } }).history.push(e.id);
        break;
      }
      case "response.reopened": {
        const r = responses.get(e.payload.responseId);
        if (r) Object.assign(r, { closed: null }).history.push(e.id);
        break;
      }
      case "token.followed_up":
        followedUp.add(e.payload.laterEventId);
        break;
      case "token.printed": {
        const t = tokens.get(e.payload.code);
        if (t) families.get(t.familyId)?.history.push(e.id);
        break;
      }
      case "token.redeemed": {
        const t = tokens.get(e.payload.code);
        if (!t) break;
        if (t.redeemed === null) {
          t.redeemed = stamp(e);
          const owner = families.get(t.familyId);
          if (owner) {
            owner.roundsReceived += 1;
            if (owner.openToken === t.code) owner.openToken = null;
            if (owner.id !== e.payload.familyId) owner.history.push(e.id);
          }
        } else {
          // First to arrive counts; any later use goes to the office.
          t.laterRedemptions.push(stamp(e));
          conflicts.push({ code: t.code, familyId: t.familyId, first: t.redeemed, later: stamp(e) });
        }
        break;
      }
    }
  }

  // A merged record hands its relief history to the record that was kept.
  for (const f of families.values()) {
    if (!f.mergedInto) continue;
    const kept = families.get(f.mergedInto);
    if (!kept) continue;
    kept.roundsReceived += f.roundsReceived;
    if (!kept.openToken && f.openToken) kept.openToken = f.openToken;
  }

  for (const f of families.values()) {
    const p = pointsFor(f.details);
    f.points = p.total;
    f.pointParts = p.parts;
    f.status = f.removal ? "removed" : f.openToken ? "token" : f.roundsReceived > 0 ? "received" : "nothing";
  }

  for (const t of tokens.values()) {
    if (t.redeemed) addItems(stock.handedOver, t.items);
    else addItems(stock.promised, t.items);
  }
  for (const k of ITEMS) stock.available[k] = stock.received[k] - stock.handedOver[k] - stock.promised[k];

  const active = [...families.values()].filter(isActive);
  const duplicates: DuplicatePair[] = [];
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const x = active[i]!;
      const y = active[j]!;
      if (resolved.has(pairKey(x.id, y.id))) continue;
      const match = compareFamilies(x.details, y.details);
      if (!match) continue;
      const [a, b] = x.registeredSeq <= y.registeredSeq ? [x, y] : [y, x];
      duplicates.push({ a: a.id, b: b.id, match });
    }
  }

  const open = conflicts.filter((c) => !followedUp.has(c.later.eventId));
  return { families, tokens, stock, duplicates, conflicts: open, missed: [...missed.values()], responses: [...responses.values()], lastSeq, eventCount: ordered.length };
}

// The response to show: the latest one still open, else the latest closed one.
export function currentResponse(state: State): ResponseView | null {
  const open = state.responses.filter((r) => !r.closed);
  return open[open.length - 1] ?? state.responses[state.responses.length - 1] ?? null;
}

// Active = counted on the list: not merged into another record and not
// removed. Removed families keep their record and history, and can be restored.
export const isActive = (f: FamilyView) => f.mergedInto === null && f.removal === null;

export function activeFamilies(state: State, wards?: readonly number[]): FamilyView[] {
  return [...state.families.values()]
    .filter((f) => isActive(f) && (!wards || wards.includes(f.details.ward)))
    .sort(byPriority);
}

export interface WardTotal {
  ward: number;
  families: number;
  received: number;
  token: number;
  nothing: number;
  removed: number;
  unconfirmed: number;
}

export function wardTotals(state: State, wardCount = 5): WardTotal[] {
  const rows: WardTotal[] = Array.from({ length: wardCount }, (_, i) => ({
    ward: i + 1, families: 0, received: 0, token: 0, nothing: 0, removed: 0, unconfirmed: 0,
  }));
  for (const f of state.families.values()) {
    const row = rows[f.details.ward - 1];
    if (!row || f.mergedInto) continue;
    if (f.status === "removed") {
      row.removed++;
      continue;
    }
    row.families++;
    row[f.status]++;
    if (!f.confirmed) row.unconfirmed++;
  }
  return rows;
}

export type Decision =
  | { kind: "duplicate"; pair: DuplicatePair }
  | { kind: "token_conflict"; conflict: TokenConflict }
  | { kind: "missed"; report: MissedReport }
  | { kind: "unconfirmed"; familyId: string };

export function decisionQueue(state: State, wards?: readonly number[]): Decision[] {
  const inScope = (id: string) => {
    const f = state.families.get(id);
    return !!f && (!wards || wards.includes(f.details.ward));
  };
  return [
    ...state.duplicates.filter((p) => inScope(p.a) || inScope(p.b)).map((pair) => ({ kind: "duplicate" as const, pair })),
    ...state.conflicts.filter((c) => inScope(c.familyId)).map((conflict) => ({ kind: "token_conflict" as const, conflict })),
    ...state.missed.filter((m) => !m.resolved && (!wards || wards.includes(m.ward))).map((report) => ({ kind: "missed" as const, report })),
    ...activeFamilies(state, wards)
      .filter((f) => !f.confirmed)
      .map((f) => ({ kind: "unconfirmed" as const, familyId: f.id })),
  ];
}

export interface RoundPlan {
  candidates: { family: FamilyView; items: ItemCounts; covered: boolean }[];
  needed: ItemCounts;
  available: ItemCounts;
  shortage: ItemCounts;
  coveredCount: number;
}

// Families with nothing (no relief, no open token) in priority order. A family
// is covered only if its whole package is in stock; otherwise it waits, and
// the shortage is shown before any token is issued.
export function planRound(state: State): RoundPlan {
  const remaining = { ...state.stock.available };
  const needed = zeroItems();
  const candidates = activeFamilies(state)
    .filter((f) => f.status === "nothing")
    .map((family) => {
      const items = packageFor(family.details);
      addItems(needed, items);
      const covered = ITEMS.every((k) => remaining[k] >= items[k]);
      if (covered) addItems(remaining, items, -1);
      return { family, items, covered };
    });
  const shortage = zeroItems();
  for (const k of ITEMS) shortage[k] = Math.max(0, needed[k] - Math.max(0, state.stock.available[k]));
  return { candidates, needed, available: { ...state.stock.available }, shortage, coveredCount: candidates.filter((c) => c.covered).length };
}
