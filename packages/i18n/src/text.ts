// Plain text helpers with no React, so the server can use the same strings
// as the apps (services/api imports "@junkiri/i18n/text").
import { en, type MessageKey } from "./en";
import { toBikramSambat } from "./bs";
import { ne } from "./ne";

export type Lang = "en" | "ne";
export type { MessageKey };

const MESSAGES: Record<Lang, Record<MessageKey, string>> = { en, ne };

export function translate(lang: Lang, key: MessageKey, vars?: Record<string, string | number>): string {
  let text = MESSAGES[lang][key] ?? MESSAGES.en[key];
  if (vars) for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{{${k}}}`, String(v));
  return text;
}

export function formatNumber(lang: Lang, n: number): string {
  return lang === "ne" ? new Intl.NumberFormat("ne-NP", { numberingSystem: "deva" }).format(n) : String(n);
}

// Shown in Nepal time (UTC+05:45) whatever the device clock says.
const NE_MONTHS = ["जनवरी", "फेब्रुअरी", "मार्च", "अप्रिल", "मे", "जुन", "जुलाई", "अगस्ट", "सेप्टेम्बर", "अक्टोबर", "नोभेम्बर", "डिसेम्बर"];
const DEVA = "०१२३४५६७८९";

// An id or code written in the reader's digits, with no thousands separator.
export function formatDigits(lang: Lang, value: number | string): string {
  const s = String(value);
  return lang === "ne" ? s.replace(/[0-9]/g, (d) => DEVA[Number(d)]!) : s;
}

// A calendar day, such as a response's start date, in Nepal time. The Nepali
// month names are spelled here: some browsers fall back to "Dec" for ne-NP.
export function formatDate(lang: Lang, iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kathmandu", day: "numeric", month: "numeric", year: "numeric" }).formatToParts(new Date(iso));
  const get = (k: string) => Number(parts.find((p) => p.type === k)?.value ?? 0);
  if (lang === "ne") return `${formatDigits("ne", get("day"))} ${NE_MONTHS[get("month") - 1]} ${formatDigits("ne", get("year"))}`;
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kathmandu", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}

// The same day in Bikram Sambat, as Nepal's offices write it: "11 Poush 2083 BS"
// or "११ पुस २०८३". Empty outside the converter's table (BS 2070 to 2090).
const BS_MONTHS_NE = ["वैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज", "कात्तिक", "मंसिर", "पुस", "माघ", "फागुन", "चैत"];
const BS_MONTHS_EN = ["Baisakh", "Jestha", "Asar", "Shrawan", "Bhadra", "Asoj", "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra"];
export function formatBs(lang: Lang, iso: string): string {
  const d = toBikramSambat(iso);
  if (!d) return "";
  if (lang === "ne") return `${formatDigits("ne", d.day)} ${BS_MONTHS_NE[d.month - 1]} ${formatDigits("ne", d.year)}`;
  return `${d.day} ${BS_MONTHS_EN[d.month - 1]} ${d.year} BS`;
}

export function formatTime(lang: Lang, iso: string): string {
  if (lang === "ne") {
    // Spelled here, as in formatDate: some browsers write "Dec" for ne-NP.
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kathmandu", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
    const get = (k: string) => parts.find((p) => p.type === k)?.value ?? "";
    return `${formatDigits("ne", get("day"))} ${NE_MONTHS[Number(get("month")) - 1]}, ${formatDigits("ne", `${get("hour")}:${get("minute")}`)}`;
  }
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kathmandu", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}
