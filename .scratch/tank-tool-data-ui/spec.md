# Tank Tool Data Cleanup And Reference Redesign

Status: ready-for-agent
Type: spec
Date: 2026-12-27
Source: Grilling session 2 covering Tank Tool normalized vehicle/ordnance data, dagger exceptions, unit notes, and the Reference tab.

## Problem Statement

The ASL Tank Tool is functional, but two areas have accumulated debt:

- The normalized vehicle and ordnance JSON contains redundant and derived copies of data (`raw`/`display` pairs, duplicated armor fields, derived availability, `schema_version`, etc.), while display strings carry raw markup and dagger symbols (`†`) whose meaning is unclear to readers. Exceptions and listing notes are not structured, and one close-defense usage parse is wrong (`7<sup>4</sup>` displays as usage `74` instead of usage `7` from 1944).
- The Reference tab repeats identity information in the header and the Identity group, shows raw concatenated formatting for armor/ammunition/close defense/features, does not show the back-side counter beside the front, uses unhelpful `V`/`O` badges in the list, and renders cryptic note markers and `†` glyphs rather than readable notes, exceptions, and linked multi-applicable notes.

The goal is to keep all non-redundant source and normalized data, discard only reconstructible duplicates, and present the cleaned data in a more readable, game-oriented Reference experience.

## Solution

- Clean up the ASL vehicle/ordnance normalized data under one principle: keep all source/parsed data (including currently unused fields), drop only data reconstructible from normalized fields or strict duplicates/derived copies. Replace raw `notes`/`dagger` markup with structured multi-applicable note references and field-targeted exceptions; remove `†` from data and display.
- Re-run conversion and import so imported ASL game data uses the cleaned schema; update the frontend parser/types and To Hit/To Kill tool consumers.
- Redesign the Tank Tool Reference tab:
  - List rows use the unit's front counter thumbnail (lazy-loaded, fixed small size) instead of the `V`/`O` badge, with a coloured nationality-code fallback if the image is missing/fails; show name and type, not repeated nation text.
  - Detail header shows the front and back counters side by side, name, and compact nation/type badges; remove the duplicated Identity fields.
  - Move Counters, Dates, BPV, RF, and RF notes below Movement in a collapsed metadata section.
  - Show Armor as a Front/Side/Rear × Hull/Turret grid of armor-factor badges, Ammunition as structured chips/rows with depletion numbers and availability dates, and close defense/smoke/features as readable structured stats/chips.
  - Render specific unit note prose, dagger exceptions (with field placement where known), and multi-applicable letter notes as readable linked chips/popups instead of superscript letters and `†`.

## User Stories

