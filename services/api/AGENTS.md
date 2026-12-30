# AGENTS.md: services/api

These rules add to the root [AGENTS.md](../../AGENTS.md).

## Rules

1. **Check scope on every route.**
   - Derive role, palika, wards and organisation from the session, never from the request body.
   - A route without an explicit scope check is a bug.
2. **Idempotent sync:**
   - Store each event ID once, and assign `seq` in arrival order.
   - Re-sending a batch must change nothing.
   - Never trust device clocks for ordering.
3. **Validate every incoming event** against the schemas in `packages/core`:
   - Reject unknown types or fields, with a reason in `rejected`.
   - Never silently drop an event.
4. **Projections come from `packages/core`.** Do not duplicate domain rules in SQL or route handlers.
5. **Public and authority responses are built only from the aggregate projections.**
   - The privacy test calls every `/public/*` and `/authority/*` route with fictional data containing known names, phones, toles and tokens.
   - It asserts that none of those strings appear in any response body.
   - Keep the test passing, and extend it for every new route.
6. **Logs:**
   - Logs are structured JSON with event IDs, types, routes and timings.
   - Never log payloads, names, phones, toles, tokens, PINs or SMS bodies.
7. **SMS:**
   - Rate-limit inbound messages per number.
   - A reply contains only the status of the token that was asked about.
   - A Nepali reply has at most 2 parts (134 UCS-2 characters), and every reply fits Sparrow's 160-character reply limit (`packages/i18n/src/sms.test.ts`).
   - Never store or log a family's inbound text or full number. Demo palikas and `900…` numbers never reach a real provider.
8. **Migrations are additive.** The events table is never altered destructively.
9. **Secrets:**
   - Secrets come from the environment only.
   - Provide `.env.example` with dummy values.

## Tests

- **Unit tests:** routes, with an in-memory SQLite.
- **Sync tests:** idempotent re-send, out-of-order batches, two devices redeeming the same token, and down-sync scoped by role.
- **Privacy tests:** as in rule 5.
- **Authorisation matrix tests:** generated from the tables in [docs/ecosystem.md](../../docs/ecosystem.md), so each role × action pair is checked.
