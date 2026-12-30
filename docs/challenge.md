# Challenge CD-04 and its resources

Source: **UDAAN Provincial Hackathon 2026, Sudurpashchim, Problem Statement Booklet** (revised), page 12, theme "Climate Intelligence and Disaster Resilience". Read on 29 December 2026.

## 1. The brief, word for word

> **Your challenge:** How might we improve disaster response coordination, resource allocation and accountability through timely information sharing?
>
> **Problem background:** Fragmented information on needs, supplies and affected households can delay assistance and lead to duplication during floods or landslides.
>
> **Case study (Nepal):** Janaki and Tikapur municipalities in Kailali developed anticipatory action frameworks with Nepal Red Cross, linking forecasts to local preparedness and response arrangements.
>
> **Who could benefit:** Municipal emergency teams, Red Cross, volunteers and affected households.
>
> **Policy alignment:** National DRR Strategic Plan of Action 2018–2030 — Preparedness, coordinated response and recovery.
>
> **Design considerations:** Use fictional or anonymized beneficiary data; design for offline use and transparent allocation.

The booklet's general guidance, which applies to every challenge:

- Treat the local problem descriptions as hypotheses, and speak with potential users where you can.
- Consider women, marginalized communities, disability access, language, connectivity, affordability, privacy and long-term ownership.
- Use public or synthetic data, and check licences.
- Before you build: understand the user, review existing solutions, build responsibly, and show what the prototype can *realistically* do, including its limitations.

## 2. Linked resources

