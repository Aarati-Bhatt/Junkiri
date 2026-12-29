# AGENTS.md: apps/volunteer

These rules add to the root [AGENTS.md](../../AGENTS.md).

## Rules

1. **Offline is the normal case, not an error.**
   - Never show a spinner that waits on the network to finish a user action.
   - Every action writes an event through `packages/sync` and returns at once.
2. **Never block the first record.** When a possible duplicate appears, save it, show a calm notice, and let the office decide.
3. **No destructive actions.**
   - Volunteers cannot remove, merge or edit synced records. They can only *propose* a removal, with a reason.
4. **Show what is unsent.** The sync status ("1 record waiting to send") is always visible on the ward list.
5. **Minimum personal data on screen.**
   - Phone numbers are masked to the last 3 digits.
   - Token codes appear only while the volunteer is typing one in during hand-over.
6. **Daylight theme only.** Set the Daylight mode of the Theme tokens for the whole app: no glow except the "next action" hint, no motion, 48 px minimum touch targets.
7. **Performance budget:** keep the first-load JavaScript under 200 KB gzipped.
   - No chart, animation or date libraries. Use `packages/i18n` for dates and numbers.
   - Check bundle size when adding any dependency.
8. **Both languages.** Long Nepali labels must fit at 360 px width without clipping. Test both languages.

## Tests

- **Playwright, offline:** run with `context.setOffline(true)` for register, hand over and restart-the-app flows. Assert that records persist and appear in the outbox.
- **Two-device scenario:** two browser contexts register the same family and redeem the same token while offline, then come online. Assert that the duplicate and the conflict are flagged, and that nothing is merged or lost.
- **Unit tests** for any formatting or validation helpers.

## Design source

Figma component set **Volunteer phone** (node `24:2305`): steps 1–6 show the list, register, saved offline, synced with a duplicate notice, the office decision (office side) and the decided state.
