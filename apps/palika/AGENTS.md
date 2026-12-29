# AGENTS.md: apps/palika

These rules add to the root [AGENTS.md](../../AGENTS.md).

## Rules

1. **Role and scope come from the server.**
   - The UI may hide what a role cannot do, but every check is enforced in `services/api`.
   - Never filter personal data only on the client.
2. **Decisions are explicit.** Merging duplicates, removing a family and resolving a conflict each need:
   - a person's click on a clearly labelled choice,
   - a reason where the domain asks for one,
   - and an undo.

   Never batch-apply decisions automatically.
3. **Side by side, never guessed.** Possible duplicates are shown as two full records with the matching reasons ("same phone", "same tole", "name spelled differently"). The two choices are "Same family, keep one" and "Two different families".
4. **Shortage before tokens.** The Next round screen must show the shortage, from `packages/core` planning, before the issue button is enabled.
5. **Priority comes from core.** Do not re-sort families in the UI. Show the order and points that `packages/core` returns.
6. **Partner view is minimal.** Partners never receive phones, toles or free-text removal reasons. Assert this in tests against the API response.
7. **Exports with names are audited.**
   - Only the admin can trigger them.
   - Each one creates an event.
   - Each one shows a warning in both languages.
8. **Night theme by default**, with Daylight available for bright rooms. Motion is limited to state transitions of 200 ms or less.

## Tests

- **Unit:** the view helpers.
- **Playwright** for each role, logging in as `ward_officer`, `palika_officer`, `palika_admin` and `partner_coordinator`:
  - what each can see and do;
  - deciding a duplicate (both choices), then undoing it;
  - removing a family with a reason, then restoring it;
  - planning a round with too little stock.
