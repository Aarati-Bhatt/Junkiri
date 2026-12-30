# Junkiri Palika · पालिका

The console for the people who run relief: **ward offices, the palika office, and Red Cross or partner coordinators**. One app with views that change by role.

**Status:** built at `/palika/`: sign-in, first-run setup (with a setup code), and the screens below, each shown only to the roles that may use them. Night theme by default, Daylight for bright rooms.

**On a shared office computer:** the console keeps a copy of the palika's list so it works through power and network cuts. So it shows nothing stored until the session is confirmed (its 12-hour end is checked even offline, then the server when online), signs out after 30 minutes without use, and sign-out in one tab clears every tab.

Not built yet: editing priority points and audited exports. SMS tokens and ward messages send through Sparrow SMS when it is configured, or the built-in simulator in the demo (see `services/api/README.md`).

## Views by role

| Role | Sees | Main jobs |
|---|---|---|
| Ward officer | Their ward, with names | Confirm affected families, settle duplicates in the ward, approve removals, answer "I was missed" reports, follow up tokens used twice |
| Palika officer | All wards, with names | Settle duplicates, record stock, plan rounds, issue tokens (SMS or print), track hand-overs |
| Palika admin | Everything above, plus settings | Enrol devices and users, set priority points, audited exports |
| Partner coordinator | Their organisation's volunteers and stock, plus totals | Record stock they bring, propose volunteers for enrolment, follow their volunteers' activity |

Exact permissions: [docs/ecosystem.md](../../docs/ecosystem.md).

## Screens

| Screen | Purpose |
|---|---|
| Today | One big number (families with nothing yet), decisions waiting, stock left, and each ward as a row of fireflies. Partners see public aggregates only |
| Decisions | One queue: possible duplicates side by side ("keep this one" on each, or "two different families"), with Undo; tokens used twice; "I was missed" reports from the public page, registered on the spot; families to confirm (ward) |
| Families | Search, each family's history, remove with a reason or undo a removal |
| Next round | Families with nothing first, then points. The shortage is shown before the issue button. SMS preview in both languages; printable paper tokens for families without a phone. Each slip has an office stub with the name and a family part without it, and every print is recorded (`token.printed`) |
| Stock | Available, received, handed over, promised; record stock received |
| People | Admin only: add staff and volunteers, one-time enrolment codes, sign a lost phone out, remove access |

## Must-haves

- Every decision a person makes is an event with the actor, time and reason, and it can be undone.
- Names appear only within the reader's scope. The partner view never shows phones or toles.
- Printable paper tokens (A4 sheet, 8 per page) with a QR code and the code in large type.
- English and Nepali throughout.

## Built with

React and Vite, `packages/core` projections, `packages/sync` (online first, with an outage cache), `packages/ui` in Night mode, and `packages/i18n`.

## Run

```bash
npm run dev -w apps/palika           # once scaffolded
```
