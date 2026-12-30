import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { formatBs, formatDate, formatDigits, formatNumber, formatTime, translate, type Lang, type MessageKey } from "./text";

export { formatBs, formatDate, formatDigits, formatNumber, formatTime, translate, type Lang, type MessageKey } from "./text";
export { replySms, smsItems, tokenSms, type SmsItems, type SmsReply } from "./sms";

const STORAGE_KEY = "junkiri.lang";

function readStoredLang(): Lang | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "en" || v === "ne" ? v : null;
  } catch {
    return null;
  }
}

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  toggle: () => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  n: (value: number) => string;
  time: (iso: string) => string;
  date: (iso: string) => string;
  // The same day in Bikram Sambat; empty outside the supported years.
  bs: (iso: string) => string;
  // Both calendars: Bikram Sambat first in Nepali, Gregorian first in English.
  dual: (iso: string) => string;
  // Ids and codes: the reader's digits, never grouped.
  digits: (value: number | string) => string;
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
      date: (iso) => formatDate(lang, iso),
      bs: (iso) => formatBs(lang, iso),
      dual: (iso) => {
        const b = formatBs(lang, iso), d = formatDate(lang, iso);
        return !b ? d : lang === "ne" ? `${b} (${d})` : `${d} (${b})`;
      },
      digits: (v) => formatDigits(lang, v),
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
