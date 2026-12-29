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
| SMS | `sms.token`, `sms.item.*` | 2026-12-29 | Shortened to fit 2 SMS parts (134 characters) |

## Sign-off log

| Date | Reviewer | Keys approved |
|---|---|---|
| | | |
