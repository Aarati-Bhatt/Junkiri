# Junkiri user guide

This guide is for the people who use Junkiri during a disaster response (a flood, landslide, earthquake, fire, windstorm, cold wave or any other disaster). It follows the work in order, from setting up the palika to the report at the end of the day.

Every name, phone number and place here is fictional (Namuna Palika (demo), Kailali).

**Where everything is** (one web address, three surfaces):

| Surface | Address | Who uses it | Device |
|---|---|---|---|
| Public page | `/` (one palika: `/?palika=<id>`) | Anyone, including families and journalists | Any browser |
| Palika console | `/palika/` | Palika and ward staff, partners such as Red Cross | Laptop or phone |
| Volunteer app | `/volunteer/` | Volunteers in the field | Phone, works offline |

The live demo is at **https://junkiri-help.vercel.app**.

### Install the apps

The volunteer app and the palika console install as **two separate apps**, each with its own icon. The volunteer icon is the firefly on dark; the palika icon is the firefly on a paper tile.

| Device | How |
|---|---|
| Android, Chrome | Open `/volunteer/` or `/palika/`. Press **Install the volunteer app** or **Install the palika console** (on the volunteer join screen or Account, and on the palika sign-in screen or at the bottom of Today). If there is no button: browser menu (⋮) → **Install app** or **Add to Home screen** |
| iPhone or iPad, Safari | Open the page, tap **Share**, then **Add to Home Screen** |
| Laptop, Chrome or Edge | The install icon at the right of the address bar, or the **Install** button |

The public page lists both apps under **The apps**, at the bottom.

---

## 1. Who does what

| Role | What they can do | Tabs in the palika console |
|---|---|---|
| **Palika admin** | Everything, plus adding people and making volunteer codes | Today, Decisions, Families, Next round, Stock, SMS, Report, People |
| **Palika officer** (relief or disaster focal person) | Runs the response: decisions, rounds, tokens, SMS, reports | Today, Decisions, Families, Next round, Stock, SMS, Report |
| **Ward officer** | The same, but only for their own wards. Cannot issue a round | Today, Decisions, Families, Stock, SMS, Report |
| **Partner** (for example Red Cross) | Records the stock they bring. Sees totals, **never names** | Today, Stock |
| **Volunteer** | Registers families and hands over relief, offline | Volunteer app only |

Families do not need an account. They get an SMS or a paper slip, and they can check it by SMS or report a missed family from the public page.

---

## 2. Start a response: set up the palika (once)

Junkiri runs **one shared list per palika**. When a disaster hits, the palika admin sets up the palika once; every ward, volunteer and partner then works on that same list.

1. Open `/palika/` and choose **Setting up a new palika**.
2. Fill in:
   - **Setup code**: given by whoever runs the server (the `SETUP_CODE` setting).
   - **Palika name in English** and **in Nepali**, **District**, **Number of wards** (1 to 40).
   - **Public helpline number**: shown in SMS replies and on the public page.
   - **You, the palika admin**: your name, email and a password of 8 or more characters.
3. Press **Create the palika**. You are signed in as the palika admin.

Next, record the disaster and its official source: see section 11.

---

## 3. Bring in the team (People tab, admin only)

1. Open **People** → **Add a person**.
2. Choose the **Role**, then fill in **Name**, and for office staff **Email** and **Password**.
   - **Ward officer** and **Volunteer**: choose their **Wards**.
   - **Partner**: fill in **Organisation** (for example Nepal Red Cross Society, Kailali).
3. Press **Add**.
4. **For a volunteer**, Junkiri shows an **Enrolment code**. Give it to the volunteer in person or by phone. It works once, within 14 days. **New enrolment code** makes another if it is lost.
5. Later, on the same screen:
   - **Sign this phone out**: for a lost phone. Records not yet sent from it are lost.
   - **Remove access**: when someone leaves. Their phones are signed out too.

---

## 4. Volunteers: join and register families (works offline)

### Join, once, with signal
1. On the phone, open `/volunteer/`. Add it to the home screen (browser menu → *Add to Home screen*).
2. Type the **Enrolment code** → **Join**.
3. **Choose a 4-digit PIN** and enter it again. The PIN opens the app every time after this.

### Register a family, with or without signal
1. **Register**.
2. Fill in **Name of family head**, **Phone, if any**, **Ward** and **Tole**, and **People in the family**.
3. Open **More details** and tick what applies: women and girls, children under 5, people aged 65 or over, people with a disability, house damaged or destroyed, living away from home, lost its food stock, pregnant or new mother, woman-headed household. These give the **priority points**.
4. Read the consent line to the family and tick it: *"The family agrees to share these details with the palika for relief."*
5. **Save**. The phone says *"Saved. It sends when there is signal."*

The badge at the top shows the sync state: **Offline**, **N waiting**, **Sending**, **All sent**. Records go by themselves when signal comes back. Nothing waits on the server.

If two volunteers register the same family, even spelled differently in English or Nepali, the phone says *"Possible duplicate. The office will decide."* Carry on: a person at the office decides (section 6).

---

## 5. Record the relief stock (Stock tab)

