# BCS Formation Manager — refinements and rules alignment

Status: ready-for-agent
Type: spec
Date: 2026-12-26
Source: follow-up grilling session on Formation Manager layout, Support/Artillery rules, roster augmentation, folders, and display preferences

## Problem Statement

The first Formation Manager cut proves the surface and persistence, but several behaviours do not yet match the tabletop rules or the way players organise and track larger games:

- Formation cards are in roster order, use stretched step bars with long MSR labels, and do not show formation colours or distinguish AV from non-AV steps.
- The detail marker area is tall, MSR requires three separate choices, and the Fatigue label is redundant.
- Support currently allows any in-play unit, ignores AV eligibility and Support-only rules, and does not distinguish assigning an independent unit to a formation from assigning it to Support.
- Artillery is tracked as a single editable formation count with an arbitrary cap of five, ignoring the fixed intrinsic artillery printed on each HQ counter and additional generic Arty Points.
- Assigned independent units are not shown in the formation detail or counted in formation step totals.
- Players cannot group in-play formations into folders for large games.
- Players who track markers with physical counters need a way to hide those states in the app to avoid displaying stale or misleading values.
- The roster lacks the per-unit and per-formation data needed for Support eligibility, AV/non-AV steps, intrinsic artillery, and formation colours.

## Solution

Refine the Formation Manager to match BCS rules and tabletop usage:

- Sort formation lists naturally by name; use short colour-coded MSR labels; split formation step bars into equal-width AV and non-AV lines; show formation colours.
- Compact the marker row and cycle MSR with one button.
- Enforce Support eligibility and Support-only handling, include assigned independent units in formation detail and totals, and split intrinsic from assignable artillery without a cap.
- Add per-side player folders stored in the saved Formation state, with folder headers summarising AV and non-AV steps.
- Add a device-local show/hide preference for Fatigue, Artillery, MSR, Prepared Defense, and Done.
- Augment the Arracourt formation roster from the counter sheet with formation colour, intrinsic artillery, and unit AV/support-only/static flags; embed a full roster snapshot in state document version 2 so saved states and future scenarios/save games are self-contained.
- Record BCS-specific vocabulary in a per-System glossary instead of the Olgur core glossary.

## Implementation Decisions

### Sorting and formation presentation

- Sort in-play formation tiles and the Add Formation picker naturally and case-insensitively by formation name within each side. Do not reorder the roster JSON.
- Show MSR as `MSR` in green (Complete), `MSR1` in yellow (Blocked Level 1), and `MSR2` in red (Blocked Level 2) on formation cards and in the detail.
- Show each formation's counter-bar colour as a small stripe/chip on formation tiles, the detail header, and the Add Formation picker.
- Step bars use one shared fixed step-pip width across all tiles and rows instead of stretching pips to fill each card. Short formations show a shorter bar; long formations wrap at fixed row capacity.
- Split formation step bars into two lines: AV and non-AV. A unit is classified as AV if it has a printed AV rating on either counter side. Each line shows its own current/starting step count (`AV`, `Non-AV`).
- A formation's step totals include its in-play intrinsic units and its in-play assigned independent units. Assigned independents use their own AV flag. Waiting units are excluded.
- Support units currently in Support remain on the AV line when they are AV units, and are counted in formation totals.

### Formation detail markers

- Replace the separate marker blocks with one compact row containing the Fatigue stepper (no visible `Fatigue` label), Prepared Defense toggle, single MSR cycling button, and Done toggle.
- The MSR button cycles Complete → Blocked Level 1 → Blocked Level 2 → Complete and shows `MSR` / `MSR1` / `MSR2` in green/yellow/red with full accessible labels.
- Use compact `PD`/icon and `Done`/icon labels with accessible titles/labels.

### Support rules

- Only units with a printed AV rating (`hasAv`) are Support-eligible.
- Eligible Support units for a formation are its in-play AV intrinsic units plus its in-play AV independent units already assigned to that formation. Assignment to a formation and assignment to Support remain separate steps.
- Independent Static units cannot be assigned to a formation.
- Support-only units (`supportOnly`, units with only a Support side) must always be in Support while in play and assigned to a formation. They enter Support automatically when their formation is added or when they move into play/are assigned, and cannot be toggled out of Support or cleared from Support.
- A Support-only independent unit can still be reassigned between formations (Support moves with it) but can never become a real map unit.
- Waiting/not-in-play Support-only units are not in Support.
- No turn-phase procedure enforcement (for example Assignment Phase timing or no unassign-and-reassign in one turn).

### Independent units in formation detail

- In-play independent units assigned to a formation appear in that formation's Units list marked `Assigned`, with step controls and an unassign control.
- Their steps contribute to the formation's overall total and its AV or non-AV line.
- The side Independent section remains the main place to assign/reassign/unassign units.
- Support-section visibility stays as today.

### Artillery

- Roster formations carry `intrinsicArtillery` from the printed HQ counter. It is fixed and not editable in Formation state.
- Formation state stores only assigned generic artillery points; the side pool stores unassigned generic points.
- A formation's usable artillery is its intrinsic value plus assigned generic points. Display intrinsic and assigned separately; only assigned points are editable.
- Remove the per-formation cap of five.
- Removing a formation returns only its assigned generic points to the side pool.
- The side artillery pool remains player-adjustable with +/-.

