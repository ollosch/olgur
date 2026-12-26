# BCS Formation Manager — round 2: Support types, counter archive, and UI refinements

Status: complete
Type: spec
Date: 2026-12-26
Source: follow-up grilling session on Support rules/data, full BCS counter extraction, and Formation Manager layout

## Problem Statement

Round 1 made the Formation Manager rules-aware, but follow-up use exposed several issues and a larger data-maintenance problem:

- Support-only unit `773 TD Bn` appears in both the Support section and the regular `Units` list even though it is not a Real unit while in Support.
- Formation cards show only `Support N`, not the BCS Support types (`Red`, `Limited`, `Stand-Off`); the roster has no Support-type data because AV colour was never extracted.
- The roster holds only a few manually-maintained fields. Future BCS games will bring roughly twelve more counter sheets, so re-scanning images every time a new field is needed is not sustainable; a reusable raw archive and roster-compilation pipeline is required.
- Cards, detail headers, headers/folders, and artillery controls use too much space and duplicate information.
- Unit rows lack centered step counts, aligned step pips, a consistent badge slot, and a dedicated edit mode for Waiting/Arrivals controls.
- Dead Pool rows cannot open the dead unit's Formation detail.
- Adding formations requires reopening the modal for every single formation.

The reported `691 TD Bn` Support bug was a UI-discovery mistake, not an eligibility bug: it is a normal two-sided Limited AV independent and is already Support-eligible once assigned. No eligibility change is needed.

## Solution

- Keep the BCS-aligned Support rules unchanged and fix the duplicate display by showing in-Support units only in the Support section.
- Introduce per-unit Support types (`Red`, `Limited`, `Stand-Off`) derived from counter AV colour and show distinct Support types on formation cards.
- Extract the complete Arracourt counter data (units, HQs, Combat Trains; no markers) into a raw counter archive, document the extraction method for future games, and compile the lean Formation roster from that archive via a backend command. Add computed Support type to the runtime roster; keep combat values, HQs, Combat Trains, and Breakthrough flags in the raw archive only.
- Bump the Formation state document to version 3 so the embedded roster snapshot includes Support type; discard old state with the existing tolerant-load warning.
- Compact headers, folder title bars, cards, and detail controls; use component-level container queries where responsive behavior is needed.
- Add transient detail edit mode for Waiting/Arrivals controls, make Dead Pool rows open formation detail, and keep the Add Formations dialog open for multi-add.

## Implementation Decisions

### Support rules and 773 display resolution

- BCS rules verified: any unit with a printed AV rating can be assigned to Support (BCS 1.5); Support-only units cannot exit Support to become Real and must remain in Support while their Support side is showing (BCS 1.5.b, 1.5.c); Support marker types are Red, Limited, and Stand-Off, with Light AV treated and marked as Limited (BCS 1.5.e); Independent Static units cannot be assigned to a Formation and therefore cannot use Support (BCS 1.1.h, 2.3.e). Arracourt has no game-specific Support restriction.
- Keep current eligibility and lifecycle rules unchanged: eligible Support units are in-play AV intrinsic units and in-play AV non-Static independents assigned to that Formation; Support-only units auto-enter Support and stay locked there while in play/assigned; waiting Support-only units are not Support; reassigning a Support-only independent moves Support with it.
- Exclude **all** units currently in Support from the regular `Units` list, not only Support-only units; they appear only in the Support section. Thus `773 TD Bn` appears only in Support while in Support, and would appear in `Units` only if it left Support (which Support-only units cannot do while in play).
- Support units remain included in formation unit counts and AV/Non-AV step totals. The detail `Units` section count reflects the rows shown there (non-Support in-play units).
- No direct Support button on unit rows; keep the single Support picker (`Assign support` / `Edit`) as the entry point.

### Support type data model and state version 3

