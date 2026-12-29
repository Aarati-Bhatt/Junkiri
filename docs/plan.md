# Junkiri: the plan to make it real

Written 29 Dec 2026, 19:10 Nepal time. **Deadline: 30 Dec 2026, 11:59 PM.**
Progress is logged step by step in [WORKLOG.md](../WORKLOG.md).

## 1. What changes

| Now (demo) | After this plan (real) |
|---|---|
| Everything runs inside one browser, with fake data built in | **A real server and a Postgres database.** Phones and laptops sync over the internet |
| Anyone can be anyone (a role picker) | **Real accounts and roles:** palika admin, palika officer, ward officer, partner, volunteer |
| One web host with a `/demo/` page | **Three separate apps:** Junkiri Palika (`/palika`), Junkiri Volunteer (`/volunteer`, installable), Public information (`/`) |
| "Offline" is a switch | **Real offline:** the volunteer app opens and works with no network after the first visit, and syncs by itself when signal returns |
| A long story page with many sections | **A clean public information page:** live status, stock, rules, report a missing family, contact |
| Lots of explanatory text on every screen | **Quiet screens:** one job per screen, short words, big numbers |
| Fictional families built into the app | **No built-in data.** The palika starts empty. A separate, optional demo seed for judging only (see 8.2) |

## 2. Architecture

```
 Junkiri Volunteer (PWA)        Junkiri Palika (web)         Public information (web)
 phone, works offline           laptop or phone              anyone, no login
 local event log + outbox       role-based console           live totals only
        │  POST /api/sync              │  POST /api/sync             │  GET /api/public/...
        └──────────────┬───────────────┘                             │
                       ▼                                             ▼
              ┌──────────────────────────────────────────────────────────┐
              │ API: services/api (Hono, TypeScript)                     │
              │  • auth: email + password (office), enrolment code (phones)│
              │  • sync: validates every event, checks role and ward,    │
              │    stores it once, returns what this user may see        │
              │  • public: aggregates only (packages/core privacy rules) │
              └──────────────────────────────┬───────────────────────────┘
                                             ▼
                               Postgres (Neon, Singapore region)
                               events · users · devices · sessions · palikas
```

- **One domain** (Vercel), so all three apps share HTTPS. Phones need HTTPS for offline mode and encryption.
- **The rules stay in `packages/core`.** The server and the apps run the same duplicate, priority and privacy code, which is already tested.
- **Sync:** each device keeps its own log and an outbox.
  - When online, it sends the outbox and pulls new events every few seconds, as soon as signal returns, and when the app comes back into view.
  - The server keeps each event ID once and orders events by arrival. Re-sending is always safe.
- **The server never trusts the client** about who acted. The actor, role and ward scope come from the session token, not from the event.

### Stack

| Part | Choice | Why |
|---|---|---|
| API | Hono 5 on Node 24 | Tiny and fast. The same code runs locally and on Vercel |
| Database | Postgres 18 on Neon (project `junkiri`, already created, empty) | Free tier, in the Singapore region near Nepal, already connected |
| DB driver | `@neondatabase/serverless` in the cloud, PGlite (Postgres in WebAssembly) for local dev and tests | No Docker needed. The same SQL everywhere |
| Validation | zod 4 schemas in `packages/core` | Every event is checked on the server before it is stored |
| Passwords and tokens | `node:crypto` (scrypt, random tokens stored as SHA-256 hashes) | No extra dependency. Tokens can be revoked |
| Offline app shell | `vite-plugin-pwa` (Workbox) | Installable volunteer app that opens with no network |
| Hosting | Vercel (static apps plus one API function) | Free HTTPS, a preview URL for every deploy, and the CLI is already installed |

## 3. Roles

