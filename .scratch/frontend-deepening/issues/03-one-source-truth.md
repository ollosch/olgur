# 03: One source truth

**What to build:** The reader has one answer to “which source is displayed”. Edit, delete, proofread, and amend controls appear only when the displayed source is the one on screen.

**Why:** A writable intent flag gates eight authoring controls while every loader follows an availability-aware projection, so the two can disagree when the selected source is unavailable.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] The writable source flag is private and no longer exported.
- [x] The test-only setter is removed; tests choose a source through the saved device choice or the switch transaction.
- [x] Every gate and loader reads the same displayed-source projection.
- [x] Duplicate source predicates collapse to that one read.
- [x] An unavailable Draft source is still not selectable, and a saved Draft stays readable read-only.
- [x] The source-switch transaction tests pass unchanged.
- [x] The result reports the corrected behaviour: authoring controls can no longer disagree with the rendered source.
- [x] The frontend reference describes one source projection, not a flag plus a projection.

## Comments

- `contentStore` now exposes one displayed-source projection: `effectiveViewMode` (system-wide) and its per-Module forms `usesDraftContent(moduleId)` / `contentModeFor(moduleId)`. The writable `viewMode` ref is private and `setViewMode` is gone.
- All authoring gates read the projection: Rule edit/delete/proofread and the released amendment (`RuleDetailChildren`), Index edit/proofread (`IndexEntryResult`), release propagation (`EditRuleDialog`), game-data proofread (`GameDataView`), and the Proofread menu (`SystemHeader`). The Draft/Release tabs and `readerEntry`'s preserved-Draft retry read the same projection. `releaseViewEmpty` is a displayed-source predicate too and now reads it.
- Corrected disagreement case: when the selected source is Draft but no Draft source is readable on the device, the reader reports the selected source as missing (`effectiveViewMode === 'draft'`, `selectedSourceMissing === true`) rather than falling back to Released. Before, the raw Draft flag still showed edit/delete/proofread controls on Released content and hid the released amendment control. Now the controls follow the displayed source: Draft authoring controls are hidden and the released amendment control is offered. New component tests pin this for rules, Index entries, game data, and the header's Proofread menu.
- Migration only: specs that wrote the private flag now choose a source through `readerContextStore.setSourceMode()` + `initializeSourceMode()` (the saved device choice). No production behaviour changed beyond the gate projection; the source-switch transaction still commits maps, selection, device choice, and open-Rule identity together, and an unavailable target is still refused.
- Because a test-selected source is now the saved device choice, the sign-out cache spec asserts the documented precedence: a saved Draft choice with no readable Draft copy reports the source as missing instead of silently showing Released (`effectiveViewMode === 'draft'`, `selectedSourceMissing === true`), and the late Draft response is still discarded.
- Docs updated: `docs/reference/frontend/stores.md`, `flows.md`, and `ui-shell.md`.
- Checks: `bunx vitest --run` (843 passed), `bun run type-check`, `bun run lint`.
