# API service

The one server behind every Junkiri surface. It accepts events from phones and the office console, keeps the shared event log, serves projections scoped to each role, publishes aggregate totals, and sends and receives SMS.

**Status:** built and tested (Phase 1, 29 Dec). Run locally with `npm run dev:api`, which needs no database install (it uses PGlite). With `DATABASE_URL` set, it uses Postgres (Neon).

## Endpoints (planned)

| Method and path | Who | Purpose |
|---|---|---|
| `POST /enrol` | New device, with a one-time QR code | Turns a phone into a known device |
| `POST /session` | Office users; devices after a PIN | Short-lived, role-scoped session |
| `POST /sync` | Volunteer and office clients | Upload outbox events, download new events in scope ([protocol](../../docs/architecture.md#3-sync)) |
| `GET /palika/*` | Ward, palika, admin and partner roles | Scoped projections: families, decisions, stock, next round, history |
| `POST /palika/*` | Same | Decisions as events: resolve a duplicate, remove, restore, plan a round, issue tokens |
| `GET /public/totals` | Anyone | Ward totals, stock in and out, points rules. Aggregates only |
| `POST /public/missed` | Anyone (a family) | "I was missed" report, which goes to the ward queue |
| `GET /authority/*` | Authority viewers | Aggregates across palikas, plus exports |
| `GET, POST /sms/inbound/:palikaId?key=…` | SMS provider webhook (`SMS_INBOUND_KEY`) | `JK <token>` status reply, `JK MISSED <ward> <name>` report. The plain-text response is the reply |
| `POST /sms/key` | Palika admin | A new webhook address for this palika, shown once |
| `POST /demo/reset` | The demo palika's admin | Demo families, tokens and messages back to the start; accounts stay, demo phones are revoked |
| `GET /sms`, `POST /sms/:id/retry` | Palika admin and officers; ward officers for their wards | Message log and "send again" |
| `POST /sms/try` | Same, demo palikas only | "Try as a family" in the console |
| `GET /bipad/incidents?hazard=` | Palika officer, admin | Verified BIPAD incidents of that hazard in the palika's district, newest first, with aggregate losses. 60 per 10 minutes per palika; 502 if BIPAD is down |
| `GET /bipad/incidents/:id` | Same | One BIPAD incident by number, or 404 |
| `POST /sms/broadcast` | Same; ward officers for their wards | One message to every family in a ward still waiting on an SMS token. 6 an hour per palika |

## Storage

The same event log sits behind two adapters:

- **SQLite** (Node's built-in `node:sqlite`) for laptop and ward-hotspot mode.
- **Postgres** for cloud mode.

Projections are rebuilt from events, and cached tables are an optimisation only.

## SMS providers

`src/sms.ts`. Two providers today:

- **simulator** (the default with the local database, and always for demo palikas): nothing leaves Junkiri. Messages appear in the console's SMS screen, and demo palikas also get "Try as a family". With `DATABASE_URL` set and no `SMS_PROVIDER`, the default is `none`, so a real palika never sees "sent" for a message that went nowhere.
- **sparrow**: Sparrow SMS API v2 (`POST https://api.sparrowsms.com/v2/sms/` with `token`, `from`, `to`, `text`). In Sparrow's dashboard, point the keyword `JK` at the palika's own address: a palika admin makes it in the console (**SMS → Messages from families**). It is shown once and stored hashed, and a new one stops the old. `SMS_INBOUND_KEY` still works as a server-wide key. Sparrow calls it with `GET ?from=&text=` and sends our response (status 200, at most 160 characters) back as the reply.

How it works:

- A `token.issued` event with channel `sms` queues a row in `sms_messages`, in the same transaction as the event. Sending runs right after the sync commits. A failed message can be sent again from the console, up to 3 tries each.
- The queue keeps no phone number: it is read from the event log at send time, and only the last three digits are stored. A family's own message text is never stored, only its kind.
- Demo palikas (ids ending `-demo`) always use the simulator, and a real provider only sends to `96…`, `97…` and `98…` mobiles, so the fictional `900…` numbers never go out.
- Inbound messages are limited to 10 an hour per number and 300 an hour per palika. Over that there is no reply and nothing is stored. All limits (sign-in, enrolment, missed reports, SMS, demo reset) are kept in Postgres (`rate_limits`), so every server instance shares them. Keys hold IPs and phone digits, so they are stored as an HMAC with `RATE_LIMIT_SECRET`. Without it, a random secret is made once and kept in the database: enough against a leaked hash, not against a full database copy, so set the variable in production.
- Demo palikas take no real messages: the webhook refuses them and their admins can't make a key. "Try as a family" is the only way in.
- Wording comes from `packages/i18n` (`tokenSms`, `replySms`), the same builder the console preview uses. Replies are in Nepali when the family writes in Nepali, otherwise in `SMS_LANG`.
- **Ward messages** (`POST /sms/broadcast`, console **SMS → Message a ward**): the officer's own text (10 to 306 characters, or 134 with any Nepali) goes to every family in that ward still waiting on an open SMS token. Recipients come from core's `broadcastAudience` on the server, never from the browser. Each copy is a row with `sent_by` and a shared `broadcast_id`, checked again at send time (a family served or removed meanwhile is skipped), and sent in batches of 50, up to 500.
- **BIPAD** (`src/bipad.ts`): read-only calls to the BIPAD Portal's open API (`https://bipadportal.gov.np/api/v1/`, no key). Only a district id, a hazard id or an incident number is sent, never anything about a family. Replies are narrowed to id, titles, date and loss counts. The district is matched by the palika's district name (English or Nepali). Tests use a fake portal.
- Aakash SMS and an Android gateway are not built.

Known limits, from the privacy review (30 Dec 2026):

- **Sparrow calls the webhook with GET**, so the sender's number, their text and the key travel in the query string and can appear in the host's request logs. This is an accepted exception to the no-personal-data-in-URLs rule, needed for Sparrow. Our own logs record the path only. Before a pilot, turn off or shorten request-log retention for `/api/sms/inbound/*`, and never put a tunnel in front of production.
- A message log row keeps the ward the family had when the token was issued.

## Configuration

Environment variables. See [`.env.example`](.env.example) for dummy values.

| Variable | Meaning |
|---|---|
| `JUNKIRI_MODE` | `hotspot` or `cloud` |
| `DATABASE_URL` | Postgres URL (cloud) or SQLite file path (hotspot) |
| `SESSION_SECRET` | Signs session tokens |
| `PALIKA_ID` | The palika this node serves |
| `SMS_PROVIDER` | `simulator` (default), `sparrow` or `none` |
| `SPARROW_TOKEN`, `SPARROW_FROM` | Sparrow credentials and sender identity, never committed |
| `SMS_INBOUND_KEY` | Secret in the inbound webhook URL. Without it, inbound is closed |
| `SMS_LANG` | `ne` (default) or `en`, for token messages and replies to English texts |
| `RATE_LIMIT_SECRET` | Long random string that keys the rate-limit hashes. Set it in production |
| `SMS_NUMBER` | The number or shortcode families text. Shown on the public page only when real SMS is on, never for demo palikas |

## Run

```bash
npm run dev -w services/api          # once scaffolded
npm test -w services/api
```