1. As a data maintainer, I want normalized vehicle/ordnance JSON to contain no strict duplicate or derived copies, so that the runtime schema is clean and unambiguous.
2. As a data maintainer, I want every non-redundant source/parsed field kept even when the current UI does not display it, so that no information is lost.
3. As a data maintainer, I want `schema_version` removed while in development, so that unused version metadata does not linger.
4. As a data maintainer, I want `special_text` removed as a duplicate derived string, with tool engines reading structured data instead, so that there is one source of truth.
5. As a data maintainer, I want weapon/machine-gun `raw` fields removed where `display`/flags/superscripts/unknown tokens already preserve the meaning, so that redundant markup pairs disappear.
6. As a data maintainer, I want ammunition reduced to normalized type, theater, schedules, dates, and unknown tokens, with raw/display/source/derived availability copies removed, so that display and calculations use structured schedules.
7. As a data maintainer, I want armor flat AF fields, derived status booleans, unarmored aspects, and partial-kind aliases removed, keeping `status`, `cells`, `adjustments`, `issues`, and `warnings` (and raw evidence only for unsupported/flagged records), so that armor has one representation.
8. As a data maintainer, I want size category `name` removed as a derived value while keeping raw/value/nonstandard, so that category naming is derived once in the frontend.
9. As a data maintainer, I want per-unit specific notes to remain in unit game data, so that they are not duplicated into Rules proper.
10. As an editor, I want the shared multi-applicable Chapter H notes to remain in Rules proper with their existing synthetic numbering, so that rule search, links, bookmarks, and proofreading continue to work unchanged.
11. As an ASL player, I want specific note prose rendered in a titled section, so that unit background and rules prose are readable without raw HTML or `†` glyphs.
12. As an ASL player, I want dagger exception prose structured by affected field/section and rendered near that field or as a clearly titled Exceptions section, so that I know what each exception applies to.
13. As an ASL player, I want multi-applicable letter notes rendered as readable linked chips (for example Note B, Note S) that open the shared rule, instead of bare superscript letters and dagger marks, so that I can understand and follow them without decoding symbols.
14. As an ASL player, I want no `†` glyph anywhere in displayed unit data, so that the listing artifact that only pointed to a note is gone.
15. As an ASL player, I want the close-defense usage parsed correctly (`7<sup>4</sup>` as usage 7 from 1944, not usage 74), so that smoke stats are accurate.
16. As an ASL player, I want the imported Tank Tool data to still contain all 547 vehicles and 248 ordnance records after cleanup, so that cleanup does not lose units.
17. As an ASL player, I want the Reference list row to show the unit's front counter thumbnail, so that units are identifiable visually in the game-native way.
18. As an ASL player, I want list thumbnails lazy-loaded at a small fixed size with a coloured nationality-code fallback when missing/failed, so that the dense list stays usable and never shows broken images.
19. As an ASL player, I want list rows to show the unit name and type without repeating nation text, so that rows stay compact and non-redundant.
20. As an ASL player, I want list search, All/Vehicles/Ordnance filter, nation filter, counts, responsive master/detail behavior, and selection persistence preserved, so that the redesign does not regress list usability.
21. As an ASL player, I want the detail header to show the back counter next to the front counter, so that both counter sides are easy to compare.
22. As an ASL player, I want missing/failed counter images to hide cleanly with the error state resetting on unit change, so that no broken image placeholder appears.
23. As an ASL player, I want the detail header to show name, nation, and type once, with the duplicated Identity group removed, so that the card is not repetitive.
24. As an ASL player, I want Counters, Dates, BPV, RF, and RF notes moved below Movement in a collapsed section, so that core combat/movement stats stay prominent while identity metadata remains available.
25. As an ASL player, I want Armor shown as a Front/Side/Rear × Hull/Turret grid with armor-factor badges, with unarmored/partial aspects clearly distinguished and unsupported records showing their issue state, so that armor is glanceable and game-like.
26. As an ASL player, I want Ammunition shown as one structured row/chip per ammo type with a prominent depletion number and availability dates/theater, multiple schedules separated, and unknown tokens flagged subtly, so that ammo read aloud/quickly is much clearer than a pipe-separated string.
27. As an ASL player, I want close-defense/smoke dispensers and features shown as structured readable chips/stats rather than comma-separated raw strings, so that the card looks intentional.
28. As an ASL player, I want absent optional fields hidden and meaningful zeros preserved (for example size 0/Average, armor factor 0), so that empty data does not clutter the card.
29. As an ASL player, I want all notes/exceptions still rendered through the safe RuleContent renderer with the owning module context, so that rule links and markup remain safe and interactive.
30. As an ASL player, I want the Reference tab to stay responsive via container queries with accessible touch targets and keyboard/ARIA behavior, so that the redesign works in docked panels and narrow modals.
31. As a maintainer, I want the ignored pre-normalization backups left untouched for now, so that rollback/source evidence remains available until separately decided.
32. As a maintainer, I want the existing To Hit/To Kill/matrix behavior preserved except for reading the cleaned schema and corrected close-defense parsing, so that data cleanup does not change game calculations.

## Implementation Decisions

### Normalized data cleanup

- Keep all non-redundant data, including currently unused fields: `directory`, `hlink`, `weight`, `radioless`, `crew` fields, `movement.red`/`truck`/`amphibious`, `breakdown.flame`, all `features` flags/tokens, armor `adjustments`, ordnance `special_raw`, `dates` raw/issue, size/target-size `raw`/`nonstandard`, smoke-dispenser `raw`, and machine-gun `value`/`display`/`optional`/`rear`/`superscripts`/`unknown_tokens`.
- Drop only strict duplicates/derived copies:
  - Top level: `schema_version`, `special_text`; replace raw `notes`/`dagger` with structured fields below.
  - Weapons: `weapon.raw`, `secondary_weapon.raw`, `machine_guns.*.raw` (preserve display/flags/superscripts/tokens).
  - Ammo: `ammo[].raw`, `ammo[].display`, `ammo[].sources`, derived `ammo[].availability`, `ammo[].depletion[].raw`, `ammo[].depletion[].date_token`, `ammo[].footnote_markers`.
  - Armor: flat `front_hull`/`front_turret`/`side_hull`/`side_turret`/`rear_hull`/`rear_turret`, derived `supported`/`unarmored`/`partial_unarmored`/`partial_turret_unarmored`/`partial_kind`, `unarmored_aspects`; keep `armor.raw` only when `status === "unsupported"` or `issues`/`warnings` are non-empty.
  - Size/target size: derived `name`; keep `value`/`raw`/`nonstandard`.
- Structured replacements:
  - `note_refs`: ordered list preserving each multi-applicable note reference (rule id/number, letter, superscripts such as `F`/`T`, and any association needed for exceptions); `†` stripped.
  - `exceptions`: list of `{ fields: string[], text: string }` where `fields` identifies the affected Reference field/section (e.g. armor, ammo, to_kill, rf, size, smoke_dispensers) or `general`; preserve original exception prose, strip `†`. Predictable cases are classified automatically; ambiguous targets are reviewed with the user rather than guessed.
