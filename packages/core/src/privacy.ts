import { POINTS_TABLE } from "./priority";
import { currentResponse, wardTotals, type State } from "./projections";
import type { Hazard, SourceKind } from "./response";
import type { JunkiriEvent } from "./events";
import type { ItemCounts, RemovalCategory } from "./types";

// Public and authority views. These types have no name, phone, tole or token
// field on purpose: they are built from counts only, never from family records.

export const SMALL_WARD_THRESHOLD = 3;

export interface PublicWard {
  ward: number;
  families: number;
  received: number;
  token: number;
  nothing: number;
  removed: number;
  // Categories below the threshold are merged into "other".
  removedByCategory: Partial<Record<RemovalCategory, number>>;
  // Disaggregated counts. A null value means "fewer than the threshold", hidden.
  // The whole set is null when the ward has fewer families than the threshold:
  // then any count, however large, describes one or two households.
  people: { women: number | null; childrenUnder5: number | null; elderly: number | null; disabled: number | null } | null;
}

// The response, for the public: what, since when, where, and on whose word.
// Not the typed reference, the close reason, who recorded it, or BIPAD's title:
// all free text, and a BIPAD title can name a tole. The incident number and
// date link to BIPAD's own record instead.
export interface PublicResponse {
  hazard: Hazard;
  startedOn: string;
  wards: number[];
  closedOn: string | null;
  source: { kind: SourceKind; bipad: { id: number; incidentOn: string } | null };
}

export interface PublicTotals {
  palikaId: string;
  asOfSeq: number;
  wards: PublicWard[];
  totals: { families: number; received: number; token: number; nothing: number; removed: number };
  stock: { received: ItemCounts; handedOver: ItemCounts; remaining: ItemCounts };
  // How tokens reached families, palika-wide. Small counts are hidden (null).
  tokens: { sms: number | null; paper: number | null };
  pointsTable: typeof POINTS_TABLE;
  response: PublicResponse | null;
}

const suppress = (n: number, threshold: number) => (n === 0 || n >= threshold ? n : null);

export function publicTotals(state: State, palikaId: string, threshold = SMALL_WARD_THRESHOLD, wardCount = 5): PublicTotals {
  const rows = wardTotals(state, wardCount);
  const wards: PublicWard[] = rows.map((r) => {
    const cats: Partial<Record<RemovalCategory, number>> = {};
    const people = { women: 0, childrenUnder5: 0, elderly: 0, disabled: 0 };
    for (const f of state.families.values()) {
      if (f.details.ward !== r.ward || f.mergedInto) continue;
      if (f.removal) {
        const c = f.removal.category;
        cats[c] = (cats[c] ?? 0) + 1;
        continue;
      }
      people.women += f.details.members.women;
      people.childrenUnder5 += f.details.members.childrenUnder5;
      people.elderly += f.details.members.elderly;
      people.disabled += f.details.members.disabled;
    }
    const removedByCategory: Partial<Record<RemovalCategory, number>> = {};
    for (const [c, n] of Object.entries(cats) as [RemovalCategory, number][]) {
      const key: RemovalCategory = n >= threshold ? c : "other";
      removedByCategory[key] = (removedByCategory[key] ?? 0) + n;
    }
    return {
      ward: r.ward,
      families: r.families,
      received: r.received,
      token: r.token,
      nothing: r.nothing,
      removed: r.removed,
      removedByCategory,
      people: r.families < threshold ? null : {
        women: suppress(people.women, threshold),
        childrenUnder5: suppress(people.childrenUnder5, threshold),
        elderly: suppress(people.elderly, threshold),
        disabled: suppress(people.disabled, threshold),
      },
    };
  });
  const sum = (k: "families" | "received" | "token" | "nothing" | "removed") => wards.reduce((s, w) => s + w[k], 0);
  const remaining = { ...state.stock.available };
  for (const k of Object.keys(remaining) as (keyof ItemCounts)[]) remaining[k] += state.stock.promised[k];
  const byChannel = { sms: 0, paper: 0 };
  for (const tk of state.tokens.values()) {
    const f = state.families.get(tk.familyId);
    if (f && !f.removal && !f.mergedInto) byChannel[tk.channel] += 1;
  }
  return {
    palikaId,
    asOfSeq: state.lastSeq,
    wards,
    totals: { families: sum("families"), received: sum("received"), token: sum("token"), nothing: sum("nothing"), removed: sum("removed") },
    stock: { received: { ...state.stock.received }, handedOver: { ...state.stock.handedOver }, remaining },
    tokens: { sms: suppress(byChannel.sms, threshold), paper: suppress(byChannel.paper, threshold) },
    pointsTable: POINTS_TABLE,
    response: publicResponse(state),
  };
}

function publicResponse(state: State): PublicResponse | null {
  const r = currentResponse(state);
  if (!r) return null;
  const d = r.details;
  const b = d.source.bipad;
  return {
    hazard: d.hazard,
    startedOn: d.startedOn,
    wards: [...d.wards],
    closedOn: r.closed ? r.closed.at : null,
    source: { kind: d.source.kind, bipad: d.source.kind === "bipad" && b ? { id: b.id, incidentOn: b.incidentOn } : null },
  };
}

// What a volunteer phone may hold (docs/ecosystem.md, section 3): never a removal
// reason, and no phone number for a family someone else registered.
export function forVolunteer(e: JunkiriEvent, userId: string): JunkiriEvent {
  if (e.type === "family.removed") return { ...e, payload: { ...e.payload, reason: "" } };
  if (e.actor.userId === userId) return e;
  if (e.type === "family.registered") return { ...e, payload: { ...e.payload, details: { ...e.payload.details, phone: null } } };
  if (e.type === "family.updated" && "phone" in e.payload.changes) return { ...e, payload: { ...e.payload, changes: { ...e.payload.changes, phone: null } } };
  return e;
}
