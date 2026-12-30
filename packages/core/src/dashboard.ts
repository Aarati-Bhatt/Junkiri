import { currentResponse, isActive, wardTotals, type State, type WardTotal } from "./projections";

// The palika's "Today" dashboard: need against response, by ward and over
// time, and what needs a person next. Counts only, from the same log as every
// screen. It never ranks families: wards are compared by totals, and the order
// families are served in stays with planRound.

const NPT_MS = (5 * 60 + 45) * 60_000;
const DAY_MS = 86_400_000;
// A token not collected after this long is worth a follow-up.
export const STALE_TOKEN_HOURS = 48;

// The calendar day in Nepal time, as YYYY-MM-DD.
export const nepalDay = (iso: string | number) => new Date((typeof iso === "number" ? iso : Date.parse(iso)) + NPT_MS).toISOString().slice(0, 10);

export interface DayPoint {
  day: string; // YYYY-MM-DD, Nepal time
  registered: number; // families added to the list that day
  handedOver: number; // families who received relief that day
  listed: number; // families on the list at the end of the day
  received: number; // families with relief at the end of the day
}

export interface WardNeed extends WardTotal {
  affected: boolean; // named in the response
  // Need still uncovered: the sum of priority points of families with nothing yet.
  needPoints: number;
  openTokens: number;
  staleTokens: number;
  // Days the longest-waiting family with nothing has been on the list.
  oldestWaitDays: number | null;
}

export type Attention =
  | { kind: "decisions"; n: number }
  | { kind: "ward_untouched"; ward: number; families: number }
  | { kind: "stale_tokens"; n: number; wards: number[] }
  | { kind: "shortage"; waiting: number }
  | { kind: "official_gap"; official: number; listed: number }
  | { kind: "outside_wards"; n: number };

export interface Dashboard {
  responseDay: number | null; // day 1 is the start date
  official: { familiesAffected: number; listedInAffectedWards: number } | null;
  days: DayPoint[];
  wards: WardNeed[];
  attention: Attention[];
}

export function dashboard(
  state: State,
  opts: { wardCount: number; now: Date; days?: number; wards?: readonly number[]; decisions?: number; waitingForStock?: number },
): Dashboard {
  const inScope = (w: number) => !opts.wards || opts.wards.includes(w);
  const now = opts.now.getTime();
  const response = currentResponse(state);
  const open = response && !response.closed ? response : null;
  const affected = new Set(open?.details.wards ?? []);

  // Over time: one point per Nepal day, ending today.
  const n = Math.max(2, opts.days ?? 14);
  const today = nepalDay(now);
  const keys = Array.from({ length: n }, (_, i) => nepalDay(Date.parse(`${today}T12:00:00Z`) - (n - 1 - i) * DAY_MS));
  const registeredOn = new Map<string, number>();
  const handedOn = new Map<string, number>();
  let listedBefore = 0;
  let receivedBefore = 0;
  const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const f of state.families.values()) {
    if (!isActive(f) || !inScope(f.details.ward)) continue;
    const k = nepalDay(f.registered.at);
    if (k < keys[0]!) listedBefore++;
    else bump(registeredOn, k);
  }
  // A family counts as received on the day of its first hand-over.
  const firstHandover = new Map<string, string>();
  for (const t of state.tokens.values()) {
    if (!t.redeemed) continue;
    const f = state.families.get(t.familyId);
    if (!f || !isActive(f) || !inScope(f.details.ward)) continue;
    const prev = firstHandover.get(f.id);
    if (!prev || t.redeemed.at < prev) firstHandover.set(f.id, t.redeemed.at);
  }
  for (const at of firstHandover.values()) {
    const k = nepalDay(at);
    if (k < keys[0]!) receivedBefore++;
    else bump(handedOn, k);
  }
  let listed = listedBefore;
  let received = receivedBefore;
  const days = keys.map((day) => {
    const registered = registeredOn.get(day) ?? 0;
    const handedOver = handedOn.get(day) ?? 0;
    listed += registered;
    received += handedOver;
    return { day, registered, handedOver, listed, received };
  });

  // By ward: need against response.
  const wards: WardNeed[] = wardTotals(state, opts.wardCount)
    .filter((w) => inScope(w.ward))
    .map((w) => ({ ...w, affected: affected.has(w.ward), needPoints: 0, openTokens: 0, staleTokens: 0, oldestWaitDays: null }));
  const byWard = new Map(wards.map((w) => [w.ward, w]));
  for (const f of state.families.values()) {
    const w = byWard.get(f.details.ward);
    if (!w || !isActive(f) || f.status !== "nothing") continue;
    w.needPoints += f.points;
    const waited = Math.floor((now - Date.parse(f.registered.at)) / DAY_MS);
    w.oldestWaitDays = Math.max(w.oldestWaitDays ?? 0, waited);
  }
  const staleWards = new Set<number>();
  let stale = 0;
  for (const t of state.tokens.values()) {
    const f = state.families.get(t.familyId);
    if (!f || !isActive(f) || f.openToken !== t.code) continue;
    const w = byWard.get(f.details.ward);
    if (!w) continue;
    w.openTokens++;
    if (now - Date.parse(t.issued.at) > STALE_TOKEN_HOURS * 3_600_000) {
      w.staleTokens++;
      stale++;
      staleWards.add(w.ward);
    }
  }

  // The official count against the list, for the affected wards.
  const loss = open?.details.source.kind === "bipad" ? open.details.source.bipad?.loss ?? null : null;
  const listedInAffected = wards.filter((w) => w.affected).reduce((s, w) => s + w.families, 0);
  // Palika-wide only: a ward officer's copy holds part of the affected wards.
  const official = loss && affected.size && !opts.wards ? { familiesAffected: loss.familiesAffected, listedInAffectedWards: listedInAffected } : null;

  const attention: Attention[] = [];
  if (opts.decisions) attention.push({ kind: "decisions", n: opts.decisions });
  for (const w of wards) if (w.families > 0 && w.received === 0 && w.token === 0) attention.push({ kind: "ward_untouched", ward: w.ward, families: w.families });
  if (stale) attention.push({ kind: "stale_tokens", n: stale, wards: [...staleWards].sort((a, b) => a - b) });
  if (opts.waitingForStock) attention.push({ kind: "shortage", waiting: opts.waitingForStock });
  if (official && official.familiesAffected > official.listedInAffectedWards) attention.push({ kind: "official_gap", official: official.familiesAffected, listed: official.listedInAffectedWards });
  if (open && affected.size) {
    const outside = wards.filter((w) => !w.affected).reduce((s, w) => s + w.families, 0);
    if (outside) attention.push({ kind: "outside_wards", n: outside });
  }

  const responseDay = open ? Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${open.details.startedOn}T00:00:00Z`)) / DAY_MS) + 1 : null;
  return { responseDay: responseDay !== null && responseDay >= 1 ? responseDay : null, official, days, wards, attention };
}

// Wards with the most uncovered need first: need points, then families with
// nothing, then ward number. Wards only; families keep planRound's order.
export function wardsByNeed(wards: readonly WardNeed[]): WardNeed[] {
  return [...wards].sort((a, b) => b.needPoints - a.needPoints || b.nothing - a.nothing || a.ward - b.ward);
}
