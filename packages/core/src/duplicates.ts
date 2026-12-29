import { normaliseName, normalisePhone, normaliseTole } from "./normalise";
import type { FamilyDetails } from "./types";

export type DuplicateReason = "same_phone" | "same_ward" | "same_tole" | "same_size" | "similar_name";

export interface DuplicateMatch {
  reasons: DuplicateReason[];
  nameScore: number;
}

export const NAME_SIMILARITY_THRESHOLD = 0.85;

export function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aHit = new Array<boolean>(a.length).fill(false);
  const bHit = new Array<boolean>(b.length).fill(false);
  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - range); j < Math.min(b.length, i + range + 1); j++) {
      if (!bHit[j] && a[i] === b[j]) {
        aHit[i] = bHit[j] = true;
        matches++;
        break;
      }
    }
  }
  if (!matches) return 0;
  let k = 0;
  let transpositions = 0;
  for (let i = 0; i < a.length; i++) {
    if (!aHit[i]) continue;
    while (!bHit[k]) k++;
    if (a[i] !== b[k]) transpositions++;
    k++;
  }
  const jaro = (matches / a.length + matches / b.length + (matches - transpositions / 2) / matches) / 3;
  let prefix = 0;
  while (prefix < 4 && a[prefix] === b[prefix]) prefix++;
  return jaro + prefix * 0.1 * (1 - jaro);
}

// Any word order; a single initial ("K.") matches a word with that letter.
export function nameSimilarity(a: string, b: string): number {
  const ta = normaliseName(a);
  const tb = normaliseName(b);
  if (!ta.length || !tb.length) return 0;
  const best = (x: string, ys: string[]) =>
    Math.max(...ys.map((y) => (x.length === 1 || y.length === 1 ? (x[0] === y[0] ? 0.95 : 0) : jaroWinkler(x, y))));
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  const score = short.reduce((sum, w) => sum + best(w, long), 0) / short.length;
  return Math.round(score * 1000) / 1000;
}

// Flags two records that may be one family. It never decides: a person does.
export function compareFamilies(a: FamilyDetails, b: FamilyDetails): DuplicateMatch | null {
  const reasons: DuplicateReason[] = [];
  const pa = normalisePhone(a.phone);
  const pb = normalisePhone(b.phone);
  const samePhone = pa !== null && pa === pb;
  const sameWard = a.ward === b.ward;
  const sameTole = sameWard && normaliseTole(a.tole) === normaliseTole(b.tole);
  const sameSize = a.size === b.size;
  const nameScore = nameSimilarity(a.head, b.head);
  const similarName = nameScore >= NAME_SIMILARITY_THRESHOLD;

  if (samePhone) reasons.push("same_phone");
  if (sameWard) reasons.push("same_ward");
  if (sameTole) reasons.push("same_tole");
  if (sameSize) reasons.push("same_size");
  if (similarName) reasons.push("similar_name");

  const flagged = samePhone || (sameWard && similarName && (sameTole || sameSize));
  return flagged ? { reasons, nameScore } : null;
}
