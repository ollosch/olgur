# 03: Add Super Search content scopes and tool search intents

**What to build:** Add `all`, `tables-tools`, and `units` Super Search scopes backed by tool-declared search intents, with `u` unavailable when no tool provides units.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Define Super Search scopes (`all`, `index`, `tables-tools`, `units`) and filter groups/letters accordingly: `tables-tools` includes Tables, SOP, and Tools entry groups only (exclude `tool-entry` published groups, Index, Rules); `units` includes only published groups from providers declaring the unit intent.
- [ ] Extend `SearchToolProvider` with an optional declared search intent (currently `units`) and extend the provider registry to expose available intents and filter published groups for the unit scope, without importing tools in core overlay/store.
- [ ] Ensure `u` is a no-op when no available provider declares units; BCS formations are not units and never appear.
- [ ] Update `GlobalSearchOverlay` scope state/UI indicators minimally (scope is active; index shows letters) with tests for each scope and reset behavior.
- [ ] Add provider/registry/overlay tests covering intent declaration, availability, published-group filtering, and exclusion of published groups from `tables-tools`.
- [ ] Update `docs/reference/frontend.md` and search provider docs for scopes/intents.
- [ ] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (`searchProviders`, `searchResults`, `searchSurfaces`, `globalSearchOverlay`).