- Add `supportType` to every roster unit/independent: `"red" | "limited" | "standOff"` for units with `hasAv: true`; absent/null for non-AV units. The roster parser requires a valid Support type when `hasAv` is true and rejects a non-null value on non-AV units.
- Support type is derived from the unit's Support side when a Support-labelled side is printed; otherwise from its AV side (front, falling back to back), e.g. `200 '88' Co` → Stand-Off from its back side. Light AV (`light` in raw data) normalizes to `limited` for roster `supportType`.
- Include `supportType` in the embedded roster snapshot and bump `FORMATION_STATE_VERSION` from 2 to 3. No migration code: old version-2 state is rejected/discarded with the existing tolerant-load warning behavior (pre-production rule).

### Counter archive, extraction documentation, and roster compiler

- Raw counter data lives locally/gitignored alongside the scans at `backend/data/bcs/Counters/arracourt_counters.json`. It is an archive only: not imported by Laravel, not read by the frontend, and has no runtime parser.
- Raw top-level shape supports multiple sheets per game and future games:
  ```json
  {
    "rosterId": "arracourt",
    "sources": [
      { "id": "sheet-1", "front": "arracourt_front.jpg", "back": "arracourt_back.jpg" }
    ],
    "counters": [
      { "id": "773-td-bn", "kind": "unit", "sheetId": "sheet-1", "sideId": "allies", "formationId": "79-inf-div", "name": "773 TD Bn", "front": {}, "back": null }
    ]
  }
  ```
- Counter records cover `kind: "unit" | "hq" | "combat-trains"`, with `id` matching the roster id where applicable (`<formationId>-hq`, `<formationId>-combat-trains` otherwise), `sideId`, `formationId` (`null` for independents), `name`, `sheetId`, and side objects. No markers (including Support markers) and no top-row informational counters.
- Each `front`/`back` side object holds: `designation`, `parentFormation`, `unitSize`, `symbol`, `hard`, `steps`, `av: { value, type: "red" | "limited" | "light" | "standOff" } | null`, `actionRating`, `range` (explicit number; omitted printed range = 1), `movement: { value, mode: "tac" | "leg" | "truck" } | null`, `assaultCapable`, `breakthrough`, `supportLabeled`, `static`, `commandRadius`, `intrinsicArtillery`, `activationRoll`. Blank/single-sided reverse is `null`. Front/back layout is mirrored and some counters are single-sided.
- Arracourt extraction scope is exactly 138 counters: 108 combat/independent units, 15 HQs, and 15 Combat Trains. All `breakthrough` values are false in Arracourt; Breakthrough remains a raw-only per-side boolean until a runtime feature needs it.
- Add a per-game roster manifest, `backend/data/bcs/Counters/arracourt_roster_manifest.json`, containing roster `id`/`name`, `counterArchive`, and sides with `id`/`name` plus formations with `id`/`name`/`color`. Formation colours and display names stay authoring metadata, not inferred from scans.
- Add reusable backend Artisan command `formations:compile` (analogous to `tables:compile`) reading the manifest + raw archive and writing the lean `<game>_formations.json` (default output `backend/data/bcs/arracourt_formations.json`). It joins counters by `formationId`, builds formation `units` from `kind: "unit"` counters and side `independents` from `formationId: null` counters, preserves archive order for units and manifest order for formations/sides, excludes HQ/Combat Train counters from tracked units, and derives:
  - `steps` from the front side (validate back steps match when present);
  - `hasAv` true if either side has an AV rating;
  - `supportOnly` true when the unit has a Support-labelled side and no regular side;
  - `static` true if either side is Static;
  - `supportType` via the Support-type rule above;
  - formation `intrinsicArtillery` from the formation's HQ front value (missing printed value = 0).
- Compiler fails loudly on missing manifest/archive data, duplicate IDs, unknown/mismatched side or formation references, missing formation HQ counter, invalid required fields, or front/back step mismatch. Tests use checked-in fixtures, not the gitignored data.
- Regenerate `arracourt_formations.json` from the archive/manifest. The lean runtime roster remains the only roster consumed by Olgur; only `supportType` is promoted into it. Full counter extraction is implemented in this round for Arracourt only; the schema, command, and extraction guide are game-agnostic for future games.
- Document the full extraction method and counter conventions in `docs/reference/bcs-counter-extraction.md` so future agents can repeat the process for other BCS games.

### Panel header and folder sections

