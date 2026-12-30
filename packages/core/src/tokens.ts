import type { Random } from "./ids";

// Token codes: 5 random characters plus a Luhn mod 31 check character,
// shown as ABC-DEF. No 0 O 1 I L, so codes read clearly on paper and SMS,
// and a mistyped code is caught offline.

export const TOKEN_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const N = TOKEN_ALPHABET.length;

// Weights alternate 1 and 2 from the right. Because 31 is prime, multiplying
// by 1 or 2 mod 31 is a one-to-one map, so every single substitution and
// every swap of two neighbours changes the sum. (Classic Luhn adds the digits
// of the doubled value, which only works for an even alphabet size.)
function luhnSum(chars: string, startFactor: 1 | 2): number {
  let factor = startFactor;
  let sum = 0;
  for (let i = chars.length - 1; i >= 0; i--) {
    sum += (factor * TOKEN_ALPHABET.indexOf(chars[i]!)) % N;
    factor = factor === 2 ? 1 : 2;
  }
  return sum;
}

export function checkCharacter(body: string): string {
  const remainder = luhnSum(body, 2) % N;
  return TOKEN_ALPHABET[(N - remainder) % N]!;
}

export function formatToken(raw: string): string {
  return `${raw.slice(0, 3)}-${raw.slice(3)}`;
}

export function generateToken(random: Random, taken: ReadonlySet<string> = new Set()): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    let body = "";
    for (let i = 0; i < 5; i++) body += TOKEN_ALPHABET[Math.floor(random() * N)];
    const code = formatToken(body + checkCharacter(body));
    if (!taken.has(code)) return code;
  }
  throw new Error("Could not generate a unique token code");
}

export type TokenCheck = { ok: true; code: string } | { ok: false; reason: "length" | "character" | "check" };

// Case-insensitive; spaces and dashes are ignored.
export function parseToken(input: string): TokenCheck {
  const raw = input.toUpperCase().replace(/[\s-]/g, "");
  if (raw.length !== 6) return { ok: false, reason: "length" };
  if ([...raw].some((c) => !TOKEN_ALPHABET.includes(c))) return { ok: false, reason: "character" };
  if (luhnSum(raw, 1) % N !== 0) return { ok: false, reason: "check" };
  return { ok: true, code: formatToken(raw) };
}

// What a printed slip's QR code holds: a short prefix and the code, never a URL
// (token codes must not reach URLs). Alphanumeric only, so the QR stays small
// enough to scan from cheap paper with a cheap camera.
export const TOKEN_QR_PREFIX = "JK1:";

export function tokenQrText(code: string): string {
  return TOKEN_QR_PREFIX + code.replace("-", "");
}

// Reads a scanned QR. null means "not a Junkiri QR at all" (a shop's link,
// a payment code), which the volunteer is told apart from a damaged token.
export function readTokenQr(text: string): TokenCheck | null {
  const raw = text.trim();
  if (raw.toUpperCase().startsWith(TOKEN_QR_PREFIX)) return parseToken(raw.slice(TOKEN_QR_PREFIX.length));
  return null;
}
