# Public site · सार्वजनिक

The public face of Junkiri: the story of how it works, and a **live public count** of where relief has reached. Open to anyone, with no login and no names.

**Status:** built (`/`), matching the Figma prototype. The live public count reads aggregates from the in-browser hub.

## Who it is for

Hackathon judges, journalists, donors, neighbouring palikas, and families who want to see that their ward is counted.

## Sections (from the Figma prototype)

| Section | Interaction |
|---|---|
| Hero: the relief night | 37 fireflies in 5 wards. Click a round (Day 3 morning → Office round → Hand-over done) to step the night forward. Hover or tap a firefly to see its ward and status |
| The problem | The Bajhang case. Click 463 → 97 → 33 and watch families leave the list |
| Try it | The volunteer phone demo: register offline, sync, a person settles the duplicate |
| Who goes first | Tick a family's needs and the priority points add up live |
| Public count | Ward rows of fireflies with totals. A removed family shows its reason as a category |
| Closing | All 37 lights on, plus links to the app and the report |
| Language | "नेपाली" in the masthead switches all copy and fonts |

The live public count also has its own page (`/count`), fed by `GET /public/totals`.

## Must-haves

- **No personal data, ever.** The site only calls aggregate endpoints.
- **Fast and readable:**
  - The story pages are prerendered to static HTML.
  - Only the live count fetches data.
  - The site works on slow connections.
- **Motion is a bonus:**
  - GSAP scroll storytelling and Lenis smooth scroll, only when `prefers-reduced-motion` allows.
  - Every interaction also works by keyboard and tap.
- **The "I was missed" form** sends straight to the API and shows a confirmation, with no echo of what was typed. It is never stored in the browser.

## Built with

React and Vite, `packages/ui` in Night mode, `packages/i18n`, CSS transitions and IntersectionObserver. Prerendering is still to do.

## Run

```bash
npm run dev -w apps/public           # once scaffolded
```
