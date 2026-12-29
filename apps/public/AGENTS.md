# AGENTS.md: apps/public

These rules add to the root [AGENTS.md](../../AGENTS.md).

## Rules

1. **Aggregates only.**
   - This app may call only `GET /api/public/*` and `POST /api/public/palikas/:id/missed`, through `usePublicPalikas`, `usePublicPalika` and `api` from `packages/sync`.
   - It must never use any other export of `packages/sync`, and must never render anything family-level except anonymous status lights built from counts.
   - It must never import `@junkiri/core/fixtures`. No family data, real or fictional, ships in its bundle.
2. **Privacy test stays green.** `services/api` has a test asserting that public responses contain no personal fields. If you add a public endpoint or field, extend that test in the same change.
3. **The "I was missed" form:**
   - Post it directly.
   - Never store its contents in localStorage or IndexedDB.
   - Never put its contents in the URL.
   - Clear the fields after a successful send.
4. **One quiet page.** The number first, then wards, stock, who goes first, "Not on the list?" and the helpline. No story sections, no stat strips, no scroll effects. Motion only to explain a change.
5. **Every count is reachable without hover**, and status is never shown by colour alone (each ward line has its "X of Y").
6. **Respect the banned patterns** in [packages/ui/AGENTS.md](../../packages/ui/AGENTS.md). This site is where generic patterns creep in most easily.
7. **Performance:** small and fast on a slow connection. Self-hosted fonts, no chart or animation library, and one request every 20 seconds.

## Design source

The quiet layout replaced the Figma story page ("Website — Home", desktop `25:44` and mobile `30:2066`) on 29 Dec 2026, at the team's request. It keeps the Family `18:199` lights and the Masthead `21:90` wordmark.
