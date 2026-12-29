# AGENTS.md: apps/public

These rules add to the root [AGENTS.md](../../AGENTS.md).

## Rules

1. **Aggregates only.**
   - This app may call only `GET /public/*` and `POST /public/missed`. In the in-browser demo, the only data it may use is `usePublicTotals()` from `packages/sync`, which returns aggregates.
   - It must never use any other export of `packages/sync`, and must never render anything family-level except anonymous status dots built from counts.
   - The story sections use fictional demo data that is bundled with the app.
2. **Privacy test stays green.** `services/api` has a test asserting that public responses contain no personal fields. If you add a public endpoint or field, extend that test in the same change.
3. **The "I was missed" form:**
   - Post it directly.
   - Never store its contents in localStorage or IndexedDB.
   - Never put its contents in the URL.
   - Clear the fields after a successful send.
4. **Motion:**
   - Use CSS transitions and IntersectionObserver. GSAP is allowed later if a scene needs it.
   - Respect `prefers-reduced-motion`: with reduced motion, show final states with no scroll-jacking.
   - Never animate layout in a way that shifts text being read.
5. **Interactions mirror the Figma prototype:**
   - The relief night rounds, the 463 → 97 → 33 steps, the phone demo, the points builder and the language switch.
   - Hover-only information must also be reachable by tap and keyboard focus.
6. **Respect the banned patterns** in [packages/ui/AGENTS.md](../../packages/ui/AGENTS.md). This site is where generic patterns creep in most easily.
7. **Performance:**
   - Prerender the story pages.
   - Lazy-load GSAP below the hero.
   - Self-host the fonts and subset them for Latin and Devanagari.

## Design source

Figma page "Website — Home": desktop `25:44` and mobile `30:2066`. The components used are Relief night `22:2565`, List over time `23:3504`, Volunteer phone `24:2305`, Family `18:199`, Link `18:114` and Masthead `21:90`.