| Role | Signs in with | Sees | Can |
|---|---|---|---|
| Palika admin | Email and password | Everything in the palika | Set up the palika and its wards. Add people. Enrol and revoke phones. Set points. Everything an officer can do |
| Palika officer | Email and password | All wards, with names | Settle duplicates, record stock, plan rounds, issue tokens, remove or restore with a reason |
| Ward officer | Email and password | Their ward, with names | Confirm families, settle duplicates, remove or restore, answer "missed" reports, in their ward |
| Partner (e.g. Red Cross) | Email and password | Totals and their own stock, **no names** | Record the stock they bring |
| Volunteer | Phone enrolled with a one-time code, then a PIN | Families in their wards | Register families, hand over relief. Works offline |
| Public | Nothing | Totals, stock, rules | Report a family that was missed |

The details are in [ecosystem.md](ecosystem.md). The server enforces all of this, and the UI only hides what a role cannot do.

## 4. The three apps

### Junkiri Volunteer (`/volunteer`), a phone app (PWA)
1. **Enrol:** type or scan the code from the palika admin.
2. **Set a PIN** (4 digits).
3. **Home:**
   - a big sync status (✓ sent / 2 waiting);
   - two big buttons: **Register** and **Hand over**;
   - the ward list below.
4. **Register:**
   - essentials first: name, phone, ward, tole, people, house;
   - "More" for needs and family make-up;
   - a consent tick.
5. **Hand over:** code → name check → confirm.

It uses the light theme only. Big touch targets, no animation, Nepali or English, installable to the home screen.

### Junkiri Palika (`/palika`), the office console
- **First run:** "Set up your palika" (name, number of wards, admin account), protected by a setup code.
- **Sign in**, then the navigation shows only what the role allows:
  - **Today:** wards waiting, decisions waiting, stock left;
  - **Decisions:** duplicates side by side, tokens used twice, missed reports, families to confirm;
  - **Families:** search, history, remove or restore with a reason;
  - **Next round:** priority order, the shortage, issue tokens, print paper tokens;
  - **Stock**;
  - **People:** add staff, add volunteers, enrolment codes, revoke phones (admin only);
  - **Settings:** wards, points (admin only).

### Public information (`/`)
One quiet page per palika:
- "**X of Y** families have received relief", live;
- one line per ward (fireflies plus a count);
- stock in and out;
- how the order is decided (the points table);
- "**Not on the list?**" A short form that goes to the ward office;
- contacts, and when the page was last updated.

The story sections (Bajhang, the phone demo, and so on) move to the pitch deck. They are not part of the product.

## 5. Design clean-up rules (on top of [packages/ui](../packages/ui/AGENTS.md))

1. **One job per screen.** If a screen needs an explanation paragraph, the screen is wrong.
2. **Short words.** Labels of 1–3 words, and no sentence where a number will do.
3. **Numbers big, text small.** At most one display size, one body size and one small size per view.
4. **Space instead of lines.** Use fewer borders. Group with whitespace.
5. **Icons for actions,** using simple line icons (inline SVG, no emoji), always with a word beside them.
6. **Motion only to explain a change,** such as a firefly lighting up. Nothing decorative.

## 6. Phases

Each phase ends with tests passing, a WORKLOG entry, and a short check-in with you.

| # | Phase | When (Nepal time) | Done when |
|---|---|---|---|
| 0 | Plan, decisions, setup | 29 Dec, 19:10–19:40 | This plan is agreed, and accounts are ready (section 7) |
| 1 | **Backend:** database schema, auth, sync API, public API, tests | 29 Dec, 19:40–23:00 | API tests pass on PGlite. Tables are created in Neon |
| 2 | **Real sync engine:** HTTP sync client, sessions, background sync | 30 Dec, 07:00–09:00 | Two devices plus a server sync through the real API in tests |
| 3 | **Volunteer app:** rebuilt, clean, with enrolment, PIN and real offline (PWA) | 30 Dec, 09:00–12:00 | It works in airplane mode on a real phone |
| 4 | **Palika console:** rebuilt, with setup, sign-in, roles, people, decisions, round, stock | 30 Dec, 12:00–16:00 | Each role sees and does only what it should (tested) |
| 5 | **Public information page** | 30 Dec, 16:00–18:00 | Live totals and the "missed" form work. No personal data, enforced by a test |
| 6 | **Go live and test on real phones,** then fix, then submission material | 30 Dec, 18:00–23:00 | The production URL works on your phone. Report, README and demo script updated |