| Resource | Link | What we could read |
|---|---|---|
| IFRC: Nepal anticipatory action case study (Oct 2025) | [PDF](https://disasterlaw.ifrc.org/sites/default/files/media/disaster_law/2025-10/Strengthening_National_Disaster_Risk_Management_Systems_through_integration_of_anticipatory_action_The_case_of%20Nepal.pdf) | All 14 pages. Summary in section 3 |
| National DRR Strategic Plan of Action 2018–2030 | [UNDP page](https://www.undp.org/nepal/publications/national-policy-and-strategic-action-plan-disaster-risk-reduction-and-management-2018-2030) (blocks automated access), [full PDF mirror](https://wrd.unwomen.org/sites/default/files/2023-02/NEPAL_DRR_National_Plan.pdf) | The PDF mirror, 202 pages. Summary in section 4 |
| BIPAD Portal | [bipadportal.gov.np](https://bipadportal.gov.np/) | The site is a JavaScript app, but its open REST API answers without a login (checked 30 Dec 2026): `/api/v1/incident/` (filters `district`, `hazard`, `expand=loss`), `/api/v1/hazard/`, `/api/v1/district/`. Junkiri reads incidents from it |
| Nepal Red Cross Society | [nrcs.org](https://nrcs.org/), [chapters](https://nrcs.org/our-presence/) | Homepage news and the chapter directory. Summary in section 5 |

Related resources elsewhere in the same theme: [Department of Hydrology and Meteorology](https://www.dhm.gov.np/), [UNDRR: early warning in Nepal's monsoon](https://www.undrr.org/news/early-warning-systems-saving-lives-during-nepals-monsoon), [UNDRR: BIPAD impact-based early warning](https://www.undrr.org/resource/case-study/impact-based-early-warning-module-nepals-bipad-portal) and [OpenStreetMap](https://www.openstreetmap.org/). The booklet also points to the [Sudurpashchim Policy and Planning Commission periodic plans](https://pppc.sudurpashchim.gov.np/category/periodical-plan/).

## 3. What the IFRC case study says (Oct 2025)

Page numbers are those printed in the PDF.

**Local governments lead disaster response.** The 2015 Constitution, the 2017 Disaster Risk Reduction and Management Act and the 2017 Local Government Operation Act require them to:
- write preparedness and response plans;
- keep municipal disaster funds;
- form **local disaster management committees**;
- set up **local emergency operations centres** to coordinate operations (p. 3).

**Janaki and Tikapur, Kailali:**
- Both municipalities co-developed flood Early Action Protocols with Nepal Red Cross, for the Karnali river, using DHM forecasts for the Chisapani station (pp. 4–5).
- They have a two-stage trigger: 48 hours ahead (warning, awareness), then about 3–5 hours ahead (evacuation).
- Risk data was "collected, analysed and centralized via the government's BIPAD portal" (p. 5).
- The plans cover "over 7,600 people" through:
  - evacuations;
  - early warnings;
  - safe water;
  - hygiene kits;
  - protection awareness;
  - **help desks at evacuation sites** (p. 4).

**Tikapur's cost:** "Every year we used to distribute non-food items for more than 800 to 1,000 families. One set costs at least 4,000 Nepalese rupees." Activating the framework in 2022 saved about NPR 400,000 in response costs (p. 7).

**Outdated lists are a known failure.** A 2022 simulation "revealed that municipal personnel rosters had not been updated", leaving officials with outdated information on teams and equipment (p. 6).

**How accountability is measured today:** "local governments are held accountable to federal institutions for their disaster fund spending, which is currently assessed based on response-focused criteria (e.g. number of people reached or kits distributed after the floods)" (p. 7).

**Nepal Red Cross:**
- It is "a permanent member of the local disaster management committees".
- It is present in all 77 districts through volunteers (pp. 6, 10).

**Province level:**
- In 2023, a provincial community of practice on anticipatory action and disaster management was set up in Sudurpashchim.
- It is coordinated by the Ministry of Internal Affairs and Law (p. 6).

**National level:**
- NDRRMA (under the Ministry of Home Affairs) opened an Anticipatory Action Clinic in 2024 (p. 8).
- At the end of 2024, NDRRMA approved the **Shock-Responsive Social Protection and Relief Standards** (p. 9).
- BIPAD, managed by NDRRMA, aims "to standardize data collection and visualization across all 753 local governments" (p. 9).

## 4. What the National DRR Strategic Plan of Action 2018–2030 says

- Four priority areas, aligned with the Sendai Framework. Junkiri fits two of them:
  - **Priority Area 4**, Enhancing Disaster Preparedness for Effective Response and "Build Back Better", under **Priority Action 13**, Strengthening Disaster Preparedness for Effective Disaster Response. Response includes "search, rescue, relief, emergency health services, temporary shelter, safe drinking water and sanitation, and arrangement of food".
  - **Priority Area 1**, Understanding Disaster Risk, which includes "Development of Effective Disaster Management Information System". The plan notes that a "comprehensive database system on hazard, vulnerability, and capacity is still to be developed … at the national and local level", and that "disaggregated data should be collected based on gender, age, disability, and other indicators".
- Strategic activities include relief warehouses at federal, province and local levels, and stocks of "special food, medicine, sanitary material … needed to women, pregnant women, children, elderly and disable persons" at local storage houses.
- The plan asks for mobile apps and web portals to be developed with attention to "the needs of women, elderly persons and children".

## 5. What Nepal Red Cross shows (homepage, read 29 Dec 2026)

These are reported on NRCS news items about 2026 floods. Check them on the page before quoting them in the pitch.

- NRCS trained volunteers on the **KoBo Toolbox** to collect data on flood-affected families for cash and voucher assistance (Nuwakot).
- For one cash programme, eligible families were "identified and verified based on data from NDRRMA". The priority went to women-headed households, persons with disabilities, children requiring special care, older persons, marginalized communities, and gender and sexual minorities.
- An NDRRMA rapid assessment quoted by NRCS flagged **household registration** as an urgent priority.
- A government cash scale was quoted for displaced families: NPR 15,000 a month for up to four members, plus NPR 2,000 for each extra member, for up to six months. Entitlements depend on family size.
- **Kailali District Chapter:** Dhangadhi Sub-metropolitan 1, Bandevi Road. Phone 091-521333 or 091-523424. Email kailaliredcross@yahoo.com. This is our first contact for user interviews.

## 6. How Junkiri answers the brief

| The brief asks for | Junkiri's answer |
|---|---|
| **Coordination** | One shared list for the ward, the palika and the Red Cross. Each works in its own surface, all from the same event log ([ecosystem](ecosystem.md)) |
| **Resource allocation** | Stock ledger, rounds planned with nothing-first priority, and the shortage shown before tokens go out |
| **Accountability** | Every action is an event with who, when and why. Removals need a reason and can be undone. The public count shows totals. The office can export exactly the "people reached / kits distributed" figures that federal reviews use, with the history behind them |
| **Timely information sharing** | Offline phones sync when signal returns. The office sees which wards are still waiting, and the public and authority views update from the same log |
| **Fragmented information → duplication** | Duplicates are flagged across English and Nepali spellings, and a person decides |
| **Fictional or anonymised data** | Fictional Namuna Palika data only, and no names on public or authority surfaces |
| **Offline use** | The volunteer app works fully offline. The ward-office hotspot mode works when the towers are down |
| **Transparent allocation** | Points rules are public, and the public count is open |

## 7. What this changes

### Product (proposed, for the team to decide)

1. **Add "women-headed household" to the default priority points.** Both the NRCS cash criteria and the DRR plan name it, and our table lacks it.
   - We do **not** collect caste or ethnicity by default. It is sensitive data, and the palika decides whether to enable a "marginalized community" need, with consent and the small-ward rule.
2. **Record family composition counts:**
   - women, children under 5, older people and people with disabilities;
   - as counts, not names.

   This gives the authority view the disaggregated data the DRR plan asks for.
3. **Entitlements by family size** in the round planner. The design already allows this, and the government cash scale confirms it is needed.
4. **Pre-monsoon pre-registration mode:**
   - Wards list at-risk households in flood-prone toles before the monsoon.
   - When a Karnali trigger is reached, the list already exists.
   - This links Junkiri to the Janaki and Tikapur anticipatory action work instead of starting only after the flood.
5. **Help-desk mode** for evacuation sites. The volunteer app already fits this, so add it to the story.
6. **KoBo Toolbox import:**
   - Nepal Red Cross already collects household data in KoBo.
   - Junkiri should import those exports as registrations, flagging duplicates as usual, rather than compete with KoBo.
7. **Volunteer roster in the office console:**
   - who is enrolled;
   - who is active;
   - when each device last synced.

   This answers the outdated-roster problem from the 2022 Tikapur simulation.
8. **Federal accountability export:** people reached and kits distributed, by ward and round, with links to the events behind each number.

### Report and pitch

- Quote the brief's exact question. The report paraphrases the background, and it never states the "coordination, resource allocation and accountability" framing. Use the table in section 6.
- Add **KoBo Toolbox** to the "existing tools" comparison: KoBo collects forms offline, and Junkiri runs the relief lifecycle after collection.
- Cite Priority Area 4 / Priority Action 13 and Priority Area 1 (information system, disaggregated data) of the DRR plan.
- Use the Tikapur figures as context: 800–1,000 families a year, at least NPR 4,000 per set. That is roughly NPR 3.2–4 million of goods a year in one municipality, so every duplicate avoided is money kept. **Label this as our estimate, not a published figure.**
- Name the forum Junkiri supports: the local disaster management committee and the local emergency operations centre, where Nepal Red Cross is a permanent member.

### Open questions

- BIPAD has an open read API (verified 30 Dec 2026) and Junkiri reads incidents from it. Sending relief data back needs an agreed format: contact NDRRMA or the BIPAD team before claiming that.
- Do Janaki or Tikapur already keep household lists for their Early Action Protocols? If so, in what format?
