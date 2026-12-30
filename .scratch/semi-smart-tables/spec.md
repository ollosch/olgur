# Semi-Smart Tables And Slim Tank Tool

Status: ready-for-agent
Type: spec
Date: 2026-12-30
Source: ADR-0003 (`docs/adr/0003-table-model.md`) and owner direction in the ADR discussion, updated by the Table modifier buckets decision moved from `.scratch/next-features.md`.

## Problem Statement

The generic Table surface is passive reference content. It cannot express the selectable additive modifiers readers actually use at the table, so useful tables such as To Hit and To Kill live outside the Table model in tool-specific TypeScript code, while other tables are either passive generic content or ad hoc tool code.

The Tank Tool currently owns a full To Hit process: wave of Attack Conditions, case exclusions, unit-exception classification and refusal, a validation report, and combined per-shot kill output. That logic is expensive to maintain and least reliable exactly on edge cases (special dice, Chapter H exceptions, unmodeled unit rules). Players already perform To Hit as a modifier checklist ending in one sum, so the rules-engine treatment does not earn its complexity. The same distinction applies across all tables: tables that fit additive modifier summing should be data-driven semi-smart tables; only tables whose logic exceeds that model should get dedicated code.

## Solution

Introduce the semi-smart basic table model as the default for all database-backed tables: a Table is stored as Game data, rendered by the generic Table surface, and may contain selectable Modifier entries whose signed numeric values contribute to named **Modifier buckets** (for example Firepower or Die Roll Modifier). Clicking a Modifier adds it to its matching bucket, and the reader sees the bucket sums. Generic Tables support only Modifier buckets; there is no other logic beyond this UI chrome, with no cross-referencing, column resolution, dependent visibility, auto-selection, conditional logic, or rules evaluation.

Make the ASL To Hit and To Kill tables basic semi-smart Tables. They appear in the Table picker alongside other active Tables, with their reference grids, notes, rule links, and selectable additive modifier rows.

Slim the Tank Tool to a vehicle/ordnance reference browser plus the narrow given-hit To Kill ratio calculator. Remove the full To Hit engine, Attack Conditions, target type/size controls, exception guard, validation report, and combined per-shot output. Keep vehicle/ordnance browsing, quick actions, and the given-hit TK ratio facing/aspect output.

Move the ASL Infantry Fire Table (IFT) out of the generic database Table path and into a complex table owned by its own code, preserving its current display, notes, rule links, and table-picker presence. The IFT is the reference example of a complex table; its future FP/DRM logic can live in that code module.

## User Stories

