// Every SMS Junkiri sends, built in one place so the office preview and the
// server send exactly the same words. Nepali SMS is UCS-2: two parts carry
// 2 × 67 = 134 characters, and each message must fit (messages.test.ts).
import { formatNumber, formatTime, translate, type Lang } from "./text";

export interface SmsItems { food: number; tarp: number; hygiene: number }
const ITEMS = ["food", "tarp", "hygiene"] as const;

export function smsItems(lang: Lang, items: SmsItems): string {
  return ITEMS.filter((k) => items[k] > 0)
    .map((k) => `${translate(lang, `sms.item.${k}`)} ${lang === "ne" ? formatNumber(lang, items[k]) : `x${items[k]}`}`)
    .join(", ");
}

const place = (lang: Lang, ward: number) => translate(lang, "office.round.place", { n: formatNumber(lang, ward) });
const window_ = (lang: Lang) => translate(lang, "office.round.window");

// Sent when a token is issued to a family with a phone.
export function tokenSms(lang: Lang, t: { code: string; items: SmsItems; ward: number }): string {
  return translate(lang, "sms.token", { code: t.code, items: smsItems(lang, t.items), place: place(lang, t.ward), window: window_(lang) });
}

export type SmsReply =
  | { kind: "ready"; code: string; items: SmsItems; ward: number }
  | { kind: "collected"; code: string; at: string }
  | { kind: "unknown"; code: string; contact: string }
  | { kind: "bad_code"; contact: string }
  | { kind: "missed_ok"; ward: number }
  | { kind: "missed_incomplete" }
  | { kind: "missed_bad_ward"; wards: number }
  | { kind: "help" };

// Replies to a family's message. Each one speaks only of what was asked.
export function replySms(lang: Lang, r: SmsReply): string {
  switch (r.kind) {
    case "ready": return translate(lang, "sms.reply.ready", { code: r.code, items: smsItems(lang, r.items), place: place(lang, r.ward), window: window_(lang) });
    case "collected": return translate(lang, "sms.reply.collected", { code: r.code, time: formatTime(lang, r.at) });
    case "unknown": return translate(lang, r.contact ? "sms.reply.unknown" : "sms.reply.unknownNoContact", { code: r.code, contact: r.contact });
    case "bad_code": return translate(lang, r.contact ? "sms.reply.badCode" : "sms.reply.badCodeNoContact", { contact: r.contact });
    case "missed_ok": return translate(lang, "sms.reply.missedOk", { n: formatNumber(lang, r.ward) });
    case "missed_incomplete": return translate(lang, "sms.reply.missedHow");
    case "missed_bad_ward": return translate(lang, "sms.reply.missedWard", { n: formatNumber(lang, r.wards) });
    case "help": return translate(lang, "sms.reply.help");
  }
}
