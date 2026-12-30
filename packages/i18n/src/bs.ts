// Bikram Sambat dates, the calendar Nepal's offices use.
// The month lengths follow the published Nepali calendar; they were read from
// nepali-date-converter (MIT) and are checked against it in bs.test.ts. The
// table covers BS 2070 to 2090 (April 2013 to April 2034); outside it there is
// no BS date, and callers show only the Gregorian one.

const FIRST_YEAR = 2070;
// 1 Baisakh 2070 was 14 April 2013.
const FIRST_DAY = Date.UTC(2013, 3, 14);
const DAY = 86_400_000;

const MONTH_DAYS: Readonly<Record<number, readonly number[]>> = {
  2070: [31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30],
  2071: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2072: [31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30],
  2073: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31],
  2074: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2075: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2076: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2077: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2078: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
  2085: [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30],
  2086: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2087: [31, 31, 32, 31, 31, 31, 30, 30, 29, 30, 30, 30],
  2088: [30, 31, 32, 32, 30, 31, 30, 30, 29, 30, 30, 30],
  2089: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2090: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
};

export interface BsDate { year: number; month: number; day: number }

// The calendar date in Nepal for an ISO time, or a plain YYYY-MM-DD as it is.
function nepalDay(iso: string): number {
  const ymd = /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? iso
    : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kathmandu", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

export function toBikramSambat(iso: string): BsDate | null {
  let days = Math.round((nepalDay(iso) - FIRST_DAY) / DAY);
  if (!Number.isFinite(days) || days < 0) return null;
  for (let year = FIRST_YEAR; MONTH_DAYS[year]; year++) {
    const months = MONTH_DAYS[year]!;
    for (let m = 0; m < 12; m++) {
      const len = months[m]!;
      if (days < len) return { year, month: m + 1, day: days + 1 };
      days -= len;
    }
  }
  return null;
}