1. As a reader, I want every basic Table to use one consistent Table surface, so that learning one table interaction teaches me all of them.
2. As a reader, I want selectable Modifiers in a semi-smart Table, so that I can enable the ones that apply to my current situation.
3. As a reader, I want toggling a Modifier to immediately add or remove its numeric value from the appropriate total, so that I do not have to re-add the list by hand.
4. As a reader, I want separate named totals/buckets when a table tracks different quantities, so that unrelated sums do not get mixed together.
5. As a reader, I want to clear all selected Modifiers in a table, so that I can quickly reset and start a new calculation.
6. As a reader, I want non-numeric and purely descriptive entries to remain passive reference content rather than fake selectable Modifiers, so that the table does not imply arithmetic it cannot perform.
7. As a reader, I want the generic Table renderer to never auto-select, conditionally hide, resolve, or cross-reference entries, so that the displayed sum always reflects only what I explicitly chose.
8. As a reader, I want rule links, note markers, captions, styles, and grid highlighting to keep working in semi-smart Tables, so that interactive tables retain the reference quality of current Tables.
9. As a reader, I want my Modifier selections to be session-local and to reset when the displayed Table or System changes, so that stale selections never leak into another table.
10. As a keyboard and screen-reader user, I want Modifier toggles to expose pressed state, accessible names, and announced total changes, so that I can use semi-smart Tables without a pointer.
11. As a table author, I want to declare Modifier values, total/bucket assignments, and citations as table source data, so that adding a basic Table requires no bespoke frontend component.
12. As a table author, I want table compilation to reject invalid additive definitions such as unknown buckets, duplicate ids, or non-integer contributions, so that broken table data fails before import.
13. As a maintainer, I want retired context/picker metadata removed from the basic Table contract, so that the schema does not carry a second, rejected interaction model.
14. As a reader, I want the To Hit Table to show the Chapter C base/range tables, modifiers, notes, and rule citations with selectable additive Modifier rows, so that I can sum the relevant TH#/DRM entries myself.
15. As a reader, I want the To Hit Table to make no assumptions about gun, ammo, range, target, exceptions, or final probability, so that it is a trustworthy mnemonic rather than a rules authority.
16. As a reader, I want the To Kill Table to show the Chapter C TK listings, Case D charts, unarmored values, notes, and rule citations in the Table surface, with selectable additive Modifiers where the printed table provides them.
17. As a reader, I want TH and TK to be found, selected, and searched like other active Tables, so that the Table picker remains the single entry point for basic tables.
18. As a Tank Tool user, I want the reference view to keep browsing vehicles and ordnance with search, filters, counters, details, notes, exceptions, and quick actions, so that the slimmed tool remains a full vehicle browser.
19. As a Tank Tool user, I want the calculator view to choose an attacker and target vehicle, range, ammo, and Hull Down, so that I can calculate given-hit To Kill ratios without configuring a weapon profile or attack conditions.
20. As a Tank Tool user, I want facing/aspect tiles that show the given-hit To Kill percentage, Final TK#, and result thresholds, so that the core kill comparison stays available.
21. As a Tank Tool user, I want quick actions in the reference view to set the calculator attacker or target, so that moving between browsing and calculation stays fast.
22. As a Tank Tool user, I want unsupported guns, ammo, missing/unsupported armor, or missing TK data to produce clear unavailable reasons, so that the calculator never invents a ratio.
23. As a Tank Tool user, I want no Include To Hit toggle, Attack Conditions, TH colour, weapon profile, target type/size, exception refusal, or per-shot result anywhere in the tool, so that the tool clearly stays a given-hit TK calculator.
24. As a Tank Tool user, I want the Tank Tool to resolve TK ratios from the active TK Table's structured data, so that the table content and the calculator do not drift into two separate sources of truth.
25. As a Tank Tool user, I want a clear unavailable state when the TK Table is not active or usable, so that missing Game data is visible instead of silently replaced.
26. As a reader, I want the IFT to remain available from the Table picker with the same matrix, notes, FP modifiers, DRM list, rule links, and highlighting, so that moving it to the complex table class is not a regression.
27. As a maintainer, I want the IFT to be implemented as a complex table with its own code and component, so that future FP-column resolution and DRM logic has a natural home outside the generic renderer.
28. As a maintainer, I want the generic Table schema and renderer to remain declarative, so that complex table logic does not leak into basic Tables.
29. As a maintainer, I want the full To Hit engine, exception classifier, validation report, Attack Conditions controls, and per-shot matrix plumbing removed rather than left dormant, so that dead rules-engine code does not confuse future work.
30. As a maintainer, I want the glossary, ADR, and frontend/backend reference docs to describe the two table classes and slim Tank Tool accurately, so that future work follows the recorded decision.
31. As a maintainer, I want automated tests to cover the new basic table behavior, TH/TK table availability, Tank Tool slim behavior, and complex IFT rendering, so that regressions are caught without reviving the rules engine.
32. As a maintainer, I want the obsolete To Hit tests and validation fixtures removed, so that the test suite reflects the supported product rather than rejected scope.

## Implementation Decisions

### Table classes and boundaries