- Above component-small width, side header uses compact stats: `2 fm · 16 u · 15/18 AV · 58/58`, in that order. Abbreviations are invariant (`1 fm`, `1 u`); the trailing `/` pair is visually unlabeled for Non-AV steps, with a full accessible label/title (`2 formations, 16 units, AV 15 of 18 steps, Non-AV 58 of 58 steps`). The side header does not keep the previous fuller format.
- Folder title bars show only folder name + compact summary `1 fm · 12 units` (`1 unit` / `12 units` singular/plural); remove AV/Non-AV step counts. Unfiled header follows the same rule.
- Hide side-header and folder-title stats entirely below the smallest component breakpoint. No manager-wide breakpoint tiers are introduced.

### Responsive behavior

- Formation cards keep the existing `repeat(auto-fill, minmax(140px, 1fr))` grid; card internals are identical at all card widths (status row scrolls horizontally if needed).
- Use component-level CSS container queries:
  - side/folder header stats hidden when the header's own container is `< 220px`, visible as compact stats at `≥ 220px`;
  - detail unit-row step pips stay inline to the right of the unit name at row container `≥ 240px` and drop below the name at `< 240px`;
  - detail/unit action buttons remain 28px at all widths (do not shrink touch targets).

### Formation cards

- Line 2 replaces the overall step count with separate labeled counts: `AV 15/18 · Non-AV 43/45`; no overall total.
- Lines 3/4 keep only the two pip-bar rows (`AV` row first, `Non-AV` second), removing `AV`/`Non-AV` text labels and counts; keep descriptive aria labels.
- Status line keeps `Fatigue`, `PD`, `Artillery`, `MSR`, and `Done` pills (subject to existing display visibility preferences) on one nowrap row; if pills overflow card width use horizontal scroll rather than wrapping. Artillery shows only the usable total sum (drop the `intrinsic+assigned` split). Remove the `Support N` badge.
- Add a Support-type line below the status pills: distinct types of units currently in Support, comma-separated in canonical order `Red, Limited, Stand-Off`, deduped; hidden entirely when Support is empty; no count; include Support unit names in title/aria-label.
- Remove the bottom folder row and do not show the folder name on the card. Place a dedicated folder icon button at the card's top-left below the colour stripe, with 28px touch target; clicking it opens the folder dialog without selecting the formation; keep accessible label/title.

### Formation detail

- Header line 1 becomes `In play · AV 15/18 · Non-AV 43/45` (no overall total). Remove the two `FormationStepLines` rows from detail entirely.
- Add an edit button (pencil icon) in the detail header top row next to the close `X`, always visible with `aria-pressed`.
- Artillery row: remove visible `Artillery`, `Intrinsic`, `Total`, `Pool`, and `Assigned` labels. Show left-to-right: crosshair icon → stepper with `+` button, assigned value button (opens move-artillery dialog), `−` button → `+` symbol/icon followed by `INTRINSIC_VALUE : TOTAL` (e.g. `+ 4 : 7`), with the total styled bold/highlighted like unit `6 / 6` step counts. Intrinsic value is display-only; the unassigned pool count moves to the side panel only, with pool/assigned details still in the stepper's tooltip/aria-label.
- Unit list: exclude all units currently in Support from `Units` (they appear only in Support); center the per-row step count `6 / 6` in its own column; pips sit to the right of the name in horizontally aligned bands (below name below 240px container); `Assigned` badge moves into the same inline badge slot as `Dead` immediately after the name (Dead then Assigned if both).
- Edit mode: transient UI state for the open detail, default off, resets on close or formation change, not persisted. It reveals only the per-row `Move … to waiting` clock button on intrinsic in-play rows and the `Waiting / Arrivals` section (with `Into play`); both hidden when edit is off. Step steppers, Support, markers, artillery, remove-formation, and independent Unassign remain always available and are not gated by edit mode.
- Existing display visibility preferences continue to hide/show Fatigue, Artillery, MSR, Prepared Defense, and Done controls and badges.

### Dead Pool

