# The Junkiri ecosystem

Junkiri serves several groups of people and authorities. Each group gets its own surface, and every surface reads from and writes to **one event log**. This document says who those people are, what each can do, and what each can see. Every screen, API route and SMS must respect it.

> **The ward decides who was affected.** Junkiri does not decide that, and neither does the palika office. Junkiri keeps the list honest.

## 1. Actors

| Actor | Who in real life | Account | Surface | Scope |
|---|---|---|---|---|
| **Volunteer** | Ward volunteers, Red Cross volunteers, other partner volunteers | Enrolled phone and PIN | `apps/volunteer` | The wards they are assigned to |
| **Ward officer** | Ward chair, ward secretary, ward staff | Login | `apps/palika`, ward view | One ward |
| **Palika officer** | Relief or disaster focal person, palika staff | Login | `apps/palika`, palika view | One palika |
| **Palika admin** | Chief Administrative Officer (CAO) or their delegate, palika IT officer | Login | `apps/palika`, admin settings | One palika, including users and rules |
| **Partner coordinator** | Red Cross district chapter, NGO coordinators | Login | `apps/palika`, partner view | Their own organisation, within a palika |
| **Family** | The affected household | None | SMS, paper token, public form | Their own token only |
| **Authority viewer** | District Administration Office, province disaster unit, NDRRMA / BIPAD | Login | `apps/authority` | District or province, **aggregates only** |
| **Public** | Anyone: journalists, donors, neighbours | None | `apps/public` | **Aggregates only** |

Role names in code: `volunteer`, `ward_officer`, `palika_officer`, `palika_admin`, `partner_coordinator`, `authority_viewer`. Families and the public are never users.

## 2. Who can do what

✓ = allowed, ◐ = allowed within their own scope only, ✗ = not allowed. Every allowed action is an event with the actor recorded.

| Action | Volunteer | Ward officer | Palika officer | Palika admin | Partner coord. | Authority | Public |
|---|---|---|---|---|---|---|---|
| Register a family | ◐ own wards | ◐ own ward | ✓ | ✓ | ✗ | ✗ | ✗ |
| Edit a family's details | ◐ own unsynced records | ◐ own ward | ✓ | ✓ | ✗ | ✗ | ✗ |
| Confirm a family was affected | ✗ | ◐ own ward | ✗ | ✗ | ✗ | ✗ | ✗ |
| Settle a possible duplicate | ✗ | ◐ own ward | ✓ | ✓ | ✗ | ✗ | ✗ |
| Propose a removal | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ |
| Remove a family, with a reason | ✗ | ◐ own ward | ✓ | ✓ | ✗ | ✗ | ✗ |
| Undo a removal | ✗ | ◐ own ward | ✓ | ✓ | ✗ | ✗ | ✗ |
| Record stock received | ✗ | ✗ | ✓ | ✓ | ◐ own org's stock | ✗ | ✗ |
| Plan a round and issue tokens | ✗ | ✗ | ✓ | ✓ | ✗ | ✗ | ✗ |
| Hand over relief (use a token) | ◐ own wards | ◐ own ward | ✓ | ✓ | ✗ | ✗ | ✗ |
| Follow up a token used twice | ✗ | ◐ own ward | ✓ | ✓ | ✗ | ✗ | ✗ |
| Answer an "I was missed" report | ✗ | ◐ own ward | ✓ | ✓ | ✗ | ✗ | ✗ |
| Set priority points | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ |
| Enrol devices and users | ✗ | ✗ | ✗ | ✓ | ◐ propose own volunteers | ✗ | ✗ |
| Export with names (audited) | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ |
| Export aggregates | ✗ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Report "I was missed" | n/a | n/a | n/a | n/a | n/a | n/a | ✓ (as a family) |

## 3. Who can see what

This is the data-visibility contract. A field marked ✗ must not appear in that surface's API responses, not just be hidden in the UI.