Before a round, the office or a partner records what has arrived.

1. **Stock** → **Record stock received**.
2. Choose the item (food pack, tarpaulin, hygiene kit), the amount and **From** (the palika, Red Cross, another donor).
3. **Record**.

The table shows, for each item: **Received**, **Promised to tokens**, **Handed over** and **Available**. A partner sees only totals and their own contributions.

---

## 6. Decide what the app only flags (Decisions tab)

Junkiri **never merges, deletes or removes a family by itself**. It puts these in **Decisions** for a person:

| Card | What to do |
|---|---|
| **Is this one family, listed twice?** | Compare the two records. The card says why they matched (same phone, same tole, name spelled alike…). Choose **Same family, keep this one** or **Two different families**. **Undo** is always there |
| **Confirm this family was affected** | A ward officer checks and presses **Confirm** |
| **Someone says this family was missed** | A report from the public page or by SMS. Choose **Register them**, **Already on the list** or **Could not find them** |
| **Token … was used twice** | Follow up with the family and recount the stock, then **Mark as followed up**. The first hand-over counts |

To remove a family (moved away, not affected, entered twice): **Families** → the family → **Remove, with a reason**. It stays in the history with who, when and why, and **Undo removal** brings it back.

---

## 7. Plan the round and issue tokens (Next round tab)

1. Open **Next round**. The order is fixed by the shared rules: **families with nothing come first, then the most need points**. No screen can re-sort it.
2. Read the top lines:
   - **N families can be served now** with the stock available.
   - **Still short after this round: …**: the families at the bottom **wait for stock**.
3. Press **Issue tokens to N families**. Each family gets a 6-character token code, such as `HKM-37A`.
   - **With a phone**: an SMS goes out, for example *"Relief token HKM-37A: food pack, tarpaulin. Collect at Ward 4 office, tomorrow 10 AM to 4 PM. Show this code to the volunteer."*
   - **No phone**: press **Print paper tokens**. Each slip has an **office stub with the name** (keep it) and a lower part with **only the code and a QR** (give it to the family). Cut along the line.
   - **Show the family's half on screen, to scan**: shows the family halves on screen, without names, for a scan test.

---

## 8. Keep families informed (SMS tab)

- **Messages**: every SMS in and out, with its state: *Sent*, *Waiting to send*, *Not sent*. **Send again** retries one.
  - In demo mode nothing really leaves; messages appear here instead.
- **Message a ward**: one SMS to every family in a ward **still waiting** to collect, for example *"Distribution moved to the school, 2 pm today."*
  1. Choose the ward. Each ward shows how many families it reaches.
  2. Write the message. The counter shows the limit (shorter in Nepali).
  3. Read *"Families it goes to: N"* and *"Families with paper tokens, to tell in person: N"*.
  4. **Send to the ward** and confirm. It cannot be taken back, and it is limited to a few sends an hour.
- **Messages from families**: the admin makes the incoming address once (**Make the address**) and pastes it into the SMS provider (Sparrow keyword `JK`).
- **Try as a family (demo)**: type what a family would text, to see the reply.

**What families can text** to the palika's SMS number:

| They send | They get |
|---|---|
| `JK HKM-37A` | Whether the token is ready, where and when, or that it was already collected |
| `JK MISSED 4 Ram Tharu` | *"Thank you. The ward 4 office will check and call you back."* The report lands in **Decisions** |
| `JK` | Short help |

---

## 9. Hand over relief (volunteer app, works offline)

1. At the distribution point, open the app → **Hand over**.
2. **Scan the QR on the slip** (hold it flat, about a hand away), or type the code from the SMS or slip.
   - A typo is caught at once: *"This code has a typo. Check each character with the family."*
3. The app shows the family's name. **Ask for the name first**, then press **Mark as handed over**. The phone says **Handed over.** even with no signal.
4. If the code was already used, the phone says *"Already used on … by …. Do not hand over again. Tell the office."*
   - If two offline phones accept the same code, the office sees it in **Decisions** after the sync.

---

## 10. See where things stand (Today)

**Today** is the palika's dashboard. Everything on it is counts, built from the same shared list. A ward officer sees only their own wards.

- **The response card:** *Day N of the response*, the disaster, the wards and the official source. With a BIPAD incident linked, it shows **BIPAD: families affected** beside **On the list in the affected wards**, so a gap is visible at once.
- **Families with nothing yet**, decisions waiting, and stock left.
- **Needs attention:** what needs a person next. Each line has a button that opens the right screen:

  | It says | The button |
  |---|---|
  | Decisions waiting for a person | **Decide** → Decisions |
  | Ward N: none of its families has relief or a token yet | **Plan a round** → Next round |
  | Tokens not collected after 2 days (and which wards) | **Message the ward** → SMS |
  | Families waiting for stock | **Record stock** → Stock |
  | BIPAD counts more families affected than the list holds | **Add volunteers** → People |
  | Families listed outside the affected wards | **See families** → Families |

