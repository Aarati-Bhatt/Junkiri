# AGENTS.md: packages/core

These rules add to the root [AGENTS.md](../../AGENTS.md). Use the `domain-core` agent for work here.

## Rules

1. **Pure and deterministic:**
   - No I/O: no `fetch`, storage, DOM, timers or `console`.
   - No `Date.now()` or `Math.random()` inside logic. Inject a clock and a random source.
   - The same events always give the same projection.
2. **No dependencies on other workspaces.** External dependencies need a strong reason. Allowed: a schema validator and a ULID generator.
3. **Events are data.** Projections never mutate the events they read.
4. **Never decide for a person.**
   - Duplicate detection only produces flags.
   - Conflict detection only produces conflict events.
5. **Privacy at the source.**
   - Aggregate projections (public, authority) take events and return numbers and categories only.
   - Type them so that no personal field can be added by accident: use separate output types, never `Partial<Family>`.
6. **Tests first.**
   - Each rule starts as a failing test, then the code.
   - Use fictional fixtures from `src/fixtures/namuna.ts` (Namuna Palika: 37 families across 5 wards, matching the Figma demo data).
7. **Readable rules.** Write priority, duplicate and round logic so a palika officer could follow it, with constants named after the domain (`POINTS_HOUSE_DESTROYED`).

## Demo data to keep consistent everywhere

The Namuna Palika fixture has 37 families. The ward numbers are as they stand on Day 3, morning:

| Ward | Received | Token | Nothing |
|---|---|---|---|
| 1 | 5 | 0 | 2 |
| 2 | 4 | 1 | 3 |
| 3 | 2 | 1 | 4 |
| 4 | 0 | 0 | 9 |
| 5 | 3 | 1 | 2 |

There are also two duplicate records, Bishnu / Vishnu Chaudhari in Ward 3 and Bishnu Kumari Chaudhary in Ward 4. That makes 39 active records for 37 families. Settling one duplicate leaves 38 records.

Separately, one family in Ward 2 was removed with a reason (category: moved away). It is not one of the 37, and it can be restored.

The rounds:

| Round | Received | Token | Nothing |
|---|---|---|---|
| Office round | 14 | 23 | 0 |
| Hand-over done | 37 | 0 | 0 |