- Fix the close-defense usage parse so `7<sup>4</sup>` becomes usage 7 with availability 1944.
- Leave `.pre-normalization.json` backups untouched.
- Re-run the normalizer and local ASL game-data import; update frontend normalized types/parser and tool engines to consume the cleaned schema (To Kill engine must stop relying on removed `special_text`).

### Reference list

- Replace the `V`/`O` badge with the front counter thumbnail (`counterImage`) rendered lazily at a small fixed size (around 32px) with an image error/missing fallback to a coloured nationality code (for example blue `GE`).
- Show unit name and type code on the row; do not show the nation label text separately because nationality remains the filter.
- Preserve existing debounced name search, type filter, nation filter, result count, selection, responsive master/detail container-query layout, scroll-into-view, and accessibility hooks.
- Evaluate density/performance in the dense list; the fallback letter badge remains the mechanism if an image is unavailable.

### Reference detail

- Header: front and back counter images side by side (back is an expected companion; missing/failed hides cleanly and resets state on unit change), name, nation and type compact badges. Remove Name/Nation/Type from the Identity group; remove the Identity group itself.
- Move Counters, Dates, BPV, RF, RF notes below Movement into a collapsed metadata section.
- Armor: Front/Side/Rear columns × Hull/Turret rows with AF number badges; unarmored and partial-unarmored cells visually distinct; unsupported/issue state visible.
- Ammunition: one structured row/chip per ammo type showing type, prominent depletion number, and dates/theater; multiple schedules appear as separate entries; unknown tokens flagged subtly; no raw `|`-separated display.
- Close defense/smoke/features: structured stats and readable chips/labels; no raw comma-string; usage/date shows correctly.
- Notes/Exceptions: specific unit note prose in a titled section; structured exceptions rendered beside affected fields where possible and in a clearly titled Exceptions section; multi-applicable note refs rendered as readable linked chips/popups (e.g. `Note B`) through the existing rule-link/popup seam; no `†` glyphs.
- Empty/absent fields remain hidden; meaningful zero values remain visible.
- Keep all markup through the safe `RuleContent` renderer with owning module context.
- Keep container-query responsiveness, 32px touch targets, ARIA pressed/selected states, and existing screen-reader labels.
- Multi-applicable Chapter H notes stay in Rules proper with current numbering; H.97/H.98/H.99 remain as-is.

## Testing Decisions

- Test external user-visible behavior, not implementation details.
- Data conversion/import verification: normalizer dry-run/regression checks prove the reduced schema keeps every non-redundant field, drops only the listed fields, produces valid structured `note_refs`/`exceptions`, fixes close-defense usage parsing, and re-imports 547 vehicles + 248 ordnance records.
- Frontend unit/component tests:
  - Update existing normalized-unit parsing tests (`aslUnits.spec.ts` prior art) for removed/replaced fields, structured note refs/exceptions, safe RuleContent output, and detail group construction.
  - Update To Hit/To Kill tests (`tankToHit.spec.ts`, `toKill.spec.ts`) to prove engines work from the cleaned schema and remain behaviorally unchanged.
  - Update/add Reference tests (`tankReference.spec.ts` prior art) for counter thumbnails/lazy-load/fallback, no repeated nation text, front+back header images and error reset, collapsed metadata, armor grid, ammo chips, close defense/features formatting, field-targeted exceptions, linked note chips, and absence of `†`.
  - Verify responsive container-query hooks, touch targets, and ARIA/selection behavior remain covered.
- Visual sanity: since the redesign is presentation-heavy, perform a manual browser check of the Reference list and detail on desktop and narrow panels in addition to automated component tests, and iterate if the counter thumbnails look poor in the dense list.
- Backend full suite must stay green if any fixture/import-contract test changes; frontend lint/type-check/test suites must pass.

## Out of Scope

- Tool/table architecture design or generic table normalization (grilling session 3/4).
- IFT or other generic table UI changes.
- Moving specific unit notes into Rules proper or changing multi-applicable note numbering/content.
- Changing To Hit/To Kill game math or adding critical hits/other deferred rules; only schema consumption and the close-defense usage parse bug are in scope.
- Other ASL tools' redesigns (Kill Matrix, To Hit tab UI) beyond schema compatibility.
- Non-ASL systems.
- Deleting pre-normalization backups or committing ignored generated JSON/images.
- Vehicle/ordnance bookmarks/favourites, saved state, or proofreading.
- Changing `†` semantics in source PDFs/text extraction; only normalized data and display change.

## Further Notes

- Current data counts: 547 vehicles + 248 ordnance; all 795 have front and back counter images.
- `†` is the ASL listing dagger pointing to the unit's specific Note; it is a pointer, not content.
- The detailed drop/keep review file used during grilling remains at `.scratch/tank-tool-data-cleanup.md` for reference; the decisions above are canonical.
- Generated ASL data and images are local/gitignored; schema changes require local re-normalization and re-import rather than committed migration data.
