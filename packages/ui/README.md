# @junkiri/ui

The Junkiri design system in code: tokens generated from the Figma variables, and React components that match the Figma components.

**Status:** designed in Figma, not built yet.

**Figma:** [Junkiri — Design System & Prototype](https://www.figma.com/design/yyt7wnqUeRzgwLFZS2FM4N), file key `yyt7wnqUeRzgwLFZS2FM4N`.

## The five rules

1. **The data is the interface.** Every element on screen is a family, a ward or a count. No decorative UI chrome.
2. **Light means relief.**
   - Only "received" glows. Firefly yellow is never used for headlines, buttons or decoration.
   - A link's ring lights up on hover. That is the whole button language.
3. **Show, don't list.** Each promise appears where it is demonstrated, not in a numbered list.
4. **Field-guide annotations.**
   - Small, precise labels with hairline rules.
   - Nepali and English as equals.
5. **Nothing is rounded except fireflies** and the phone device frame.

## Tokens

Figma variable collections become CSS variables. The Figma *code syntax* is already set, for example `var(--color-bg-canvas)`.

| Collection | Modes | Becomes |
|---|---|---|
| Primitives | Value | `--forest-900`, `--firefly-500`, … (raw palette; never used directly in components) |
| Theme | **Night** (default), **Daylight** (volunteer app, Promises band) | `--color-bg-*`, `--color-text-*`, `--color-border-*`, `--color-status-*` |
| Spacing | Value | `--space-4` … `--space-160`, `--radius-*` |
| Language | English, नेपाली | `--font-display`, `--font-body`, type metrics. The copy itself goes to `packages/i18n` |

Switch theme with `data-theme="night|daylight"` and language with `lang="en|ne"` on any container.

## Typography

| Use | English | Nepali |
|---|---|---|
| Display | Gloock | Rozha One |
| UI and body | Anek Latin | Anek Devanagari |
| Codes and data | IBM Plex Mono | IBM Plex Mono |

Self-host the fonts and subset them (Latin and Devanagari). Nepali needs more line height than English, and the Language tokens carry those metrics.

## Components (Figma → React)

| Figma component | Node | React | Notes |
|---|---|---|---|
| Firefly | `4:26` | `<Firefly status size />` | Statuses: received (glows), token, nothing, removed, unlit (UI ring). Sizes: S, M, L |
| Link | `18:114` | `<Link size>` | The only action style: a ring that lights up on hover or focus, plus a hairline rule |
| Family | `18:199` | `<Family status ward />` | A firefly with a bilingual specimen label on hover, focus or tap. Never a name |
| Wordmark | `5:12` | `<Wordmark />` | The mark, जुनकिरी, and "Junkiri" |
| Mark | (from `Illustration.png`) | `<Mark size lit flutter title />` | The firefly illustration as a vector in the `--mark-*` tokens (body, edge, limb, wing, vein, eye, lantern, lantern core; both themes). `lit` (0 to 1) is how much of the lantern glows, and when it rises after the first render the lantern flares once. `flutter` beats the wings. Decorative unless given a `title`. Static copy for favicons and print: `apps/web/public/icons/junkiri.svg`. The PNG app icons in that folder are rendered from it |
| Icon | (none) | `<Icon name size />` | Line icons. `food`, `tarp` and `hygiene` draw the relief items on the stock lines |
| Masthead | `21:90` | `<Masthead />` | Plain-text navigation plus the language word (नेपाली / English) |
| Relief night | `22:2565` | `<ReliefNight round />` | Public hero: 37 families across 5 wards and 3 rounds |
| List over time | `23:3504` | `<ListOverTime step />` | Bajhang 463 → 97 → 33 |
| Volunteer phone | `24:2305` | (public demo only) | Its screens are the reference for `apps/volunteer` |

Full pages: the **Website — Home** page, at desktop `25:44` and mobile `30:2066`.

## Motion

- Public site only. The volunteer app has none, and the office has state transitions of 200 ms or less.
- Easing: `cubic-bezier(0.16, 1, 0.3, 1)` for reveals. Rounds and steps use 0.8–0.9 s ease-in-out.
- `prefers-reduced-motion: reduce` means no motion at all: show the final states.

## Accessibility

- WCAG AA contrast in both themes.
- Status is never shown by colour alone: every firefly status has a distinct shape (filled, filled with glow, ring, struck-through ring) plus text.
- Visible focus on everything that can be clicked.
- Touch targets are 44 px minimum, and 48 px in the volunteer app.
