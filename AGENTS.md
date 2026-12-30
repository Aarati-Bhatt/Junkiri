# AGENTS.md: rules for AI coding agents

This file is for any AI agent working in this repository (Claude Code, Codex, Cursor and others). Humans should start with [README.md](README.md).

**Junkiri** is one shared relief list for a flood-hit palika in Nepal. Different people (volunteers, ward offices, the palika office, Red Cross, families, authorities and the public) each get their own surface, and all of them work from one event log. Read [docs/ecosystem.md](docs/ecosystem.md) and [docs/architecture.md](docs/architecture.md) before your first change.

Each folder has its own `AGENTS.md`. Read the one for the folder you are changing. It adds to these rules and never relaxes them.

---

## 1. Non-negotiable rules

Breaking any of these is a bug, even when tests pass.

1. **Privacy.**
   - A family's name, phone number, tole and token code must never reach `apps/public`, `apps/authority`, logs, analytics, error reports, URLs, query strings or snapshots of public responses.
   - Public and authority data comes only from aggregate projections in `packages/core`.
   - Every new field is private by default.
2. **Fictional data only.**
   - Fixtures, seeds, demos, screenshots and tests use invented families and places (Namuna Palika, Kailali).
   - Never paste real names, phone numbers or locations, even "for testing".
3. **Offline first.**
   - Every volunteer action must work with no network and must never wait on the server.
   - Writes go to the local event log first, and sync later.
4. **People decide, not the app.**
   - Code may flag a possible duplicate or conflict.
   - Code must never merge, delete or remove a family on its own.
5. **Nobody disappears quietly.**
   - Never hard-delete. A removal is an event that carries a reason, an actor and a time, and it can be reversed.
   - Events are append-only. Never mutate or reorder stored events.
6. **Those with nothing go first.**
   - Priority and round planning live only in `packages/core`.
   - UI code never re-sorts or re-ranks families with its own logic.
7. **Bilingual by default.**
   - Every user-facing string goes through `packages/i18n` in both English (`en`) and Nepali (`ne`). No hard-coded UI text.
   - If you write or change Nepali text, add the key to `packages/i18n/REVIEW.md` so a fluent speaker checks it. Never present unreviewed Nepali as final.
8. **Design system only.**
   - Use the tokens and components from `packages/ui`, never raw hex values or ad-hoc components.
   - Respect the banned patterns in [packages/ui/AGENTS.md](packages/ui/AGENTS.md).

## 2. Repository map

| Path | What | Read before changing |
|---|---|---|
| `apps/volunteer` | Offline PWA for volunteers | `apps/volunteer/AGENTS.md` |
| `apps/palika` | Console for ward, palika and partner staff | `apps/palika/AGENTS.md` |
| `apps/public` | Public website and live public count | `apps/public/AGENTS.md` |
| `apps/authority` | District and province dashboard (phase 3) | `apps/authority/AGENTS.md` |
| `apps/web` | Vite host. Serves every surface from one origin (`/`, `/volunteer/`, `/palika/`) | this file |
| `services/api` | Sync, auth, public totals, SMS | `services/api/AGENTS.md` |
| `packages/core` | Domain logic, pure TypeScript | `packages/core/AGENTS.md` |
| `packages/sync` | On-device store, outbox, sync client | `packages/sync/AGENTS.md` |
| `packages/ui` | Tokens and components from Figma | `packages/ui/AGENTS.md` |
| `packages/i18n` | English and Nepali copy | `packages/i18n/AGENTS.md` |

Dependency direction: `apps/*` → `packages/ui`, `packages/i18n`, `packages/sync` → `packages/core`. `services/api` → `packages/core`, plus the React-free `@junkiri/i18n/text` and `@junkiri/i18n/sms` entries for SMS wording. **`packages/core` imports nothing from the other workspaces**, and nothing imports from `apps/*`.

## 3. Commands

```bash
npm install
npm run seed:demo    # fictional demo palika in the local database (stop dev first)
npm run demo:remove  # remove the demo palikas and demo accounts again (stop dev first)
npm run dev          # API (:8787) and every app (:5173) together
npm run typecheck    # TypeScript 7, whole repo
npm test             # Vitest, all workspaces (API tests use a real Postgres in PGlite)
npm run build        # static build
npm run test:volunteer -- <demo password>   # Chrome end to end, volunteer app (needs dev + seed)
npm run test:palika -- <demo password>      # Chrome end to end, palika console and phone (needs dev + seed; resets the demo first, so it can run again)
npm run test:public -- <demo password>      # Chrome end to end, public page and a missed-family report (needs dev + seed)
```

Lint and Playwright are not set up yet (deadline scope); the two Chrome checks use puppeteer-core. Update this section in the same change if commands change.

Run `typecheck` and the tests for every workspace you touched before you say a change is done. Report failures as they are, with the output.

## 4. Conventions

