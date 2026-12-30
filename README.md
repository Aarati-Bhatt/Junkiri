# जुनकिरी · Junkiri

**Disaster response and relief coordination for a palika: one shared relief list after a flood, landslide, earthquake, fire or other disaster, so relief reaches each family once and nobody is missed.**

Team Niti · UDAAN Provincial Hackathon 2026, Sudurpashchim · Challenge CD-04, disaster response and relief coordination.

> **Status (30 Dec 2026):** real apps on a real backend. **Junkiri Volunteer** (`/volunteer/`, installable, works with no signal, PIN lock), **Junkiri Palika** (`/palika/`, sign-in and roles), a quiet **public information page** (`/`, counts only), and an API with a Postgres event log and role-scoped sync. SMS out and in: token messages and `JK <code>` / `JK MISSED` replies, through a built-in simulator by default or Sparrow SMS, plus ward messages. Paper tokens carry a QR that the volunteer app scans offline. A printable situation report (counts only). The **Today** dashboard shows need against response by ward, the last 14 days and what needs attention next. The volunteer app and the palika console **install as two separate apps**. A **response** records the disaster, the wards and its official source, linked to a verified **BIPAD Portal** incident with its official losses, or to a committee decision or DHM bulletin. Not yet: encrypting the family data stored on phones.
> **All data in this repository is fictional.** Until the data on phones is encrypted, nobody should enter a real person's details.

## Judges, start here

