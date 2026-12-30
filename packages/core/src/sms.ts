import { normalisePhone } from "./normalise";
import type { State, TokenView } from "./projections";
import { parseToken } from "./tokens";

// SMS rules, shared by the server and the office console. Pure: no network,
// no provider. A family texts the palika number:
//   JK ABC-DEF               the status of that token, and nothing else
//   JK MISSED 4 Ram Thapa    a missed family in ward 4, for the ward office to check

export type InboundCommand =
  | { kind: "status"; code: string }
  | { kind: "bad_code" }
  | { kind: "missed"; ward: number; name: string }
  | { kind: "missed_incomplete" }
  | { kind: "help" };

const DEVANAGARI_DIGITS = "०१२३४५६७८९";
const toAsciiDigits = (s: string) => s.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));

// The keyword is optional: people forget it, and the code itself is checked anyway.
const KEYWORD = /^(?:jk|जेके)(?=$|[\s:.,-])[\s:.,-]*/iu;
const MISSED = /^(?:missed|miss|छुटेको|छुट्यो|छुट)(?=$|[\s:.,-])[\s:.,-]*(\d{1,2})?[\s:.,-]*(.*)$/iu;
const HELP = /^(?:help|\?|सहयोग|मद्दत)$/iu;

export function parseInbound(text: string): InboundCommand {
  const clean = toAsciiDigits(text.normalize("NFC")).replace(/\s+/g, " ").trim();
  const rest = clean.replace(KEYWORD, "").trim();
  if (!rest || HELP.test(rest)) return { kind: "help" };
  const missed = rest.match(MISSED);
  if (missed) {
    const ward = Number(missed[1]);
    const name = (missed[2] ?? "").trim().slice(0, 120);
    return ward >= 1 && name ? { kind: "missed", ward, name } : { kind: "missed_incomplete" };
  }
  const code = parseToken(rest);
  if (code.ok) return { kind: "status", code: code.code };
  // Something code-shaped that fails the check character: a typo, not a question.
  return /^[0-9a-z]{3}[\s-]?[0-9a-z]{3}$/i.test(rest) ? { kind: "bad_code" } : { kind: "help" };
}

// Ten digits, without +977. Null when it cannot be a phone number.
export function smsNumber(phone: string | null): string | null {
  const n = normalisePhone(phone);
  return n && n.length === 10 ? n : null;
}

// Nepali mobile numbers start 96, 97 or 98. The fictional demo numbers start
// 900, so they can never reach a real SMS provider.
export function isRealNepaliMobile(n: string): boolean {
  return /^9[678]\d{8}$/.test(n);
}

// Last three digits only, for logs and screens that need to tell messages apart.
export function maskNumber(n: string): string {
  return `•••${n.slice(-3)}`;
}

export type TokenStatus =
  | { kind: "ready"; token: TokenView; ward: number }
  | { kind: "collected"; at: string }
  | { kind: "unknown" };

// What a family may learn about the token they ask about. A removed family's
// token reads as unknown, so a reply never says why someone left the list.
export function tokenStatus(state: State, code: string): TokenStatus {
  const token = state.tokens.get(code);
  const family = token ? state.families.get(token.familyId) : undefined;
  if (!token || !family || family.removal) return { kind: "unknown" };
  if (token.redeemed) return { kind: "collected", at: token.redeemed.at };
  // Replaced by a newer token: only the open one can be collected.
  if (family.openToken !== code) return { kind: "unknown" };
  return { kind: "ready", token, ward: family.details.ward };
}

// Who a ward message reaches: families in that ward still waiting on an open
// token that went by SMS, with a number to send to. The paper-token families
// are counted apart, so the office knows who still needs a visit or a call.
export function broadcastAudience(state: State, ward: number): { familyIds: string[]; paper: number } {
  const familyIds: string[] = [];
  let paper = 0;
  for (const f of state.families.values()) {
    if (f.details.ward !== ward || f.removal || f.mergedInto || !f.openToken) continue;
    const token = state.tokens.get(f.openToken);
    if (!token || token.redeemed) continue;
    if (token.channel === "sms" && smsNumber(f.details.phone)) familyIds.push(f.id);
    else paper += 1;
  }
  return { familyIds, paper };
}

// A ward message may use two SMS parts: 306 GSM characters, or 134 when any
// character needs Unicode (Nepali). Anything outside plain ASCII counts as Unicode.
export const BROADCAST_MIN = 10;
export function broadcastLimit(text: string): number {
  return /[^\x20-\x7E\n]/.test(text) ? 134 : 306;
}