- Follow ADR-0003: every Table is either a **semi-smart table** (basic table model) or a **complex table**.
- Semi-smart tables are database-backed Game data and use the generic Table surface. They support reference blocks plus Modifier bucket selection and additive bucket sums only.
- Complex tables own their data/rendering/logic in code and are surfaced as System resources alongside basic tables. They do not use the generic additive renderer for their logic.
- Tools remain separate from table classes. The TEC tool is unchanged, and the Tank Tool remains a data browser with one narrow given-hit TK ratio calculation seam.
- The generic table model must not grow triggers, conditional visibility, automatic selection, cross-reference lookup, column resolution, rules evaluation, or any other logic beyond Modifier buckets and their UI chrome.

### Basic semi-smart table contract

- A semi-smart table's content declares one or more named Modifier buckets (for example Firepower, Die Roll Modifier) and Modifier entries that may contribute an explicit signed integer amount to a declared bucket.
- Clicking a Modifier adds it to its matching Modifier bucket and clicking it again removes it; the only behavior is this UI chrome plus the bucket sums. No other logic exists beyond Modifier buckets.
- Display strings remain display-only. Numeric contribution comes from explicit structured data, never from parsing labels or display values such as "+2" or "+x".
- Entries without an explicit additive contribution stay passive reference content.
- The reader can toggle eligible Modifier entries on/off, and the Table surface displays each bucket's current sum. A reset/clear action clears selections for the open table.
- Selection state is session-local, not persisted. Changing the displayed Table, switching Systems, unmounting, or resetting the Table surface clears selections.
- Interactions are accessible: toggle controls expose pressed state and descriptive names, and total updates are announced or discoverable.
- Retire the unused legacy context/picker metadata from the basic table contract unless a direct existing test or table depends on it; it represents cross-reference/choice logic outside the basic model. Basic table data must be adapted to the simplified additive schema.
- Table source compilation validates the additive contract: declared bucket ids are unique, entry ids are unique, Modifier amount values are integers, and Modifier bucket references exist. Canonical JSON/import continues to store the Table as Game data with no bespoke per-table frontend code.

### TH and TK basic tables

- The To Hit table becomes a basic semi-smart Table sourced from the authoritative Chapter C table material: range/base grids, C4/C5/C6 modifier rows, notes, and rule citations. Selectable additive entries contribute to the buckets declared by the table data.
- The To Hit table does not compute base TH#, modified TH#, hit probability, aspect weights, colour requirements, conditions, exclusions, or exceptions. It is a reference table with manually toggled additive modifiers.
- The To Kill table becomes a basic semi-smart Table sourced from the authoritative Chapter C TK material: AP/APCR/APDS/HEAT listings, Case D charts, unarmored values, notes, and citations, with additive Modifier rows where applicable.
- The To Kill table is the canonical structured source for TK listing, range, armor/unarmored, and bucket data used by the slim Tank Tool. Do not keep a parallel static TypeScript TK table as a second source of truth.
- The To Hit engine/data/exceptions/validation report are removed rather than retained as unused modules. The To Kill static table data is removed once the TK Table is the canonical source.

### Complex IFT table

- The IFT is classified as a complex table and moves out of the generic database Table source/import path.
- Its existing matrix grid, notes, FP modifiers, DRM list, rule links, and row/column highlighting are preserved in a dedicated complex table data module and component.
- The Table picker still lists the IFT alongside active basic Tables and opens it through the Table surface; its availability follows its System/module scope rather than generic Table content.
- This change does not add IFT calculation logic; it only gives the IFT its own code ownership so later FP-column/DRM logic can live there.
- Generic table compilation/import no longer includes the IFT. Basic table counts and import expectations update accordingly.

### Slim Tank Tool

