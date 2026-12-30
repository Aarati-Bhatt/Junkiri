import type { FamilyDetails, ItemCounts } from "./types";

// A starting suggestion. Each palika sets its own points, and they are public.
export const POINTS = {
  houseDestroyed: 30,
  displaced: 20,
  houseDamaged: 15,
  foodLost: 15,
  disability: 15,
  childUnder5: 10,
  elderly: 10,
  pregnant: 10,
  womenHeaded: 10,
} as const;

export type PointsKey = keyof typeof POINTS;

export const POINTS_TABLE: { key: PointsKey; points: number }[] = (Object.keys(POINTS) as PointsKey[]).map((key) => ({
  key,
  points: POINTS[key],
}));

export function pointsFor(d: FamilyDetails): { total: number; parts: PointsKey[] } {
  const parts: PointsKey[] = [];
  if (d.house === "destroyed") parts.push("houseDestroyed");
  if (d.house === "damaged") parts.push("houseDamaged");
  if (d.flags.displaced) parts.push("displaced");
  if (d.flags.foodLost) parts.push("foodLost");
  if (d.members.disabled > 0) parts.push("disability");
  if (d.members.childrenUnder5 > 0) parts.push("childUnder5");
  if (d.members.elderly > 0) parts.push("elderly");
  if (d.flags.pregnant) parts.push("pregnant");
  if (d.flags.womenHeaded) parts.push("womenHeaded");
  return { total: parts.reduce((s, k) => s + POINTS[k], 0), parts };
}

export interface Rankable {
  id: string;
  roundsReceived: number;
  points: number;
  registeredSeq: number;
}

// Those with nothing go first; then most need; then who registered first.
export function byPriority(a: Rankable, b: Rankable): number {
  return a.roundsReceived - b.roundsReceived || b.points - a.points || a.registeredSeq - b.registeredSeq || (a.id < b.id ? -1 : 1);
}

// One relief package per family. Bigger families get a second food pack.
export function packageFor(d: Pick<FamilyDetails, "size">): ItemCounts {
  return { food: d.size > 4 ? 2 : 1, tarp: 1, hygiene: 1 };
}

// The public "who goes first" explainer: what a set of needs adds up to under a
// palika's own published table. A house counts once, as destroyed or damaged,
// the same as pointsFor. It never ranks a real family.
export function pointsFromTable(
  table: readonly { key: PointsKey; points: number }[],
  ticked: readonly PointsKey[],
): { total: number; counted: PointsKey[] } {
  const chosen = new Set(ticked);
  if (chosen.has("houseDestroyed")) chosen.delete("houseDamaged");
  const counted = table.filter((row) => chosen.has(row.key)).map((row) => row.key);
  const total = table.reduce((sum, row) => (chosen.has(row.key) ? sum + row.points : sum), 0);
  return { total, counted };
}
