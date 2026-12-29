# Public site · सार्वजनिक

The public information page: **where relief has reached, live**, for one palika at a time. Open to anyone, with no login and no names.

**Status:** built at `/`. It reads only `GET /api/public/*` (aggregates from `packages/core`) and refreshes every 20 seconds. Choose a palika in the header, or link to one with `/?palika=<id>`.

## Who it is for

Families who want to see that their ward is counted, neighbours, journalists, donors, neighbouring palikas and hackathon judges.

## What is on the page

| Part | What it shows |
|---|---|
| The number | "**X of Y** families have received relief", how many still have nothing (they go first), and how many have a token to collect |
| By ward | One line per ward: anonymous lights built from counts (received, token, nothing yet) and "X of Y". Above 150 families, each light stands for several |
| Relief stock | Arrived, handed over and left, per item |
| Who goes first | The rule in one sentence, and the points table from `packages/core` |
| Not on the list? | Ward, family head, tole, an optional phone and note. Sent straight to the ward office as a decision for a person. Nothing is kept on the device |
| Palika helpline | A call link, when the palika has a phone number |

## Must-haves

- **No personal data, ever.** Only aggregate endpoints, and no fixture in the bundle. `npm run test:public` checks that no name, tole, phone or code appears on the page or in its storage.
- **Fast and readable on a slow connection:** one small page, self-hosted fonts, and one request every 20 seconds.
- **The "I was missed" form** sends straight to the API and confirms without echoing what was typed. It is never stored in the browser or put in the URL.
- Works by keyboard and tap, in English and Nepali, at 360 px.

## Built with

React and Vite, `packages/ui` in Night mode, `packages/i18n`, and `usePublicPalikas` / `usePublicPalika` from `packages/sync`.

## Run

```bash
npm run dev                          # then open http://localhost:5173/
npm run test:public -- <demo password>
```
