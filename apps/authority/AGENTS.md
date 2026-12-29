# AGENTS.md: apps/authority

These rules add to the root [AGENTS.md](../../AGENTS.md).

## Rules

1. **Aggregates only:**
   - Call only `GET /authority/*`.
   - Never request, cache or render per-family data.
   - Apply the small-ward rule from [docs/ecosystem.md](../../docs/ecosystem.md) on the server, never only in the UI.
2. **Read-only.** There are no actions that change relief data.
3. **Charts** follow `packages/ui` chart guidance: one accent for "received", ember for "nothing yet", and labels on the data instead of legends where possible.
4. **Exports** match what the screen shows. Never export more detail than is on screen.

This app is phase 3, so do not start it before the volunteer, office and public apps work end to end.
