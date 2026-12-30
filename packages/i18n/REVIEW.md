# Nepali strings waiting for review

A fluent Nepali speaker must check each string below before it counts as final. When a group is approved, delete its row and write the reviewer's name and the date in the sign-off log at the bottom.

The strings themselves live in the Figma variable collection **Language**, mode **नेपाली**. They move to `src/locales/ne/*.json` when the code starts.

| Area | Keys | Added | Notes |
|---|---|---|---|
| Navigation | `nav/*` | 2026-12-29 | समस्या, चलाएर हेर्नुहोस्, कसलाई पहिले, सार्वजनिक गणना, एप खोल्नुहोस् |
| Hero | `hero/*` | 2026-12-29 | Headline "एउटै सूची। हरेक परिवार। कोही नछुटोस्।" |
| Relief night | `round/*` | 2026-12-29 | "परिवारले राहत पाए, कुल ३७ मध्ये" reads awkwardly. Suggest a better order |
| The problem | `ch1/*`, `list/*` | 2026-12-29 | Uses "सन् २०२१" (AD year). Decide whether to use BS 2078 instead |
| Try it | `ch2/*`, `promise/signal`, `promise/people`, `signal/body`, `people/body` | 2026-12-29 | |
| Who goes first | `ch3/*`, `need/*`, `builder/*`, `promise/first` | 2026-12-29 | Check the need labels, especially गर्भवती वा सुत्केरी |
| Public count | `ch4/*`, `promise/public`, `promise/quiet`, `quiet/body`, `count/stamp` | 2026-12-29 | "ले पाए" as a standalone label may need rewording |
| Closing and footer | `end/*`, `foot/*` | 2026-12-29 | Team name written as "टिम नीति". Confirm the spelling |
| Family labels (Figma component) | Status lines on the Family component | 2026-12-29 | राहत पाइसक्यो, टोकन पठाइयो, लिन बाँकी, … |
| App: shared | `family.status.*`, `status.*`, `house.*`, `item.*`, `people`, `points`, `pts.*` | 2026-12-29 | Now in `src/ne.ts`. New: महिला घरमूली (woman-headed household) |
| App: volunteer | `vol.*` | 2026-12-29 | Phone screens. Check that the tone is respectful and the words are short enough for 360 px |
| App: office | `office.*` | 2026-12-29 | Office console, decisions and rounds |
| App: volunteer v2 | `v.*` (enrol, PIN, home, sync status, register, hand over, account) | 2026-12-29 | Real phone app. Check the consent sentence (`v.reg.consent`) reads naturally and the PIN and sync words are short enough for 360 px |
| App: palika console | `p.*`, `office.hist.duplicate.reopened`, `office.hist.token.printed` | 2026-12-29 | Office console: sign-in, setup, people and enrolment codes, decisions and missed reports. Check the role names (पालिका अधिकृत, वडा अधिकृत, साझेदार) and the error messages |
| Public information page | `pi.*` | 2026-12-29 | Shown to everyone. Check the tone is plain and respectful, and that `pi.missed.*` reads naturally for a worried neighbour |
| Public page redesign | `pi.legend.*`, `pi.oneLight`, `pi.wardNothing`, `pi.photo.*`, `pi.photos`, `pi.photosNote` | 2026-12-29 | Photo captions name real places and dates. Check the month names (सेप्टेम्बर, अगस्ट, जुलाई) and that `pi.wardNothing` reads well after a Devanagari number |
| Public page, interactive | `pi.loading`, `pi.lantern`, `pi.legend.hint`, `pi.ward.more`, `pi.try*` | 2026-12-29 | The points explainer. Check `pi.try.after` reads clearly, and whether चिनो लगाउनुहोस् is the natural word for ticking a box |
| Public page footer and palika cycle | `pi.cycle.*`, `pi.palikas`, `pi.foot.*` | 2026-12-29 | `pi.foot.about` is rewritten for Nepali (in Nepali, जुनकिरी already means firefly). Check `pi.foot.made` and the spelling of टिम नीति and उडान |
| Public page, live moment | `pi.justNow.*`, `pi.stock.unit.*` | 2026-12-29 | `pi.justNow.*` appears on the projector during the demo when relief is handed over. Check कोठा for a square in the stock tally |
| Public page: palika cycle, token channels, SMS how-to, footer columns | `pi.cycle.label`, `pi.tokens.*`, `pi.sms.*`, `pi.foot.families`, `pi.foot.aboutTitle` | 2026-12-30 | Short labels on the public page. Is एसएमएस the usual word, or should it be म्यासेज? |
| Console demo tools | `p.demo.*` | 2026-12-30 | Is रिसेट understood, or is there a plainer word? |
| SMS replies and console SMS screen | `sms.reply.*`, `p.nav.sms`, `p.sms.*` (incl. `p.sms.key.*`), `p.dec.missedSms` | 2026-12-30 | Families read the replies on basic phones, so check they are plain and polite. Is MISSED the right keyword, or should Nepali speakers send छुटेको (both work)? Each reply must stay within 2 SMS parts |
| QR tokens, ward messages, situation report | `p.round.qrPreview`, `p.round.qrLabel`, `vol.ho.scan*`, `vol.ho.notOurs`, `vol.ho.noCamera`, `p.sms.kind.broadcast`, `p.sms.blocked.*`, `p.sms.bc.*`, `p.nav.report`, `p.rep.*` | 2026-12-30 | `p.rep.*` is printed for the palika chair: check it reads as a formal internal report. Is स्थिति प्रतिवेदन the usual term? `p.sms.bc.*` counts are phrased as "label: number" to avoid plurals |
| Response and BIPAD | `office.hist.response.*`, `hazard.*`, `src.*`, `p.resp.*`, `pi.resp.*` | 2026-12-30 | Is प्रतिकार्य the usual word for a relief response, or is उद्धार तथा राहत कार्य clearer? Check the official names of DHM (जल तथा मौसम विज्ञान विभाग) and the committee. `pi.resp.*` is public |
| Installing the apps | `install.*`, `pi.apps.*` | 2026-12-30 | Is इन्स्टल understood, or is स्थापना गर्नुहोस् better? The menu names (Share, Add to Home Screen, Install app) stay in English because phones show them in English |
| Today dashboard | `p.dash.*` | 2026-12-30 | Short labels on the console. Check that `p.dash.day` (औँ दिन) and `p.dash.att.*` read naturally |
| Bikram Sambat months | `BS_MONTHS_NE` in `src/text.ts` (वैशाख … चैत) | 2026-12-30 | Spelled as most offices write them (पुस, not पौष; मंसिर). Confirm the palika's own letterhead spelling |
| District export | `p.rep.csv`, `p.rep.csvHint`, `p.csv.*` | 2026-12-30 | Column names in the CSV for the district committee. Check the age and disability wording matches what the committee uses |
| Disaster types | `hazard.earthquake`, `hazard.windstorm`, `hazard.coldwave`, `pi.pitch`, `pi.how.headline`, `pi.how.lead`, `pi.photosNote` | 2026-12-30 | Hazard names taken from BIPAD's own Nepali (भूकम्प, हुरी बतास, शीतलहर). Not only floods now: check विपद् wording |
| Public page polish | `pi.nav.*`, `pi.pitch`, `pi.cta.*`, `pi.how.*`, `pi.missed.formTitle`, `pi.missed.needs`, `pi.live` | 2026-12-30 | Top bar, hero pitch, the How it works panel, report form. Check that "जुनकिरी बल्छ" reads naturally, and "चार कदम" (not चरण, which means a round here) |
| SMS | `sms.token`, `sms.item.*` | 2026-12-29 | Shortened to fit 2 SMS parts (134 characters) |

## Sign-off log

| Date | Reviewer | Keys approved |
|---|---|---|
| | | |
