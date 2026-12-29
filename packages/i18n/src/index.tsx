import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { en, type MessageKey } from "./en";
import { ne } from "./ne";

export type Lang = "en" | "ne";
export type { MessageKey };

const MESSAGES: Record<Lang, Record<MessageKey, string>> = { en, ne };
const STORAGE_KEY = "junkiri.lang";

function readStoredLang(): Lang | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "en" || v === "ne" ? v : null;
  } catch {
    return null;
  }
}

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

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  toggle: () => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  n: (value: number) => string;
  time: (iso: string) => string;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children, initial = "en" }: { children: ReactNode; initial?: Lang }) {
  const [lang, setLangState] = useState<Lang>(() => readStoredLang() ?? initial);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      // Private mode: the choice simply isn't remembered.
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  // Other tabs and iframes on the same origin follow a language switch.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && (e.newValue === "en" || e.newValue === "ne")) setLangState(e.newValue);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const value = useMemo<I18n>(
    () => ({
      lang,
      setLang,
      toggle: () => setLang(lang === "en" ? "ne" : "en"),
      t: (key, vars) => translate(lang, key, vars),
      n: (v) => formatNumber(lang, v),
      time: (iso) => formatTime(lang, iso),
    }),
    [lang, setLang],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  return ctx;
}
