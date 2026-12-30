import { currentResponse, decisionQueue, isActive, ITEMS, planRound, wardTotals, zeroItems, type State, type WardTotal } from "./projections";
import type { ResponseDetails } from "./response";
import type { ItemCounts, Members, RemovalCategory } from "./types";

// The daily situation report for the palika chair and office meetings.
// Counts only: no name, phone, tole or token code. Small counts are not hidden
// (the palika already sees every family), so it stays inside the palika:
// anything for the district or the public goes through publicTotals and its
// small-ward rule (docs/ecosystem.md, section 3).

export interface SituationReport {
  // The disaster and its official source, as the palika recorded it.
  response: { details: ResponseDetails; openedAt: string; closedAt: string | null } | null;
  wards: WardTotal[];
  totals: { families: number; people: number; received: number; token: number; nothing: number; removed: number; unconfirmed: number };
  members: Members;
  removedBy: Partial<Record<RemovalCategory, number>>;
  // What changed in the reporting window (normally the last 24 hours).
  window: { from: string; to: string; registered: number; handedOver: number; tokensIssued: number; missedReported: number };
  tokens: { open: number; openSms: number; openPaper: number; collected: number; usedTwice: number };
  stock: { received: ItemCounts; handedOver: ItemCounts; promised: ItemCounts; available: ItemCounts };
  // The next round, palika-wide: how many families wait with nothing, and what is short.
  nextRound: { waiting: number; covered: number; shortage: ItemCounts };
  open: { duplicates: number; conflicts: number; missed: number; unconfirmed: number };
}

const inWindow = (at: string, from: number, to: number) => {
  const t = Date.parse(at);
  return t >= from && t <= to;
};

// wards: a ward officer's own wards; omitted for the whole palika.
// Stock and the next round are palika-wide (stock is not held per ward).
export function situationReport(state: State, opts: { wardCount: number; now: Date; hours?: number; wards?: readonly number[] }): SituationReport {
  const to = opts.now.getTime();
  const from = to - (opts.hours ?? 24) * 3_600_000;
  const inScope = (ward: number) => !opts.wards || opts.wards.includes(ward);
  const wards = wardTotals(state, opts.wardCount).filter((w) => inScope(w.ward));
  const sum = (k: keyof Omit<WardTotal, "ward">) => wards.reduce((s, w) => s + w[k], 0);

  const members: Members = { women: 0, childrenUnder5: 0, elderly: 0, disabled: 0 };
  const removedBy: Partial<Record<RemovalCategory, number>> = {};
  let people = 0, registered = 0;
  for (const f of state.families.values()) {
    if (f.mergedInto || !inScope(f.details.ward)) continue;
    if (f.removal) { removedBy[f.removal.category] = (removedBy[f.removal.category] ?? 0) + 1; continue; }
    people += f.details.size;
    for (const k of Object.keys(members) as (keyof Members)[]) members[k] += f.details.members[k];
    if (inWindow(f.registered.at, from, to)) registered++;
  }

  const tokens = { open: 0, openSms: 0, openPaper: 0, collected: 0, usedTwice: 0 };
  let handedOver = 0, tokensIssued = 0;
  for (const tk of state.tokens.values()) {
    const f = state.families.get(tk.familyId);
    if (!f || !inScope(f.details.ward)) continue;
    if (inWindow(tk.issued.at, from, to)) tokensIssued++;
    if (tk.redeemed) {
      tokens.collected++;
      if (inWindow(tk.redeemed.at, from, to)) handedOver++;
      if (tk.laterRedemptions.length) tokens.usedTwice++;
    } else if (isActive(f) && f.openToken === tk.code) {
      tokens.open++;
      tokens[tk.channel === "sms" ? "openSms" : "openPaper"]++;
    }
  }

  const plan = planRound(state);
  const queue = decisionQueue(state, opts.wards);
  const count = (k: string) => queue.filter((d) => d.kind === k).length;
  const copy = (x: ItemCounts) => ({ ...x });
  const r = currentResponse(state);
  return {
    response: r ? { details: r.details, openedAt: r.opened.at, closedAt: r.closed?.at ?? null } : null,
    wards,
    totals: { families: sum("families"), people, received: sum("received"), token: sum("token"), nothing: sum("nothing"), removed: sum("removed"), unconfirmed: sum("unconfirmed") },
    members,
    removedBy,
    window: {
      from: new Date(from).toISOString(), to: new Date(to).toISOString(), registered, handedOver, tokensIssued,
      missedReported: state.missed.filter((m) => inScope(m.ward) && inWindow(m.at, from, to)).length,
    },
    tokens,
    stock: { received: copy(state.stock.received), handedOver: copy(state.stock.handedOver), promised: copy(state.stock.promised), available: copy(state.stock.available) },
    nextRound: { waiting: plan.candidates.length, covered: plan.coveredCount, shortage: ITEMS.reduce((s, k) => ({ ...s, [k]: plan.shortage[k] }), zeroItems()) },
    open: { duplicates: count("duplicate"), conflicts: count("token_conflict"), missed: count("missed"), unconfirmed: count("unconfirmed") },
  };
}
