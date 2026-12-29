# AGENTS.md: packages/sync

These rules add to the root [AGENTS.md](../../AGENTS.md). Use the `offline-sync` agent for work here.

## Rules

1. **Local first.** `append()` never waits on the network. Sync runs in the background and is triggered by connectivity changes, app focus and "Send now".
2. **One transaction per event.** Write to `events` and `outbox` together, or not at all.
3. **Remove from the outbox only after the server acknowledges** the event ID in `accepted`. A `rejected` event stays visible to the user, with its reason, and is never silently deleted.
4. **Never reorder or edit stored events.** The device keeps the server `seq` it receives for each event.
5. **Encrypt before storing** whenever the device is enrolled with a PIN.
   - Never write the key, PIN or plaintext personal fields to storage.
   - Never write them to logs.
6. **Connectivity:**
   - Treat `navigator.onLine === false` as offline.
   - Treat `true` as online only after the heartbeat answers.
7. **Shared with core.** Projections on the device are the `packages/core` functions, unchanged. Do not fork domain logic here.