- Keep the Tank Tool's two-view model: default reference view and calculator view.
- Reference view keeps vehicle/ordnance search, filters, counters, structured details, notes, exceptions, metadata, and set-firer/set-target quick actions.
- Calculator inputs: attacker (usable direct-fire non-mortar gun from active units), target vehicle (required), range, ammo, and Hull Down.
- Calculator output: given-hit kill probability for the six facing/aspect cells, Final TK#/TK details, and disjoint result thresholds, with unavailable reasons for unsupported states. No weighted all-facings summary, no per-shot label, and no To Hit-driven aspect weighting.
- Remove the manual weapon profile, target type/size/manual-target controls, Include To Hit toggle, Attack Conditions controls, To Hit result card/breakdown, To Hit colour controls, exception refusal flow, and associated store state.
- Remove To Hit modules, Attack Conditions component, To Hit data module, exception classifier, validation report, local validation report script/artifacts, and all To Hit-specific tests. Update remaining tests to assert the slim behavior rather than merely skipping removed features.
- Tank Tool TK resolution reads structured data from the active TK Table. If the TK Table is absent or unusable, the calculator shows an unavailable state.
- Keep `Given hit` as the headline probability for the facing/aspect tiles and keep the glossary-aligned Tank Tool meaning.

### Documentation and cleanup

- Update the ADR-linked frontend/backend table and Tank Tool reference documentation to describe semi-smart tables, complex IFT ownership, and the slim Tank Tool.
- Remove documentation references to the To Hit engine, exception guard, validation report, per-shot matrix, and generic Table context/picker metadata.
- Keep the recorded ADR-0003 and updated glossary terms as the decision record.

## Testing Decisions

- Test external behavior at existing seams rather than implementation details:
  - Backend table-source compilation and Game data import tests for basic table schema validation, canonical JSON, record counts, and removal of the IFT from generic compilation.
  - Frontend Table surface/component tests for rendering passive and selectable Modifiers, toggle/sum behavior, multiple buckets, clear/reset, non-selectable entries, rule links/notes, lifecycle reset on table switch, and accessibility.
  - Table picker/System surface tests for listing DB basic tables and the complex IFT, selecting them, and resetting state on System changes/data disappearance.
  - Tank Tool component/store/engine tests for the slim reference and calculator flows, given-hit calibration values, unavailable states, and absence of To Hit controls/state/output.
  - TK Table + Tank Tool integration tests proving the calculator uses active TK Table data and reports a clear unavailable state when it is absent.
  - Complex IFT component/data tests proving the preserved matrix, notes, FP modifiers, DRM list, rule links, and highlighting.
- Prefer existing seams and prior art:
  - Existing table compiler/import feature tests.
  - Existing generic Table surface and grid/modifier-list component tests.
  - Existing Tank Tool calculator/store/reference tests and pure TK engine threshold/calibration tests.
  - Existing System view/table picker lifecycle tests.
- Delete tests for removed To Hit engine/conditions/exceptions/validation/per-shot behavior instead of retaining dead coverage.
- Full verification: frontend unit tests, type-check, lint, backend full test suite, table compile command, and ASL game-data import command with updated table counts.

## Out of Scope

- Bulk migration of all remaining default ASL tables in this feature; TH and TK are the tables added now, and future tables default to semi-smart until proven complex.
- Implementing IFT FP-modifier/column/DRM calculation behavior; this feature moves IFT to complex ownership while preserving its current reference display.
- HE/Flame/ATT/LATW To Kill procedures, To Hit restoration, Critical Hits, or any other Chapter C/H edge-case logic.
- Persisting Modifier selections, save games, scenarios, bookmarks, or server-side tool state.
- Module override/precedence policy for complex tables.
- Table authoring/editing/proofreading UI or backend content mutation changes.
- Changes to the TEC tool, SOP viewer, Formation Manager, or other existing tools.

## Further Notes

- Owner discussion leading to this spec concluded that full To Hit is not the problem the app solves; the app is reference compression, lookup, and narrow arithmetic helpers.
- The ADR and glossary already record the two table classes and the slim Tank Tool meaning; implementation should keep code and docs aligned with them.
- No data-preservation migration is required before production for stored table content; adapt table sources/fixtures directly and re-import.
