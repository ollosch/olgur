# 06: Terrain Effects Chart documentation and final verification

**What to build:** Update frontend/search reference docs and next-features notes for the TEC and run full verification.

**Blocked by:** 01, 02, 03, 04, 05

**Status:** ready-for-agent

- [ ] Add a focused frontend reference doc (e.g. `docs/reference/frontend/asl-terrain-chart.md`) covering dataset schema/source, chart layers B/F/G, PTO/DTO toggles, column/row preferences and storage key, tool surface/layouts, search and published Super Search results/highlighting, and out-of-scope items (conversions, backend pipeline).
- [ ] Update `docs/reference/frontend.md`, `ui-shell.md`, `stores.md`, and `types.md` for the TEC tool surface, toolbar/Super Search entries, gameDataPanel/session state, preference lib/data modules, and the generic tool-published Super Search seam (plus the Tank Tool entries as applicable).
- [ ] Verify `.scratch/next-features.md` stays consistent with the TEC note (corrected during spec review: integrated ASL tool, static frontend PDF-derived data for PoC, deferred backend/game-data migration, old table helper retirement) and update if implementation details differ.
- [ ] Run full frontend checks (`bun run test:unit`, type-check, lint, build) and fix regressions; verify no backend changes. Add a manual verification checklist result covering PC docked panel and mobile/half-screen modal layouts, column/row/PTO/DTO preference persistence, in-tool search, and Super Search terrain jump/highlight.
- [ ] Report delivered behavior, checks, commit, and remaining concerns.

## Testing

- Full frontend unit suite, type-check, lint, and build pass.
- Backend suite only if any backend file changed (should not be needed).
- Manual sanity check of the workflows in the running app if available.

## Out of scope

- Implementing PTO conversions, backend game-data TEC pipeline, or unrelated docs.
