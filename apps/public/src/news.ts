import type { PublicWard } from "@junkiri/core";

// Two public responses, a refresh apart, reduced to what the news line may use.
export interface Snapshot {
  received: number;
  wards: readonly Pick<PublicWard, "ward" | "received" | "families">[];
}

// "Relief reached N more families, in these wards", or nothing.
// Only rises in `received` in wards whose family count did not change: a hand-over
// never changes it, while restoring a removed family or reopening a duplicate
// raises both and is not relief arriving. Never more than the palika's own rise,
// and nothing at all unless that rose. Never built from removals or people counts.
export function reliefNews(before: Snapshot, now: Snapshot): { by: number; wards: number[] } | null {
  const rise = now.received - before.received;
  if (rise <= 0) return null;
  const was = new Map(before.wards.map((w) => [w.ward, w]));
  let sum = 0;
  const wards: number[] = [];
  for (const w of now.wards) {
    const b = was.get(w.ward);
    if (!b || b.families !== w.families || w.received <= b.received) continue;
    sum += w.received - b.received;
    wards.push(w.ward);
  }
  const by = Math.min(rise, sum);
  return by > 0 ? { by, wards } : null;
}