- Derived Dead Pool entries for dead in-play assigned independents carry their assigned formation id so their row can open that formation; intrinsic dead entries already carry their formation id.
- Clicking a Dead Pool row with a formation id selects that formation and opens its detail (same detail selection behavior as a tile). No scrolling/focusing of the dead unit and no edit mode.
- The `+1` restore button stops propagation and only restores one step.
- Unassigned independent dead rows have no formation view and are not clickable; restore remains available. Rows are keyboard accessible.

### Add formations dialog

- Clicking a formation adds it and keeps the dialog open; the added formation disappears from the available list immediately and the side `+ N` availability count updates live. When none remain, the empty message shows.
- Close button, Escape, and backdrop dismiss the dialog. Adding does not auto-select the newly added formation.

### Glossary and documentation

- Glossary: `docs/glossary/bcs.md` records Support types (Red, Limited, Stand-Off; Light → Limited), clarified Support/Support-only, Breakthrough AV, and Counter archive vocabulary.
- Reference docs: update `docs/reference/frontend*` for roster `supportType`, state v3, card/detail/header/folder layout, edit mode, container queries, Dead Pool click, and multi-add dialog; update `docs/reference/backend.md` with the compiler command and fix its stale roster schema description (colour, intrinsic artillery, unit flags, Support type).
- Add `docs/reference/bcs-counter-extraction.md` documenting HOW to extract counters for future games; link it from backend docs and the docs map.

## Testing Decisions

- Backend compiler tests: fixture counter archive + manifest compile to expected lean roster (including `supportType`, flags, intrinsic artillery, ordering, independent grouping); command writes output/default path; failure cases (duplicate IDs, missing HQ, orphan units, unknown side/formation, invalid fields, step mismatch) exit failure with clear errors. Run full backend suite via `docker exec olgur-workspace-1 composer test` (coverage, type coverage, lint, PHPStan must pass).
- Raw extraction validation (manual/scripted against gitignored data): valid JSON; 138 counter records with 108 `unit`, 15 `hq`, 15 `combat-trains`, no markers/top-row counters; every record has `sheetId`; all roster unit/independent ids covered plus HQ/CT ids; compile output regenerates the Arracourt roster with matching formation colours/intrinsic artillery and valid Support types for all 46 AV units/independents (44 formation + 2 independent, including the 6 AV Support-only formation units; 40 non-Support-only = 38 formation + 2 independent).
- Frontend pure/roster/state/store tests: `supportType` parsing/rejection/defaults; state document v3 round-trip with snapshot including Support type; version-2/malformed rejection warning; Support display exclusion doesn't change eligibility/locking or aggregate totals; Dead Pool derived formation id for assigned independents.
- Frontend component/surface tests: card counts/pips/status/Support-type line/folder button and no folder footer; detail header/artillery row/Units exclusion/centered counts/badge slot/container-query classes; edit mode toggle/reset/gating; header/folder compact summaries and singular/plural; Dead Pool row click/+1 isolation/non-clickable unassigned; multi-add dialog stays open and updates available list; visibility preferences still work. Assert responsive markup/classes/container-query markers because jsdom does not compute CSS layout.
- Full frontend unit tests, type-check, lint, and build pass.

## Out of Scope

- Changing Support eligibility or lifecycle rules; adding an inline Support button on unit rows.
- Extracting markers or Support marker counters; extracting the three future BCS games now (only Arracourt extraction is in this round).
- Adding HQs, Combat Trains, combat values (MA, AR, range, etc.), or Breakthrough to the runtime roster or Formation Manager UI; importing the raw archive at runtime.
- Migrating version-2 Formation state or preserving stale data.
- Manager-wide responsive breakpoint tiers; changing card grid behavior; auto-selecting newly added formations.
- Turn/phase tracking, Assignment Phase enforcement, or other rules automation.

## Further Notes

- Round 1 spec and tickets under `.scratch/formation-manager-refinements/` remain historical and unchanged.
- Raw counter archive and roster files under `backend/data/` are gitignored/local-only; the extraction guide, manifest, compiler command/tests, and fixture data must make the process reproducible.
- `691 TD Bn` is not a bug; the Support eligibility model already includes it.
- Raw `av.type` preserves `light` for faithful future-game extraction; roster `supportType` normalizes `light` to `limited`.