| Field | Volunteer app | Ward view | Palika view | Partner view | Authority | Public | Family (SMS) |
|---|---|---|---|---|---|---|---|
| Family head's name | ◐ own wards | ◐ own ward | ✓ | ◐ records their volunteers made | ✗ | ✗ | own only |
| Phone number | ◐ masked, last 3 digits | ◐ own ward | ✓ | ✗ | ✗ | ✗ | own only |
| Tole | ◐ own wards | ◐ own ward | ✓ | ✗ | ✗ | ✗ | ✗ |
| Family size, damage, needs | ◐ own wards | ◐ own ward | ✓ | ◐ as above | aggregated | aggregated | ✗ |
| Priority points of a family | ◐ own wards | ◐ own ward | ✓ | ✗ | ✗ | ✗ | ✗ |
| Token code | only when typed in at hand-over | ◐ own ward | ✓ | ✗ | ✗ | ✗ | own only |
| Status (nothing, token, received, removed) | ◐ own wards | ◐ own ward | ✓ | ◐ as above | aggregated | aggregated | own only |
| Removal reason, free text | ✗ | ◐ own ward | ✓ | ✗ | ✗ | ✗ | ✗ |
| Removal reason, category | ◐ own wards | ◐ own ward | ✓ | ✗ | aggregated | aggregated | ✗ |
| Ward totals | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ |
| Stock in and out | ✗ | ✓ | ✓ | ◐ own org + totals | ✓ | ✓ | ✗ |
| Priority rules (points table) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ |
| Event history (audit) | ✗ | ◐ own ward | ✓ | ✗ | ✗ | ✗ | ✗ |

**Small-ward rule:** the public and authority surfaces never show a count that could identify a family, for example "1 family in Ward 3 removed: moved to relatives". Removal reasons are public only as categories. If a category count in a ward falls below a threshold (default 3), it is merged into "other". People counts (women and girls, children under 5, people aged 65 or over, people with a disability) are hidden one by one below the threshold, and hidden for the whole ward when the ward has fewer families than the threshold, because then they describe one or two households. The threshold is decided by the palika. These rules hold for one response; counts that change between refreshes can still show one family (see the open question on how often counts may change, section 7).

> The public prototype in Figma shows one firefly per family, with its ward and status. That is anonymous only because the data is fictional and per-family details are limited to a status. In production, keep per-family dots to status only, and apply the small-ward rule to everything else.

## 4. How the surfaces work together

A family's journey, across actors:

```
Volunteer (offline)      Ward office            Palika office            Family                Public / Authority
───────────────────      ───────────            ─────────────            ──────                ──────────────────
Register family ──sync──▶ Confirm affected
                          ▲
Possible duplicate ──────────────────────────▶ Settle: one or two?
                                               Record stock
                                               Plan round (nothing first,
                                               then points; shortage shown)
                                               Issue tokens ───────────▶ SMS or paper token
Hand over (offline) ◀──────────────────────────────────────────────────── Shows token
   │
   └─ token used on two phones ─▶ Follow up ◀─ flag
                                                                          "I was missed" (SMS/form)
                          Answer report ◀──────────────────────────────────┘
                                                                                                 Totals update
```

## 5. Channels for families

Families have no app. Junkiri reaches them on whatever they have.

| Need | Channel | Notes |
|---|---|---|
| Receive a token | SMS, or a printed paper token | Nepali SMS fits 70 characters per message, so keep it to 2 parts at most |
| Check a token's status | SMS a code to the palika number, for example `JK HKM37A` | The reply gives the status, place and time, never other families' details |
| Report being missed | SMS `JK MISSED <ward>` or the form on `apps/public` | Goes straight to the ward office queue and is never shown publicly |
| No phone at all | Paper token, ward office, volunteer visit | The token is the same, only printed |

## 6. Phases

| Phase | Surfaces |
|---|---|
| **1. Hackathon demo** | `apps/volunteer`, `apps/palika` (ward and palika views), `apps/public`, `services/api`, plus SMS shown as a preview |
| **2. Pilot with one palika** | Logins and device encryption, real SMS out and in, partner view, ward-office hotspot mode |
| **3. Grow** | `apps/authority`, BIPAD export, voice messages in Tharu and Doteli, neighbouring palikas |

## 7. Open questions for the team

- ~~Does a ward officer confirm every registration before it counts?~~ **Decided 29 Dec:** a family counts as soon as it is registered. The ward confirms it later, which never blocks relief, and unconfirmed families are marked. A palika setting can require confirmation before tokens are issued.
- Which partner organisations need their own view in phase 1? Red Cross only, or others too?
- Who holds the palika admin role in practice: the CAO, or a delegated IT officer?
- What small-ward threshold will the palika accept for public counts?
- How often may the slow-moving public counts change? Two refreshes apart, a change in a ward's people counts shows what one newly registered family added, and a change in its removal categories shows why one family was removed. So does stock: one food pack goes to a family of up to 4 and two to a larger one (`packageFor`), so `handedOver.food` minus `handedOver.tarp` counts the hand-overs to larger families, and its change at a hand-over gives that family's size class. Options: publish them from an hourly or daily snapshot, round them, or drop removal categories per ward. Until this is decided, `apps/public` does not show people counts, removals or categories.
