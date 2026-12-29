# Authority dashboard · निकाय

A read-only dashboard for **district and province authorities**, such as the District Administration Office or the province disaster unit, and for reporting to **NDRRMA / BIPAD**. It shows totals across palikas and never shows names.

**Status:** phase 3. Not designed and not built yet.

## What it shows

- Each palika and ward: families listed, received relief, holding a token, nothing yet, removed (by category).
- Time from registration to first relief, by ward.
- Stock in and out by source organisation.
- Wards with nobody reached yet, highlighted.

## What it does not do

- It holds no names, phones, toles or tokens, and no per-family records at all.
- It makes no decisions. Authorities act through the palika, not through this app.

## Exports

CSV and JSON exports of the aggregates, shaped for BIPAD reporting. The BIPAD integration format is still to be confirmed with the portal team.

## Built with

React and Vite, `packages/ui`, `packages/i18n`, and the `GET /authority/*` endpoints.
