# 02: Reference detail header, metadata, and notes/exceptions layout

**What to build:** Redesign the Tank Tool Reference detail card structure: show front and back counters side by side in a compact header with name and nation/type badges, remove the duplicated Identity group, move Counters/Dates/BPV/RF/RF notes below Movement into a collapsed metadata section, and present specific notes, structured exceptions, and linked multi-applicable note chips cleanly.

**Blocked by:** 01: Clean normalized unit schema with structured notes and exceptions

**Status:** resolved

- [x] Detail header shows the front counter and expected back counter side by side; missing/failed images hide cleanly and error state resets when unit or filename changes.
- [x] Header shows name plus compact nation and type badges once; the duplicated Identity group is gone.
- [x] Counters, Dates, BPV, RF, and RF notes appear below Movement in a collapsed-by-default metadata section; absent fields remain hidden.
- [x] Specific unit note prose renders in a titled section via the safe RuleContent renderer with the owning module context.
- [x] Structured exceptions render beside affected fields where placement is available and in a titled Exceptions section; general exceptions remain visible; no `†` glyphs appear.
- [x] Multi-applicable note references render as readable linked chips/popups (for example Note B, Note S) opening the shared Rules content, not bare superscript letters.
- [x] Existing reference selection, back button, responsive container-query split behavior, touch targets, and ARIA/test hooks remain intact.
- [x] Reference component tests cover the new header/counters/error reset, collapsed metadata, notes/exceptions rendering, linked note chips, and safe RuleContent behavior.

## Comments

Redesigned `TankUnitDetail.vue` detail header/body: front + expected `{slug}_back.png` counters side by side with independent hide-on-error and reset on unit/filename/slug change; compact name/nation/kind/type header with Identity group removed; collapsed `<details>` Metadata group below Movement (ordnance after Weapon); titled `Unit Note` section; linked `note_refs` chips via `{{L:rule#label}}`/`RuleContent` preserving superscript/dagger/struck in ARIA/data; field-placed and titled Exceptions. Updated `units.ts` helpers/types, reference/detail-group tests, and `asl-tank-tool.md`. Frontend checks: 121 files / 1825 tests, type-check, lint pass.
