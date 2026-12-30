# AGENTS.md: packages/i18n

These rules add to the root [AGENTS.md](../../AGENTS.md). Use the `nepali-reviewer` agent to check Nepali copy.

## Rules

1. **Every key exists in both `en` and `ne`.** A test fails if a key is missing or empty in either language.
2. **Unreviewed Nepali stays visible.**
   - When you add or change a Nepali string, add its key to [REVIEW.md](REVIEW.md) with today's date.
   - Remove it only when a human reviewer signs it off.
3. **Use the glossary terms**, such as वडा, टोल, घरमूली, राहत, टोकन and चरण. Do not invent synonyms for the same concept.
4. **No machine translation pasted as final.** A draft is fine if it is listed in REVIEW.md.
5. **Keep strings short.**
   - Volunteer screens are 360 px wide.
   - SMS has length limits, enforced by `src/sms.test.ts` and `src/messages.test.ts`. Build SMS text only through `src/sms.ts`, so the console preview and the server send the same words. `src/text.ts` and `src/sms.ts` stay free of React: the server imports them.
6. **No personal data in strings.** Use interpolation (`{{name}}`), and never build messages with real examples.
7. **Avoid characters the fonts lack.** Anek Devanagari has no middle dot `·`, so use commas or `।` in Nepali.