- **TypeScript:** `strict` on. No `any`; use `unknown` and narrow. Named exports only. No default exports, except where a tool requires one, such as `vite.config.ts`.
- **Files:** `kebab-case.ts` for modules, `PascalCase.tsx` for React components, tests next to the code as `*.test.ts(x)`.
- **IDs:** ULIDs (sortable, generated offline). Never use auto-increment IDs from the server.
- **Time:** store ISO 8601 in UTC. Display in Nepal time (`Asia/Kathmandu`, UTC+05:45). Dates can be shown in Bikram Sambat through `packages/i18n`.
- **Numbers:** format through `packages/i18n` so Nepali can use Devanagari digits (`ne-NP`, numbering system `deva`).
- **Styling:** CSS Modules plus CSS variables from `packages/ui/tokens`. No inline colour values and no global CSS beyond the reset and tokens.
- **State:**
  - Domain state comes from projections.
  - React state is only for view concerns: open panels and form drafts.
- **Errors:**
  - Tell the user what happened and what to do next, in both languages.
  - Never show stack traces in the UI.
  - Never log personal data.
- **Dependencies:**
  - Add one only when it clearly earns its weight, especially in `apps/volunteer`, which must stay light on cheap phones.
  - Pin exact versions.
  - Explain any new dependency in the PR description.
- **Comments:** explain *why*, not *what*. Keep them short.

## 5. Tests and definition of done

A change is done when:

- [ ] Typecheck, lint and tests pass for every touched workspace.
- [ ] Domain logic in `packages/core` has unit tests, including edge cases: two offline phones, duplicate spellings in English and Nepali, a token used twice, and stock too low.
- [ ] Volunteer flows that change behaviour have a Playwright test that runs **offline**.
- [ ] Any change to a public or authority surface keeps the privacy test green. That test asserts that responses contain no personal fields.
- [ ] Screens render in **both** English and Nepali without clipped or overflowing text.
- [ ] Interactive elements work by keyboard, have visible focus, and meet WCAG AA contrast. Status is never shown by colour alone.
- [ ] Docs (`README.md` or `AGENTS.md`) are updated if behaviour, commands or structure changed.

## 6. Designs

- Figma file key: `yyt7wnqUeRzgwLFZS2FM4N` ([open](https://www.figma.com/design/yyt7wnqUeRzgwLFZS2FM4N)).
- To build UI from Figma, use the Figma MCP tools through the `figma-design-to-code` skill (`get_design_context` on the node), then adapt the result to `packages/ui` tokens and components. Never paste generated code as is.
- Component and node map: [packages/ui/README.md](packages/ui/README.md).

## 7. Git

- Branch from `main`: `feat/<area>-<short-name>`, `fix/...`, `docs/...`.
- Commit messages: Conventional Commits (`feat(core): flag duplicate families across scripts`).
- One logical change per commit. Never commit `.env`, databases or real data.
- Agents commit or push only when a human asks.

### Worklog (required)

After every finished step, append a short entry to [WORKLOG.md](WORKLOG.md), newest at the bottom, using this format:

```
### <date, time> · <step name>
- **What:** what changed or was added
- **Why:** the reason
- **How:** the method, in one or two lines
- **Tools:** libraries, commands or services used
```

Note anything skipped, cut or still broken. Keep each entry to a few lines.

## 8. Specialist agents

Claude Code agents live in `.claude/agents/`. Use them for focused work:

| Agent | Use for |
|---|---|
| `domain-core` | Events, projections, duplicate matching, priority, rounds and tokens in `packages/core` |
| `offline-sync` | On-device storage, outbox, sync protocol, conflict handling, the API sync endpoint |
| `ui-builder` | Building screens and components from Figma into `packages/ui` and the apps |
| `privacy-guard` | Reviewing any change that touches personal data, public or authority surfaces, logs or SMS |
| `nepali-reviewer` | Reviewing Nepali copy for grammar, terms and fit, before a fluent speaker signs off |
| `qa-tester` | Writing and running Vitest and Playwright tests, especially offline and conflict scenarios |

## 9. Glossary

| English | Nepali | Meaning here |
|---|---|---|
| Palika | पालिका | Municipality or rural municipality, the unit that runs relief |
| Ward | वडा | Subdivision of a palika, with its own office |
| Tole | टोल | Neighbourhood within a ward |
| Family head | घरमूली | The person a family is registered under |
| Relief | राहत | Goods given to affected families |
| Round | चरण | One planned distribution of relief |
| Token | टोकन | Short code that says what a family collects, where and when |
| Volunteer | स्वयंसेवक | Ward or Red Cross volunteer using the phone app |
| Possible duplicate | दोहोरिएको हुनसक्ने | Two records that may be one family. A person decides |
| Priority points | प्राथमिकता अङ्क | Need-based points that order families who have nothing yet |
| BIPAD | बिपद पोर्टल | The government's disaster information portal |
