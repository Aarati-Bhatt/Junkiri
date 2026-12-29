// ULIDs: sortable IDs created offline on any device. Time and randomness are
// injected so tests and projections stay deterministic.

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export type Random = () => number;

export function ulid(nowMs: number, random: Random): string {
  let time = "";
  let t = nowMs;
  for (let i = 0; i < 10; i++) {
    time = CROCKFORD[t % 32] + time;
    t = Math.floor(t / 32);
  }
  let rand = "";
  for (let i = 0; i < 16; i++) rand += CROCKFORD[Math.floor(random() * 32)];
  return time + rand;
}

// Small seeded generator (mulberry32) for fixtures and tests.
export function seededRandom(seed: number): Random {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Unpredictable randomness for codes a family relies on (tokens). Math.random
// can be predicted from its past outputs; the Web Crypto generator cannot.
export const secureRandom: Random = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 4294967296;
