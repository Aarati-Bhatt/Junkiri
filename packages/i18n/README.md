# @junkiri/i18n

English and Nepali for every Junkiri surface: copy, fonts, numbers and dates.

**Status:** about 60 strings exist as Figma variables (collection "Language", modes English / नेपाली). They move here when the code starts.

## Layout

```
src/
  locales/
    en/  common.json  public.json  volunteer.json  office.json  sms.json
    ne/  common.json  public.json  volunteer.json  office.json  sms.json
  format.ts      numbers, dates, Nepal time, Bikram Sambat
  index.ts       i18next setup, shared by all apps
```

- **Keys** mirror the Figma variable names: `copy/hero/headline` becomes `public:hero.headline`.
- **Fonts:** switching language also switches font families and type metrics, through the Language tokens in `packages/ui`.
- **Numbers:** `Intl.NumberFormat('ne-NP', { numberingSystem: 'deva' })` gives Devanagari digits (३७). Each surface decides whether to show Devanagari or Latin digits, and keeps that choice consistent.
- **Dates:** stored in UTC and shown in Nepal time (UTC+05:45). Bikram Sambat display needs a small, well-tested converter (still to be chosen).
- **SMS templates** live in `sms.json` and are checked for length: Nepali uses UCS-2, so at most 2 parts (140 characters).

## Nepali review

No Nepali string is final until a fluent speaker has checked it. Pending strings are listed in [REVIEW.md](REVIEW.md).

Shared terms come from the glossary in the root [AGENTS.md](../../AGENTS.md#9-glossary).
