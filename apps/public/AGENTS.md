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
4. **One page, photo-led and interactive.** The number first (over the hero photo, with one light per family and the Junkiri mark, its lantern lit to the share received), then wards, who goes first, stock, "Not on the list?" with the helpline, and the photo credits. No story sections, no stat strips, no parallax.
   - **Motion belongs to the lights.** Lights come on as their section scrolls into view, drift, move away from a pointer, and answer the legend. The mark flies in, follows a pointer (or goes where you tap) inside the lights' area, and carries a sent report away. Nothing else moves, and all of it stops under `prefers-reduced-motion`.
   - **A change between refreshes is news.** When a hand-over shows up between two polls, the big number rolls on, the one light that changed flares, the lantern flares, and a line above the name says how many more families received relief, and in which wards. What counts is decided only by `reliefNews` (`src/news.ts`, tested): rises in `received` in wards whose `families` did not change, never above the palika's own rise. It is never built from `families`, removals or people counts. It never names a family, and it goes after 30 seconds. The palika view is keyed by palika, so switching palika is never news.
   - **Interactions explain, never rank.** Wards open to their status breakdown (`<details>`). "Who goes first" lets a visitor tick needs and see the points, using `pointsFromTable` from `packages/core` and the palika's published table. The UI never adds up points itself.
   - **Never show `PublicWard.people`, `removed` or `removedByCategory`.** They are in the response. The server hides small values, and people counts for wards with fewer than 3 families, but not over time: two polls apart they show what one family added, or why it was removed (privacy review, 29 Dec 2026). They stay off this page until that is decided (open question in docs/ecosystem.md, section 7).
   - **Photos** (`src/photos.tsx`, files in `apps/web/public/photos/`): real floods in Nepal, freely licensed (public domain or CC BY / CC BY-SA), wide shots with no recognisable affected person. Re-encode to WebP with all metadata stripped (the originals carry GPS). Each one is credited in the footer with its licence and source, and the page says they do not show this palika. Keep each phone-size file under about 150 KB and lazy-load all but the hero.
5. **Every count is reachable without hover**, and status is never shown by colour alone (each ward line has its "X of Y").
6. **Respect the banned patterns** in [packages/ui/AGENTS.md](../../packages/ui/AGENTS.md). This site is where generic patterns creep in most easily.
7. **Performance:** small and fast on a slow connection. Self-hosted fonts, no chart or animation library, and one request every 20 seconds. Photos are never added to the volunteer app's offline cache.

## Design source

The quiet layout replaced the Figma story page ("Website — Home", desktop `25:44` and mobile `30:2066`) on 29 Dec 2026, at the team's request. It keeps the Family `18:199` lights and the Masthead `21:90` wordmark. On the same day the wordmark took the firefly illustration as its mark (`Mark` in `packages/ui`), and the page became interactive at the team's request.