### Folders

- Folders are player-created, per-side, flat, named groups stored in the Formation state document (and future Scenario/Save-game sections), not in the formation roster.
- Each in-play formation belongs to at most one folder per side, or is Unfiled.
- Support create, rename, and delete folders (unique non-empty names per side); deleting a folder moves its formations to Unfiled. Empty folders persist.
- Formation assignment to a folder is available via a picker/control rather than requiring drag-and-drop.
- Folder membership is stored on the selected formation state; removing a formation from play drops its folder membership, and re-adding it starts Unfiled.
- Folder groups are collapsible; collapsed/open UI state is device-local and not saved.
- Folder group headers show summary counts in the same compact style as the side header: formation count, unit count, and AV and non-AV step totals (current/starting) for the formations in that folder. The Unfiled group header shows the same summary.
- Folders affect only organisation of in-play formation tiles, not Independent or Dead Pool sections or rules.

### State document version 2

- Bump the Formation state document to version 2. No migration code: old/incompatible state is discarded with the existing tolerant-load warning behaviour.
- Version 2 embeds a full, self-contained roster snapshot in the state document. The snapshot is authoritative when loading that saved state, so later roster edits do not silently mutate old saves. It includes roster ID/name, sides, formations with colour and intrinsic artillery, and units/independents with steps and AV/support-only/static flags.
- The current single-slot Formation Manager still opens from an active module and writes the snapshot on Save. Standalone Scenario/Save-game loading without the module is out of scope; the state shape is ready for it.
- State shape includes per-side folders, folder assignment per formation, intrinsic vs assigned artillery, support rules, and embedded snapshot.
- No database schema migration is required; state remains JSON in `tool_states.content`.

### Display visibility preferences

- Add a tool-local settings popover in the Formation Manager header offering toggles for Fatigue, Artillery, MSR, Prepared Defense, and Done; default all visible.
- Store this configuration device-locally (`localStorage`, Olgur preferences), not in Formation state or Scenarios/Save games. It is device-wide for the Formation Manager tool.
- Hiding a category hides its detail controls, card badges, and related UI (side artillery pool when Artillery hidden; Clear Done and Done dimming when Done hidden). Stored values remain untouched and reappear when re-enabled.
- Do not build a unified tool-settings modal/tab registry now.

### Roster data augmentation

- Extract from `backend/data/bcs/Counters/arracourt_front.jpg` and `arracourt_back.jpg`:
  - formation `color` from the counter bar,
  - formation `intrinsicArtillery` from the HQ counter printed value,
  - unit `hasAv`, `supportOnly`, and `static` flags.
- Counter conventions used during extraction: front side is Move side (Deployed side if no back); top-row formation-name informational counters are ignored; Support side is marked by bottom-row `Support`; Support-only units have no non-Support side; HQ/Combat Trains are metadata sources, not tracked units.
- Do not extract combat values (MA, Action Rating, ranges, unit symbols/hard flags) into the roster.
- Frontend roster parser validates the new fields and defaults missing boolean flags to false; state load tolerates missing snapshot fields as appropriate.

### Glossary and domain docs

- Keep root `GLOSSARY.md` for Olgur core vocabulary.
- Add BCS-specific vocabulary in `docs/glossary/bcs.md` (Formation roster, Formation state, Formation, Support, Support-only, Intrinsic artillery, Arty Point pool, Formation colour, Folder, MSR, Prepared Defense, Fatigue).
- Update `docs/agents/domain.md` to direct agents to read the root glossary and the active System's glossary under `docs/glossary/<system>.md`; create ASL's glossary lazily when needed.

## Testing Decisions

- Frontend pure state/roster tests:
  - parser accepts/validates colour, intrinsic artillery, unit flags, and defaults; rejects malformed values;
  - Support eligibility filters AV only, excludes unassigned/waiting/static, locks Support-only in Support, auto-supports Support-only on add/arrival/assignment;
  - formation totals and AV/non-AV split include assigned in-play independents and exclude waiting units;
  - intrinsic/assigned artillery split, no cap, removal returns assigned only, save/load;
  - version 2 document round-trip with embedded roster snapshot; older/malformed versions start empty with warning; folders CRUD/assignment, folder membership loss on formation removal, folder summary counts.
- Frontend store tests for new transitions and embedded snapshot persistence.
- Surface/component tests for sorting, MSR labels/colors/cycling, compact marker row, equal-width AV/non-AV step lines, formation color, assigned independents rows/totals, folder UI and headers, and visibility toggles (hidden controls/badges, stored values preserved, local storage).
- Add or update roster fixture data and tests. Full frontend unit tests, type-check, lint, and build pass. Backend is unchanged except data file; run backend tests if any backend files change.

## Out of Scope

- Standalone Scenario/Save-game loader opening a Formation Manager without the active module.
- Database migrations or data preservation for saved state (pre-production; discard stale state).
- Extracting combat values or adding HQ/Combat Trains as tracked units.
- Turn/phase tracking, Assignment Phase enforcement, or rules automation.
- Unified tool-settings modal/tab registry.
- Drag-and-drop folder management.

## Further Notes

- Existing migration `2026_11_27_000000_enforce_single_core_module` is unrelated to these changes.
- The previous Formation Manager first-cut spec remains in `.scratch/formation-manager/spec.md`.
