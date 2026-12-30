# Architecture

Junkiri is built around **one append-only event log**. Phones, the office console and the server all hold events. Every list, total and queue on every screen is a **projection**: a view rebuilt from those events. This is what lets offline phones rejoin without overwriting each other, and it gives every change a history.

```
┌──────────────────────┐     ┌──────────────────────┐
│ apps/volunteer        │     │ apps/palika           │
│  React PWA            │     │  React console        │
│  packages/sync        │     │  packages/sync        │
│  ├ local event log    │     │  (online first,       │
│  ├ outbox (unsent)    │     │   cached for outages) │
│  └ projections        │     │                       │
└──────────┬───────────┘     └──────────┬───────────┘
           │  POST /sync  (batched, idempotent, resumable)
           ▼                            ▼
┌───────────────────────────────────────────────────────┐
│ services/api  (Fastify, Node 24)                       │
│  ├ auth: device enrolment, PIN, role-scoped sessions   │
│  ├ event store: accepts each event once, arrival order │
│  ├ projections: packages/core, scoped per role         │
│  ├ public + authority endpoints: aggregates only       │
│  └ SMS adapter: out (tokens), in (status, "missed")    │
│  storage: SQLite (laptop / hotspot) | Postgres (cloud) │
└───────────┬───────────────────────────┬───────────────┘
            ▼                           ▼
   apps/public (totals)        apps/authority (totals)
```

## 1. Events

Every action is one event. Events are never edited, reordered or deleted.

```ts
interface EventEnvelope<T extends EventType = EventType> {
  id: string;            // ULID, created on the device
  type: T;               // e.g. "family.registered"
  palikaId: string;
  wardId: string | null;
  actor: { userId: string; role: Role; orgId: string | null; deviceId: string };
  occurredAt: string;    // device clock, ISO 8601 UTC
  receivedAt?: string;   // set by the server on arrival
  seq?: number;          // server arrival order, set by the server
  payload: PayloadOf<T>;
}
```

Initial event types are defined in `packages/core`:

| Event | Raised by | Notes |
|---|---|---|
| `family.registered` | Volunteer, ward, palika | Head, phone if any, ward, tole, size, damage, needs |
| `family.updated` | Same | Field-level changes |
| `family.confirmed` | Ward officer | The ward confirms the family was affected |
| *(possible duplicate)* | Derived by projections, not stored | Recomputed from the log on every device. Lists the reasons. Never merges |
| `duplicate.resolved` | Ward or palika officer | `same` (keeps one, links the other) or `different` |
| `family.removal_proposed` | Anyone with access | Has a reason |
| `family.removed` | Ward or palika officer | Reason category and text. Reversible |
| `family.restored` | Ward or palika officer | Undoes a removal |
| `stock.received` | Palika officer, partner | Item, quantity, source organisation |
| `round.planned` | Palika officer | Rules version, allocation, shortage |
| `token.issued` | Palika officer | Family, items, place, time window, channel |
| `token.redeemed` | Volunteer, ward | Offline allowed |
| *(token used twice)* | Derived by projections, not stored | First arrival (lowest `seq`) counts. Later uses go to the office queue |
| `missed.reported` | Family (SMS or form) | Goes to the ward queue |
| `missed.resolved` | Ward or palika officer | Linked to a registration, or closed with a reason |
| `rules.points_changed` | Palika admin | New points table, versioned |
| `user.enrolled`, `device.enrolled`, `device.revoked` | Palika admin | Access control |

## 2. Projections

All of these are pure functions in `packages/core` with the shape `(events) → view`, and each is tested.

- **Family list:** current state of each family, scoped to the reader's role (see [ecosystem.md](ecosystem.md)).
- **Decision queue:** possible duplicates, tokens used twice, proposed removals, "missed" reports.
- **Ward totals:** received, holding a token, nothing yet, removed (by category).
- **Stock ledger:** in, promised to tokens, handed over, remaining.
- **Next round:** eligible families in priority order, with the shortage shown before issuing.
- **Public totals** and **authority totals:** aggregates only, with the small-ward rule applied.

The server computes scoped projections, and devices compute their own from their local events. The same code runs in both places.

## 3. Sync

The client keeps an **outbox** of unsent events and a **cursor** (the last server `seq` it has seen).

```
POST /sync
  request:  { deviceId, cursor, events: EventEnvelope[] }       // outbox, in order
  response: { accepted: string[], rejected: {id, reason}[],
              events: EventEnvelope[], cursor: number }          // what others did, scoped to this user
```

- **Idempotent:** the server stores an event ID once. Re-sending the same batch is safe.
- **Canonical order:** server arrival order (`seq`). Device clocks are kept for display only and never trusted for ordering.
- **Batched and resumable:** at most 200 events per request, gzip, with retry and backoff. Sync starts when the network returns and also when the user taps "Send now".
- **Scoped down-sync:** a device receives only the events its user may see.

### Conflicts

