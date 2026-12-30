// Plain text helpers with no React, so the server can use the same strings
// as the apps (services/api imports "@junkiri/i18n/text").
import { en, type MessageKey } from "./en";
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
export function formatTime(lang: Lang, iso: string): string {
  return new Intl.DateTimeFormat(lang === "ne" ? "ne-NP" : "en-GB", {
    timeZone: "Asia/Kathmandu",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    ...(lang === "ne" ? { numberingSystem: "deva" } : {}),
  }).format(new Date(iso));
}
