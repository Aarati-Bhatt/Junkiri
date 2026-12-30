# Demo script (about 6 minutes)

Every family, person and place in this demo is **fictional** (Namuna Palika (demo), Kailali). Phone numbers start with `900`, which no Nepali mobile number uses.

## Before the judges arrive (15 minutes)

1. Seed the demo palika on the production database, once:
   `DATABASE_URL=<neon url> DEMO_PASSWORD=<phrase> npm run seed:demo -w @junkiri/api`
   It prints the staff sign-ins and two volunteer enrolment codes (Sarita and Dipak). The codes work once, within 14 days.
2. **Phone A (Sarita)** and **Phone B (Dipak):** open `<url>/volunteer/` with signal, enter the code, set a PIN, and add it to the home screen.
3. **Laptop, tab 1:** `<url>/palika/`, signed in as `kamala@namuna-demo.example` (palika officer).
4. **Laptop, tab 2, on the projector:** `<url>/?palika=namuna-demo`, the public page.
5. Keep a second browser profile ready for `gita@namuna-demo.example` (Ward 4 only) and `ramesh@namuna-demo.example` (Red Cross, no names).
6. **Fresh start:** after a rehearsal, sign in as `admin@namuna-demo.example` and press **Today → Demo tools → Reset demo data**. Families, tokens and messages go back to the start; accounts stay. It also signs out the demo phones, so make new codes for Phone A and B in **People** and enrol them again.

## 1. The problem, on the public page (30 s)

> "After a flood, three lists exist: the ward's, the palika's and Red Cross's. Families get relief twice, or never."

- Open the plain `<url>/` first: the hero shows each palika in turn (**Pause** stops it). Then choose Namuna.
- Under the palika's name: **"Flood response, since 26 Dec 2026"** and its official source. "Relief starts on an official decision, and the public sees which one."
- Point at **"X of Y families have received relief"** and the ward lines of fireflies. Each light is one family; it comes on when relief reaches them.
- "There are no names here, only counts. That is enforced by a test."

## 2. Offline registration on two phones (90 s)

- Put **both phones in airplane mode**. The sync badge shows **Offline**.
- Phone A: **Register** → **Fill demo family** (Bishnu Kumari Chaudhary, Ward 4) → consent tick → **Save**. The badge shows **1 waiting**.
- Phone B: the same family as Dipak types it: **Fill demo family** gives *Bisnu K. Chaudhari, Ghat Tol*. **Save**.
- "Two volunteers, no signal, two spellings of one family. This is what happens in every flood."

## 3. Signal returns, a person decides (60 s)

- Turn airplane mode **off** on both phones. The badges go to **All sent**.
- Laptop, **Today**: the decision count goes up. Open **Decisions**: the two records sit side by side.
- "The app points out the possible duplicate. **It never merges on its own.**" Click **Same family, keep this one**. Show **Undo**.
- There is also an older one (Bishnu Prasad Chaudhary and Vishnu Pd. Chaudhari, Ward 3). Settle it the same way.

## 4. Who goes first (60 s)

- **Next round:** families with nothing come first, then the most need points. "The order comes from shared rules in one place; no screen can re-sort it."
- Show the line **"Still short after this round"**: food and tarpaulins are short, and the families at the bottom wait for stock.
- **Issue tokens** → show the **SMS the family receives**.
- **SMS tab:** each token message is logged as sent (demo mode: nothing really leaves). In **Try as a family**, send `JK` and the code and the reply says it is ready. Send `JK MISSED 3 Sita Rana` and it lands in **Decisions** as a missed family reported by SMS.
- **Message a ward** (SMS tab): "Distribution moved to the school, 2 pm today." It shows how many families it reaches before sending, and goes only to families still waiting.
- **Print paper tokens** for families with no phone: the office keeps the stub with the name, and the family keeps the part with only the code and a QR. Open *Show the family's half on screen* to scan one from the laptop in step 5.

## 5. Hand-over, offline again (60 s)

- Phone A back in airplane mode. **Hand over** → **Scan the QR on the slip** (or type the code) → the name shows for a check → confirm. **Handed over**, while offline. The camera reads the code on the phone; nothing is sent.
- **Today** (as Kamala): the response card. **Edit** → *BIPAD Portal incident* → **Find on BIPAD**: real verified flood incidents in Kailali from the government's BIPAD Portal, with families affected. "We read BIPAD's open API; nothing about families goes out." The demo palika can look but not link (real incidents name real places, and the demo stays fictional), so press **Cancel**. A real palika links one, and BIPAD's official losses show beside our count.
- **Today**, scroll: **Needs attention** (each line opens the screen that fixes it), **Need by ward** → *Most need first* → open Ward 4, and **The last 14 days** (move along the chart). "Need against response, by ward, from the same list."
- Optional, at the end: **Report** tab → *Print or save as PDF*. The situation report for the palika chair, counts only, from the same log. It stays inside the palika; the district gets aggregates with the small-ward rule (phase 3).
- Turn signal on. The public page's count goes up and one more firefly lights up in Ward 4.
- Optional: use the same code on Phone B while it is offline, then sync. The office sees **"Token … was used twice"** to follow up. Nothing is deleted.

## 6. Each person sees only their part (30 s)

- Gita (ward officer): only Ward 4, with names.
- Ramesh (Red Cross): totals and his own stock, **no names**.
- On the public page, **Not on the list?**: send a report. It arrives at the ward office as a decision.

## Close (15 s)

> "One list that works without signal, where people make the decisions, nobody disappears quietly, and the public sees the counts without anyone's name."

## If something goes wrong

| Problem | Do this |
|---|---|
| A phone will not sync | Show the **waiting** badge, and say it sends by itself. Carry on with the other phone |
| No signal in the hall | Use the laptop's hotspot. Registration and hand-over work with no network anyway |
| Live typing fails | The seeded data already has the Ward 3 duplicate, the shortage and round 1 hand-overs |
| Need a fresh start | Run the seed again. It touches only the demo palika. The phones need new codes, so sign them out first |