**Live:** [junkiri-help.vercel.app](https://junkiri-help.vercel.app) · demo palika: *Namuna Palika (demo)*, Kailali. Every family in it is fictional.

1. **Public page** ([`/`](https://junkiri-help.vercel.app)): what anyone can see. Counts only, one light per family, each palika in turn.
2. **Palika console** ([`/palika/`](https://junkiri-help.vercel.app/palika/)): sign in as `admin@namuna-demo.example` (password in our submission form). **Today** shows the response; **Edit** → *BIPAD Portal incident* → **Find on BIPAD** lists real BIPAD incidents for the district (the demo palika can look but not link, to stay fictional). Open **Decisions**, then **Next round** → issue tokens, then **SMS** → *Try as a family*: send `JK` and a token code, or *Message a ward*. **Report** is the printable situation report for the palika chair (internal; counts only).
3. **Volunteer app** ([`/volunteer/`](https://junkiri-help.vercel.app/volunteer/)) on a phone: install it, turn on airplane mode, register a family and hand over a token (type the code, or scan the QR on a paper slip). It syncs when signal returns.

The six-minute walkthrough is [docs/demo-script.md](docs/demo-script.md). The full guide for each role is [docs/user-guide.md](docs/user-guide.md).

Junkiri means *firefly* in Nepali. Every family is one firefly, and its light comes on when relief reaches that family.

**The challenge (CD-04):** *How might we improve disaster response coordination, resource allocation and accountability through timely information sharing?* The brief, its resources (IFRC Janaki and Tikapur case study, the National DRR Strategic Plan 2018–2030, BIPAD, Nepal Red Cross) and what they mean for Junkiri are in [docs/challenge.md](docs/challenge.md).

---

## One list, many people

Junkiri is not one app. Each group of people gets its own surface, built for their device and their job, and all of them work from the same list.

| Who | Surface | Device | What they do |
|---|---|---|---|
| Ward and Red Cross volunteers | [`apps/volunteer`](apps/volunteer) | Cheap Android phone, often with no signal | Register families and hand over relief, offline |
| Ward office (ward chair, ward secretary) | [`apps/palika`](apps/palika), ward view | Laptop or phone | Confirm who in the ward was affected, approve removals, answer "I was missed" reports |
| Palika office (relief focal person, CAO) | [`apps/palika`](apps/palika), palika view | Laptop | Settle duplicates, track stock, plan rounds, issue tokens, enrol devices |
| Red Cross and partner coordinators | [`apps/palika`](apps/palika), partner view | Laptop | Manage their own volunteers, record the stock they bring, see totals |
| Affected families | SMS and paper token, through [`services/api`](services/api) | Any phone, or none | Receive a token, check its status, report being missed |
| District and province authorities | [`apps/authority`](apps/authority) | Laptop | Totals across palikas with no names, and exports for BIPAD (phase 3; Junkiri already reads BIPAD incidents) |
| The public | [`apps/public`](apps/public) | Any browser | Totals by ward, stock in and out, and the rules for who goes first, with no names |

```
  Volunteer phones ──── sync when signal returns ────┐
  (offline, queue of unsent records)                  │
                                                      ▼
  Ward office ───┐                          ┌───────────────────┐
  Palika office ─┼──── office console ─────▶│   services/api    │───▶ apps/public     totals only
  Red Cross ─────┘                          │  one event log,   │───▶ apps/authority  totals only
                                            │  one shared list  │
  Families ◀──── SMS / paper token ─────────┤                   │◀─── inbound SMS: status, "I was missed"
                                            └───────────────────┘
```

Who can see and do what is defined in [docs/ecosystem.md](docs/ecosystem.md). Read it before building any screen.

## How it works

1. **Register:** a volunteer records the family head, ward and tole, family size, damage and needs, even with no signal.
2. **Sync:** when signal returns, the phone's waiting records join the shared list.
3. **Check:** two records that look like one family appear side by side, and a person decides.
4. **Plan:** stock is matched to the list. Families with nothing come first, then those with the most need points.
5. **Token:** each family gets a short code by SMS, or on paper, saying what to collect, where and when.
6. **Hand over:** the volunteer checks the code and the name, gives the goods and marks the token used. This also works offline.
7. **Show:** the office sees which wards are still waiting, and the public page shows the new totals.

Every action is saved as one small record of who did what and when. Each screen rebuilds its list from those records, so offline phones can rejoin without overwriting each other, and every change has a history. See [docs/architecture.md](docs/architecture.md).

## Five promises

These are product rules, enforced in code, not slogans:

1. **It works with no signal.** Records wait on the phone and send themselves later.
2. **People decide, not the app.** The app points out a possible duplicate. It never merges or removes a family on its own.
3. **Nobody disappears quietly.** A family leaves the list only with a reason. The change is recorded and can be undone.
4. **Those with nothing go first.** Families who have received nothing are served before anyone gets a second round.
5. **Counts are public. Names are not.** Names, phone numbers, toles and tokens never appear on a public or authority surface.

## Repository map

```
apps/
  volunteer/    Offline-first PWA for ward and Red Cross volunteers
  palika/       Junkiri Palika: console for ward offices, the palika office and partners
  public/       Public website and live public count
  authority/    District and province dashboard (phase 3)
  web/          One host that serves every surface from one origin
services/
  api/          Sync, auth, public totals, SMS in and out
packages/
  core/         Domain logic: events, projections, duplicates, priority, rounds, tokens
  sync/         On-device storage, outbox and the sync client
  ui/           Design system from Figma: tokens and components
  i18n/         English and Nepali copy, fonts and number formats
docs/
  ecosystem.md     Actors, roles, permissions, who sees what
  architecture.md  Event log, sync, deployment modes, security
  challenge.md     The CD-04 brief, its resources and what they change
  plan.md          The plan to make it real, in phases
  demo-script.md   The six-minute demo for the judges
  user-guide.md    How each role uses Junkiri, step by step
.claude/agents/    Specialist AI agents for this repo
```

Each folder has its own `README.md` (what it is, for whom) and `AGENTS.md` (rules for coding in it).

## Tech stack

| Area | Choice | Why |
|---|---|---|
| Language | TypeScript, strict | One language from phone to server |
| Apps | React 19, Vite 8: one multi-page host (`apps/web`) serving every surface | Agreed by the team. One HTTPS origin for every surface and the API |
| Workspace | npm workspaces | Built into Node, nothing extra to install |
| Offline storage | IndexedDB via Dexie | Large, durable storage on cheap phones |
| PWA | vite-plugin-pwa (Workbox) | Opens with no internet once loaded |
| Text | A small typed i18n in `packages/i18n` | English and Nepali, with fonts switching per language. No extra dependency |
| Styling | CSS Modules and CSS variables generated from the Figma tokens | Bespoke design, no utility-kit look |
| Motion | Almost none, on purpose | Quiet screens: motion only to explain a change. No animation library |
| Server | Node 24, Hono 5 | Small, and the same code runs locally and on Vercel |
| Database | Postgres 18 on Neon (cloud), PGlite (local dev and tests) | One SQL schema everywhere, no Docker |
| Tests | Vitest, fake-indexeddb, and puppeteer-core end-to-end checks in real Chrome (Playwright later) | Proves the "works with no signal" claim |
| SMS | Provider adapter: Android SMS gateway for demos, Sparrow SMS or Aakash SMS later | Low cost first |

## Getting started

```bash
npm install                 # install every workspace
npm run seed:demo           # optional: the fictional "Namuna Palika (demo)"; prints sign-ins and volunteer codes
npm run demo:remove         # optional: remove the demo palikas and their demo accounts again
npm run dev                 # API on :8787 and the apps on :5173, then open:
                            #   /            public information
                            #   /volunteer/  Junkiri Volunteer (enrol with a code)
                            #   /palika/     Junkiri Palika (sign in, or set up a new palika)
npm test                    # unit and API tests (Vitest, real Postgres in PGlite)
npm run typecheck
npm run build               # static build in apps/web/dist
npm run test:volunteer -- <demo password>   # Chrome end to end: enrol, offline, sync, PIN
npm run test:palika -- <demo password>      # Chrome end to end: people, decisions, rounds, revoked phone, roles
npm run test:public -- <demo password>      # Chrome end to end: counts only, and a missed-family report
```

Locally the API uses PGlite in `services/api/.data/` (stop `npm run dev` before re-running the seed). Set `DATABASE_URL` in `services/api/.env.local` to use Neon instead; never commit that file.

**On a real phone:** the offline app and the PIN need HTTPS. Run `npm run dev -- --host` and open the laptop's address through an HTTPS tunnel (for example `cloudflared tunnel --url http://localhost:5173`), or use the Vercel deploy.

Requirements: Node 24 or newer and npm 11 or newer.

### Deploy (Vercel, one project)

Import the **repository root** as one Vercel project. `vercel.json` runs `npm run build:vercel`, which writes the Build Output API folder: the three apps as static files and the API as one Node function at `/api`, all on one HTTPS address.

| Setting | Value |
|---|---|
| Root directory | `./` (the repository root), framework preset **Other** |
| `DATABASE_URL` | The Neon connection string (the same as `services/api/.env.local`) |
| `SETUP_CODE` | A long phrase only your team knows. It is needed once, at `/palika/` → "Setting up a new palika". Without it, setup stays closed |

`npm run build:vercel` also works locally. Run the function against Neon with `node --env-file=services/api/.env.local` to check it before deploying.

## Design

- **Figma:** [Junkiri — Design System & Prototype](https://www.figma.com/design/yyt7wnqUeRzgwLFZS2FM4N). Present the **Website — Home** page to try the interactive prototype (flows "Junkiri — desktop" and "Junkiri — mobile").
- **Rules and components:** [packages/ui/README.md](packages/ui/README.md).
- **Demo script:** [docs/demo-script.md](docs/demo-script.md).
- **Project report:** `Junkiri-project-report.pdf` (kept outside the repo).

## Working with AI agents

- [`AGENTS.md`](AGENTS.md) holds the rules every coding agent must follow (Claude Code, Codex, Cursor). Each folder adds its own.
- [`.claude/agents/`](.claude/agents) holds specialist agents: domain logic, offline sync, UI from Figma, privacy review, Nepali copy review and QA.

## Earlier work and disclosure

The ideas of one record per person, SMS tokens and offline use come from **Bhakari**, an earlier idea by the same team for farmers. Junkiri is a new project, and no Bhakari code is used.

Claude, by Anthropic, helps with research, design, code and drafting the Nepali text. Team Niti chose the challenge and the name, and is responsible for reviewing all work.
