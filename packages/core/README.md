# @junkiri/core

The heart of Junkiri: **pure TypeScript domain logic**, with no I/O, no UI and no network. The same code runs on phones, in the office console and on the server.

**Status:** planned. Build this first, with tests.

## What lives here

| Module | Responsibility |
|---|---|
| `events` | Event envelope, event types and payload schemas (validated at the edges) |
| `projections` | `(events) → view` functions: family list, decision queue, ward totals, stock ledger, next round, public totals, authority totals |
| `duplicates` | Finds possible duplicate families. Never merges |
| `priority` | Orders families: nothing received first, then need points |
| `rounds` | Matches stock to families and shows the shortage before tokens go out |
| `tokens` | Generates and checks token codes |
| `access` | The role × action and role × field tables from [docs/ecosystem.md](../../docs/ecosystem.md), as data plus a `can()` check |
| `privacy` | Builds public and authority aggregates and applies the small-ward rule |

Event types and sync rules: [docs/architecture.md](../../docs/architecture.md).

## Duplicate matching

The goal is to point a person at records that may be one family, across English and Nepali spellings.

1. **Normalise names:**
   - Transliterate Devanagari to Latin, then lowercase and strip punctuation.
   - Expand common short forms (`Pd.` → Prasad, `Bdr.` → Bahadur), and treat single initials as matching any name with that first letter.
2. **Fold sounds** that are spelled many ways: `v/w → b`, `sh/ṣ → s`, `aa → a`, `ee/ii → i`, `oo/uu → u`, `ou → au`, and a final `y → i`. This makes Bishnu and Vishnu, and Chaudhary and Chaudhari, compare as equal.
3. **Collect signals:**

   | Signal | Strength |
   |---|---|
   | Same phone (after removing `+977` and spaces) | Strong |
   | Same ward and tole (normalised) | Medium |
   | Name similarity at least 0.85 (Jaro-Winkler on folded tokens, any word order) | Medium |
   | Same family size | Weak |

4. **Flag** when the phone matches, or when the ward is the same, the name similarity is at least 0.85, and the tole or the family size also matches.
5. **Output:** a `duplicate.flagged` event with the pair and the reasons. Nothing else changes.

## Priority

- **Eligible families:** registered (and confirmed, if the palika requires it), not removed.
- **Order, in sequence:**
  1. Number of rounds already received, lowest first. So families with nothing always come first.
  2. Need points, highest first.
  3. Registration order (server `seq`).

Default points, a starting suggestion that each palika sets for itself:

| Need | Points |
|---|---|
| House destroyed | 30 |
| Living away from home | 20 |
| House damaged | 15 |
| Lost its food stock | 15 |
| Person with a disability | 15 |
| Child under 5 | 10 |
| Person aged 65 or over | 10 |
| Pregnant or new mother | 10 |

The points table is versioned through `rules.points_changed`. A round records which version it used.

## Rounds

- **Input:**
  - stock on hand, minus what open tokens have already reserved;
  - package definitions (items per family, which may vary with family size);
  - eligible families in priority order.
- **Output:** the allocation per family, plus the **shortage** per item, both computed before any token is issued. Issuing tokens reserves the stock, so the same goods cannot be promised twice.

## Tokens

- **Alphabet:** `23456789ABCDEFGHJKMNPQRSTUVWXYZ`, 31 characters with no `0 O 1 I L`.
- **Format:** `ABC-DEF`, which is 5 random characters plus a check character (weighted mod 31), so any single mistyped character or swapped pair is caught offline.
- **Input:** case-insensitive, and spaces and dashes are ignored.
- **Scope:** codes are unique within a palika and are never reused.

This resolves the report's mixed formats (`HKM-374` and `V7E-NKK`).

## Testing

Every rule above has unit tests, including:
- two offline devices;
- the same family spelled in English and Nepali;
- a token used twice;
- stock too low;
- removing and restoring a family;
- a points-table change between rounds;
- the small-ward rule.

```bash
npm test -w packages/core
```
