# Volunteer app · स्वयंसेवक एप

The phone app for **ward volunteers and Red Cross volunteers**. They register affected families and hand over relief, often in places with no signal.

**Status:** built at `/volunteer/`: enrol with a one-time code from the palika, a 4-digit PIN, and it opens and works with no signal after the first visit (service worker). A revoked phone wipes itself the next time it opens online, before the PIN pad. Not built yet: encrypting the data on the phone, scanning a QR code.

## Who uses it

- Ward volunteers and Red Cross or partner volunteers, enrolled by the palika admin.
- Each volunteer sees only the families in the wards they are assigned to. See [docs/ecosystem.md](../../docs/ecosystem.md).

## What it does

| Screen | Purpose |
|---|---|
| Enrol | Type the one-time code from the palika office |
| Unlock | 4-digit PIN, works offline. "Use a new code" clears the phone |
| Ward list | Families in the volunteer's wards, with status (nothing yet, token, received). Search by name or tole |
| Register a family | Family head, phone if any, ward and tole, family size, house damage, needs |
| Hand over | Type or scan the token code, check the name, give the goods, mark the token used |
| Sync status | What is waiting to send, the last sync time, and a "Send now" button |
| Notices | "Possible duplicate: the office will decide" and "Token already used: the office will follow up" |
| Settings | Language (English / नेपाली), PIN change, about this device |

## Must-haves

- **Works with no signal:** every screen and every action, after the first load.
- **Light on cheap phones:** a first load under 200 KB of JavaScript gzipped, usable on a 2 GB RAM Android phone with Chrome, and readable in sunlight.
- **Daylight theme:** light, high contrast, no animation, 48 px touch targets.
- **Nothing lost:** records survive app restarts, phone restarts and low battery, and the app shows what is still unsent.
- **Encrypted on the phone:** the local data is locked behind the PIN.

## Built with

React and Vite, `vite-plugin-pwa`, `packages/sync` (Dexie and the outbox), `packages/core`, `packages/ui` in Daylight mode, and `packages/i18n`.

## Run

```bash
npm run dev -w apps/volunteer        # once scaffolded
npm run test:e2e -w apps/volunteer   # includes offline scenarios
```
