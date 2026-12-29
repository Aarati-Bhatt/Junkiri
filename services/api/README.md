# API service

The one server behind every Junkiri surface. It accepts events from phones and the office console, keeps the shared event log, serves projections scoped to each role, publishes aggregate totals, and sends and receives SMS.

**Status:** built and tested (Phase 1, 29 Dec). Run locally with `npm run dev:api`, which needs no database install (it uses PGlite). With `DATABASE_URL` set, it uses Postgres (Neon).

## Endpoints (planned)

| Method and path | Who | Purpose |
|---|---|---|
| `POST /enrol` | New device, with a one-time QR code | Turns a phone into a known device |
| `POST /session` | Office users; devices after a PIN | Short-lived, role-scoped session |
| `POST /sync` | Volunteer and office clients | Upload outbox events, download new events in scope ([protocol](../../docs/architecture.md#3-sync)) |
| `GET /office/*` | Ward, palika, admin and partner roles | Scoped projections: families, decisions, stock, next round, history |
| `POST /office/*` | Same | Decisions as events: resolve a duplicate, remove, restore, plan a round, issue tokens |
| `GET /public/totals` | Anyone | Ward totals, stock in and out, points rules. Aggregates only |
| `POST /public/missed` | Anyone (a family) | "I was missed" report, which goes to the ward queue |
| `GET /authority/*` | Authority viewers | Aggregates across palikas, plus exports |
| `POST /sms/inbound` | SMS provider webhook | `JK <token>` status replies, `JK MISSED <ward>` reports |

## Storage

The same event log sits behind two adapters:

- **SQLite** (Node's built-in `node:sqlite`) for laptop and ward-hotspot mode.
- **Postgres** for cloud mode.

Projections are rebuilt from events, and cached tables are an optimisation only.

## SMS providers

An adapter interface with three implementations: an Android phone acting as an SMS gateway (demo and pilot), Sparrow SMS, and Aakash SMS. Message templates come from `packages/i18n`.

## Configuration

Environment variables. An `.env.example` will be added when the service is scaffolded.

| Variable | Meaning |
|---|---|
| `JUNKIRI_MODE` | `hotspot` or `cloud` |
| `DATABASE_URL` | Postgres URL (cloud) or SQLite file path (hotspot) |
| `SESSION_SECRET` | Signs session tokens |
| `PALIKA_ID` | The palika this node serves |
| `SMS_PROVIDER` | `none`, `android-gateway`, `sparrow` or `aakash` |
| `SMS_*` | Provider credentials, never committed |

## Run

```bash
npm run dev -w services/api          # once scaffolded
npm test -w services/api
```