| Situation | Rule |
|---|---|
| Two volunteers register the same family offline | Both are kept. A `duplicate.flagged` event goes to the office. The first record is never blocked |
| One token used on two offline phones | The first to arrive at the server counts. The second becomes `token.redeem_conflict`, and the office follows up and recounts stock |
| Two edits to the same field while offline | The later arrival wins for display, both stay in history, and a conflict is flagged if they differ |
| Stock promised twice | Planning reserves stock when tokens are issued, so the same goods cannot be promised twice |

## 4. Deployment modes

| Mode | Where the API runs | Storage | When |
|---|---|---|---|
| **Demo** | Inside the browser, no server. A *hub* database stands in for the server, and each phone has its own database and a Signal toggle. Tabs on the same origin talk through `BroadcastChannel` | IndexedDB | Hackathon judging, offline demos |
| **Hotspot** | A laptop or Raspberry Pi at the ward office, on local Wi-Fi | SQLite | Mobile towers are down. Phones sync over local Wi-Fi |
| **Cloud** | A small VPS or managed host | Postgres | Normal operation across wards |

A hotspot node later forwards its events to the cloud with the same `/sync` protocol, so both modes share one log.

## 5. Security

- **Enrolment:** the palika admin shows a one-time QR code, and the volunteer's phone scans it to become a known device with a device secret. Revoking a device is an event.
- **Unlock:** a 6-digit PIN unlocks the app offline. Office users log in online.
- **Sessions:** short-lived, role-scoped tokens. Every API route checks role and scope on the server, never only in the UI.
- **At rest on phones:** the local event log is encrypted with AES-GCM (Web Crypto). The key is derived from the PIN with PBKDF2 and a per-device salt. A lost phone shows nothing without the PIN.
- **In transit:** TLS everywhere, including hotspot mode. Browsers only allow service workers and `crypto.subtle` on HTTPS, so the hotspot must serve HTTPS with a certificate the phones trust. The plan is a real certificate for a name such as `ward4.namuna.junkiri.app`, obtained in advance through a DNS challenge, plus a local DNS server on the hotspot that points that name at the laptop. This is an open task and must be tested on real phones before the pilot.
- **Audit:** the event log is the audit log. Exports with names are themselves events.
- **Logging:** structured logs carry event IDs and types, never payloads with personal fields.
- **Data retention:** the palika decides how long records are kept after the response ends (open question). A retention job may anonymise personal fields while keeping the aggregate history.

## 6. SMS

- An adapter interface (`services/api/src/sms.ts`). Built: a simulator (the default, nothing is sent) and Sparrow SMS. Not built: Aakash SMS, an Android gateway.
- Outbound token messages are short. Devanagari text uses UCS-2, which fits 70 characters per message, so stay within 2 parts.
- Outbound: issuing a token with channel `sms` queues one message in the same transaction; it is sent after the sync commits, and the office can send it again.
- Inbound commands (`packages/core/src/sms.ts`): `JK <token>` returns that token's status, and `JK MISSED <ward> <name>` creates a `missed.reported` event with the sender's number. The keyword is optional, and Nepali digits work. Replies never include other families' details, and a removed family's token reads as not found.
- Response: `response.opened/updated/closed/reopened` events (palika-wide, no ward) record the disaster, affected wards and official source. A BIPAD source keeps a snapshot of the incident and its loss counts, read through the API from BIPAD's open API. The public page gets hazard, date, wards, source kind and the BIPAD incident number and date only (`publicTotals.response`): no typed reference, close reason, BIPAD title (it can name a tole) or actor. Demo palikas cannot link a BIPAD incident.
- Today dashboard: core's `dashboard()` gives the response day, the official-versus-listed count, a 14-day trend in Nepal days, per-ward need (need points of families with nothing, longest wait, open and stale tokens) and an attention list. `wardsByNeed` orders wards only; family order stays with `planRound`.
- Install: `/volunteer.webmanifest` and `/palika.webmanifest` with ids and scopes `/volunteer/` and `/palika/`, so they install as two apps; `InstallApp` in `packages/ui` uses `beforeinstallprompt` or shows written steps.
- Ward messages: an officer's text to every family in one ward still waiting on an SMS token (`broadcastAudience` in core decides who). Each copy is logged with who sent it.
- Paper tokens carry a QR holding only `JK1:` and the code (never a URL). The volunteer app reads it with the camera, offline: the phone's own `BarcodeDetector`, or a lazily loaded decoder (`jsqr`, precached) where there is none, such as iPhone Safari. Frames never leave the phone.
- Situation report (`situationReport` in core, the console's **Report** tab): counts only, printable, internal to the palika. Small counts are not hidden, so it is not for the district or the public: those get `publicTotals` and its small-ward rule.
- Sparrow calls the inbound webhook with GET, so the number and text pass through the query string: an accepted exception, see `services/api/README.md`.

## 7. Decisions still open

- Hosting for the cloud mode (a VPS, or a managed Node host with Neon Postgres).
- Whether the hackathon demo runs the API on a laptop (hotspot mode) or fully in the browser.
- Token format: see `packages/core/README.md`. The proposal is 6 characters with a check character and no look-alike letters.
