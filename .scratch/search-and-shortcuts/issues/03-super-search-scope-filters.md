# 03: Add Super Search content scopes and tool search intents

**What to build:** Add `all`, `tables-tools`, and `units` Super Search scopes backed by tool-declared search intents, with `u` unavailable when no tool provides units.

**Blocked by:** 02

**Status:** resolved

- [x] Define Super Search scopes (`all`, `index`, `tables-tools`, `units`) and filter groups/letters accordingly: `tables-tools` includes Tables, SOP, and Tools entry groups only (exclude `tool-entry` published groups, Index, Rules); `units` includes only published groups from providers declaring the unit intent.
- [x] Extend `SearchToolProvider` with an optional declared search intent (currently `units`) and extend the provider registry to expose available intents and filter published groups for the unit scope, without importing tools in core overlay/store.
- [x] Ensure `u` is a no-op when no available provider declares units; BCS formations are not units and never appear.
- [x] Update `GlobalSearchOverlay` scope state/UI indicators minimally (scope is active; index shows letters) with tests for each scope and reset behavior.
- [x] Add provider/registry/overlay tests covering intent declaration, availability, published-group filtering, and exclusion of published groups from `tables-tools`.
- [x] Update `docs/reference/frontend.md` and search provider docs for scopes/intents.
- [x] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (`searchProviders`, `searchResults`, `searchSurfaces`, `globalSearchOverlay`).

## Comments

Resolved: added `all`, `index`, `tables-tools`, and `units` Super Search scopes; `assembleSearchInput(source, scope)` narrows inputs per scope (`tables-tools` = Tables/SOP/Tools only; `units` = intent-filtered published groups only). Extended `SearchToolProvider` with optional `searchIntents` (`units`) and registry with `availableIntents()` plus intent filtering in `publishedGroups({ intent })`, with no ASL/Tank imports in core. Overlay shows scope badge/placeholder/empty state including unavailable units state and resets to `all` on close. Docs and tests updated; frontend type-check, lint, and Vitest (134 files, 1893 tests) passed.