- **Need by ward:** one row per ward, with a bar of *relief received*, *token sent* and *nothing yet*, and **Affected** on the wards named in the response. **Most need first** puts the wards with the most uncovered need on top (the need points of families with nothing yet). Click a ward for its details: need points still waiting, the longest wait, tokens to collect and how many are over 2 days old, with buttons to act. This orders **wards**; the order families are served in still comes only from the shared rules in **Next round**.
- **The last 14 days:** families on the list and families with relief, day by day. Move along the chart, or focus it and use the arrow keys, to see each day. **Show as a table** gives the same numbers as a table.

| Elsewhere | What it shows | Who |
|---|---|---|
| **Families** (console) | Search by name, tole or phone; each family's status, points and **History** (every change, with who and when) | Admin, officers |
| **Report** (console) | The situation report for the palika chair and the local disaster management committee: the response, families and people, received, waiting, removed and why, the last 24 hours, open tokens, stock and next-round shortage, open decisions. **Print or save as PDF**. Counts only, and it stays inside the palika | Admin, officers |
| **Public page** | A top bar (How it works, The apps, Report a family). **How it works** opens as its own panel when clicked (the four steps, who uses what, and what Junkiri promises); a link ending in `#how` opens it directly. Then how many families have received relief, by ward, and the stock handed over. **No names, phones, toles or codes**; small numbers that could point to one household (people counts, removal reasons) are hidden or grouped. **Not on the list?** lets anyone report a missed family | Everyone |

---

## 11. Record the disaster and its official source (Response, on Today)

Junkiri records **which disaster** the relief is for and **on whose word**. The decision itself stays with the palika: the chair, through the **local disaster management committee**. Under the Disaster Risk Reduction and Management Act 2074 (2017), declaring a crisis area is for the Government of Nepal. Junkiri records the decision; it never makes it.

**Who:** the palika officer and the palika admin. Ward officers see the response but cannot change it. Volunteers and partners do not see it.

### Open a response
1. **Today** → **Open a response**.
2. Choose the **Disaster** (flood, landslide, earthquake, fire, windstorm, cold wave, other) and the date it **Started on**. The date is shown in Bikram Sambat as well (for example *11 Poush 2083 BS*).
3. Tick the **Wards affected**.
4. Choose the **Official source**:
   - **BIPAD Portal incident**: press **Find on BIPAD**. Junkiri lists the verified incidents of that kind in the palika's district, newest first, with the families affected. Choose **Link this incident**. If it is not listed, type the **BIPAD incident number** and press **Look up**.
   - **Local disaster management committee decision**, **DHM flood bulletin** or **Other official notice**: type its **Number and date**, for example *Decision 4, 2083-08-28*.
5. **Save the response**.

### What it shows
- **Today:** the disaster and start date, the wards, the source with **Open the record on BIPAD**, and BIPAD's **official losses** (families affected, evacuated or relocated, houses destroyed or damaged, deaths, missing, injured) beside Junkiri's own count: *"On Junkiri's list: N families, R of them with relief."*
- **Report:** the same, at the top of the printed situation report.
- **Public page:** one line under the palika's name: the disaster, the start date, the wards and the kind of source, with the BIPAD incident number and link if one is linked. The **number and date you type, the close reason, BIPAD's incident title and who recorded it all stay inside the palika**.

### Later
- **Update from BIPAD**: BIPAD's counts change as wards report. This copies the latest ones (the card says when they were copied).
- **Edit**: change the wards, the date or the source. Every change is kept in the history.
- **Close the response**, with a reason, when relief ends. **Reopen** brings it back.

### How the BIPAD link works
- Junkiri's server reads BIPAD's **open, read-only API** (`bipadportal.gov.np/api/v1/`, run by NDRRMA). It needs no login and no key.
- Only a district, a hazard type or an incident number is sent. **Nothing about any family ever goes to BIPAD.**
- The palika's **District** (from setup) must match BIPAD's district name, in English or Nepali. If it does not, type the incident number instead.
- BIPAD's records hold counts, not names. Incident titles can name a real tole, so Junkiri shows them only to staff; the public page shows the incident number and a link to BIPAD.
- **The demo palika** (Namuna) can look up BIPAD incidents but not link one: real incidents name real places, and the demo stays fictional.
- In **Number and date**, write only the decision or bulletin. Never a family's name.
- If BIPAD is not answering, choose another source and update later.

**Not built yet:** sending Junkiri's relief totals back to BIPAD (phase 3, in a format agreed with NDRRMA).

---

## 12. When something goes wrong

| Problem | What to do |
|---|---|
| A phone will not sync | The records are safe on the phone. Look at the **waiting** badge; they send by themselves when there is signal |
| A volunteer forgot their PIN | The admin makes a **New enrolment code**; the volunteer chooses **Use a new code**. Unsent records on that phone are lost, so sync first if you can |
| A phone is lost | **People** → **Sign this phone out** |
| A family says they were missed | **Decisions** → **Register them**, or ask them to use **Not on the list?** or `JK MISSED` |
| Not enough stock | **Next round** shows the shortage. Record new stock in **Stock**, and the waiting families move up |
| "Too many tries" | Wait a few minutes. Sign-ins and messages are limited to stop abuse |
