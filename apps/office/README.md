# Office console · कार्यालय

The console for the people who run relief: **ward offices, the palika office, and Red Cross or partner coordinators**. One app with views that change by role.

**Status:** built (`/office/`, with `?role=palika`, `ward` or `partner`). Not built yet: logins, printed paper tokens, people and devices, rules editing.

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
| Overview | Each ward as a row of fireflies (received, token, nothing), with wards still waiting called out |
| Decisions | One queue: possible duplicates shown side by side, tokens used twice, proposed removals, "missed" reports |
| Families | Search and filter, with each family's full history |
| Stock | Received (by source), promised to tokens, handed over, remaining |
| Next round | Families with nothing first, then points. The shortage is shown before any token is issued. Issue by SMS or print paper tokens |
| People and devices | Enrol with a QR code, revoke, assign wards (admin) |
| Rules | The priority points table, versioned (admin) |
| History | The event log, filterable, with who did what and when |

## Must-haves

- Every decision a person makes is an event with the actor, time and reason, and it can be undone.
- Names appear only within the reader's scope. The partner view never shows phones or toles.
- Printable paper tokens (A4 sheet, 8 per page) with a QR code and the code in large type.
- English and Nepali throughout.

## Built with

React and Vite, `packages/core` projections, `packages/sync` (online first, with an outage cache), `packages/ui` in Night mode, and `packages/i18n`.

## Run

```bash
npm run dev -w apps/office           # once scaffolded
```