**Cut order if we fall behind**, cutting from the bottom:
1. PIN encryption of local data (keep the PIN lock).
2. Printed paper tokens.
3. Points editing in settings.
4. The partner role.

Never cut: sync, roles, offline, or the public privacy test.

## 7. What you need to do

### Now (about 10 minutes)
1. **Log in to Vercel.** Type `! vercel login` here and finish it in the browser. Your saved Vercel token has expired.
2. **Say yes** to these three things:
   - **(a)** I use your empty Neon project `junkiri` for the database.
   - **(b)** I create a **private** GitHub repo `Niteshh-DeV/junkiri` and commit the work so far.
   - **(c)** I remove the in-browser demo and the built-in fake data once the real system replaces them (Phase 2–5).
3. **Choose about demo data for the judges** (see 8.2).

### Tomorrow morning
4. Keep **an Android phone** ready, plus an iPhone if anyone on the team has one, with Chrome or Safari up to date and mobile data on. We test the volunteer app on it in Phase 3.
5. Ask **a teammate who writes Nepali well** to go through `packages/i18n/REVIEW.md`. It takes about 30 minutes, any time before 18:00.

### Before submitting
6. Decide who presents, and rehearse the demo script once (I will write it in Phase 6).
7. Tell me what the submission needs: a link, a video, the report PDF, or slides.

## 8. Things you didn't mention but that matter

1. **Privacy law.** Nepal's Individual Privacy Act, 2075 (2018) expects consent and a clear purpose when personal data is collected. The plan adds:
   - a consent tick at registration;
   - "used only for flood relief by the palika";
   - no names on any public page.

   **Do not enter real families' details** until a palika has agreed to a pilot. Doing so would also break the booklet's rule to "use fictional or anonymized beneficiary data".
2. **Demo data for judging.** The product will have no built-in data. For judging, there are two choices:
   - **(a)** You register a few families live in front of them. This is the most convincing, and takes about a minute.
   - **(b)** I add a one-command seed, `npm run seed:demo`, that creates a separate palika clearly named "Namuna (demo)" with fictional families. It is never part of the real palika.

   **My recommendation: do both**, so there is a backup if live typing goes wrong.
3. **SMS** costs money, and needs a provider account (Sparrow SMS or Aakash SMS) or a spare Android phone with a SIM working as a gateway.
   - For tomorrow: **show the SMS preview plus printed paper tokens.**
   - Real SMS comes after the hackathon.
4. **The first visit needs internet.** A volunteer must open the app once while online, to install it and enrol. After that it works offline.
5. **Lost phones:** the admin can revoke a phone, and its token stops working at once.
6. **Backups:** Neon's free tier keeps 6 hours of history. A palika pilot would need a paid plan or nightly exports.
7. **Free tiers.**
   - Vercel Hobby is for non-commercial use, which is fine for a hackathon.
   - The Neon free plan allows 0.5 GB, which is enough for thousands of families.
8. **Ownership:**
   - The palika owns its data, and the export button (Phase 4) makes that real.
   - Pick a licence for the code. MIT is the simplest; AGPL keeps future versions open.
9. **Accessibility and literacy:**
   - icons plus words;
   - Nepali by default on the volunteer app (to confirm with you);
   - big numbers;
   - no colour-only status.

## 9. After the hackathon (not now)

Real SMS in and out, encrypted local storage with a key from the PIN, ward-office hotspot mode, the authority dashboard and BIPAD export, KoBo import, pre-monsoon pre-registration, a security review, a pilot with one palika.
