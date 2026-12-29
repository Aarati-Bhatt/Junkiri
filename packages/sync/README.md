# @junkiri/sync

On-device storage and the sync client. It keeps a local event log and an outbox of unsent events, rebuilds projections on the device, and syncs with `services/api` whenever there is a connection.

**Status:** planned.

## Pieces

| Piece | What it does |
|---|---|
| `store` | Dexie (IndexedDB) tables: `events`, `outbox`, `meta` (cursor, device ID), `cache` (projection snapshots) |
| `crypto` | Encrypts records at rest with AES-GCM. The key is derived from the PIN (PBKDF2, per-device salt) and held in memory only while unlocked |
| `append` | Writes a new event to `events` and `outbox` in one transaction, then returns at once |
| `sync` | Sends the outbox in batches and receives events in scope. Retries with backoff. Idempotent ([protocol](../../docs/architecture.md#3-sync)) |
| `connectivity` | Decides whether the device is online with a lightweight heartbeat to the API, not just `navigator.onLine`, which lies on captive or weak networks |
| `hooks` | React hooks such as `useProjection`, `useOutboxCount` and `useSyncStatus` |

## Must-haves

- **Durable:**
  - Call `navigator.storage.persist()` at enrolment, so the browser does not evict data under storage pressure.
  - Show a warning if persistence is refused.
- **Atomic:** an event is either in both `events` and `outbox`, or in neither.
- **Crash-safe:** closing the app mid-sync loses nothing. The next sync re-sends the unacknowledged events.
- **Small:** no heavy dependencies, because this ships in the volunteer app.

## Tests

The tests use Vitest with `fake-indexeddb`. They cover:
- append while offline;
- sync after reconnecting;
- re-sending an acknowledged batch;
- a server rejection;
- two devices that diverge and then converge;
- the wrong PIN, which must not decrypt;
- app restart mid-sync.

```bash
npm test -w packages/sync
```
