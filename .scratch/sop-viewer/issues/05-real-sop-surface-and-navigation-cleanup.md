# 05: Real SOP surface, data cutover, and navigation cleanup

**What to build:** Clicking the toolbar Sequence of Play button opens the real viewer in the responsive modal/right-panel surface, using the imported ASOP. The obsolete full-page SOP route, SOP global-search results, and SOP proofreading entry are gone.

**Blocked by:** 01 (generic SOP format and viewer content), 04 (ASOP phases 5–8 and full validation).

**Status:** resolved

- [x] The toolbar opens the real Sequence of Play viewer instead of a placeholder.
- [x] The viewer appears as a full-screen modal on narrow screens and a docked right panel when the viewport is wide or the panel is pinned, preserving the existing pin and resize behaviour.
- [x] The panel header displays the SOP display name; SOP import takes that name from the JSON title instead of hardcoding an ASL title.
- [x] The toolbar button is hidden when the active Modules provide no SOP.
- [x] The selected Module's SOP takes precedence over Core, with Core used when the selected Module has none.
- [x] The complete ASOP JSON is imported through the existing manifest/import path and displays in the real viewer.
- [x] Expanded phases/pre-game and search state are remembered per SOP while the surface is closed and reopened in the same session, but not across reloads.
- [x] The full-page SOP route and its view are removed; no navigation path targets them.
- [x] SOP records are removed from global search; no game-data search behaviour is introduced or restored.
- [x] Proofreading lists only Rules and Index entries; SOP records expose no proofread UI or proofread navigation.
- [x] The placeholder component/store and obsolete viewer paths are removed.
- [x] Tests cover toolbar visibility, Module-over-Core resolution, opening/closing the responsive surface, retained session state, and absence of SOP search/proofread navigation.
- [x] Documentation and glossary references are updated for the one real SOP surface and the title/import behaviour.

## Comments

- Approved spec: `.scratch/sop-viewer/spec.md`.
- ASOP TODO review is a manual data-quality checkpoint inside the data tickets; unresolved TODOs remain visible markers rather than guessed tags.

- Resolved; tracked code and docs committed as `ed5d7f8 feat(sop): replace placeholder with real responsive SOP surface`.
- Toolbar/surface: `contentStore.activeSop` resolves the selected Module's SOP first and falls back to Core; `SystemHeader` hides the button when `hasSop` is false. `SopSurface.vue` renders `SequenceOfPlay` with the SOP content and owning module context, keeps the exact modal/panel threshold (strictly >1500px or pinned), pin persistence, drag-resize bounds, and modal shortcut guard, and shows the game-data `name` as the panel/modal title.
- Session state: `SequenceOfPlay` accepts an optional reactive `SopViewerState`; `SopSurface` supplies `gameDataPanelStore.getSopState(sop.id)` (`searchQuery`, `expandedSections`, `expandedGroups`), retained per SOP for the session and reset on reload.
- Import: `ImportGame` now takes the SOP `game_data.name` from the source JSON `title` (fallback `Sequence of Play`); tests cover both branches. Ignored `backend/data/asl/index.json` points `sop` at `asl_asop_v2.json`, and the dev DB was cut over with `docker exec olgur-workspace-1 php artisan import:game data/asl --fresh --create-version=0.2 --user=ollo@olgur.de`: SOP `sop-asop` has name `Advanced Sequence of Play`, content title/presentation/intro/pre-game and all 8 phases, and released version `0.2` exists for all ASL modules (0.1 preserved).
- Cleanup: removed the `game-data/:gameDatumId` route, `GameDataView`, `SopPlaceholder`, `SopViewer`, `SopListBlock`, `sopPlaceholder` store, old SOP schema types, SOP global-search results (no game-data search restored), and SOP proofread listing/navigation. Proofreading now lists only Rules and Index entries; backend game-data proofread support remains for the later redesign.
- Tests/docs: added `sopSurface.spec.ts`, updated `SystemView`, `SystemHeader`, `content`, `gameDataPanel`, `modalState`, `globalSearchOverlay`, `proofread`, `router`, offline-route and viewer-state tests; updated frontend/backend reference docs and added the **Sequence of Play (SOP)** glossary entry.
- Checks: frontend `bunx vitest run` 85 files/1011 tests, `type-check`, `lint`; backend `composer test` 840 tests/2031 assertions, 100% coverage and type coverage, PHPStan/Rector/Pint clean.
- Remaining concerns: membership preferences, topic/settings popover, and `bold_tags` removal are ticket 06. Data-level review markers remain as recorded in tickets 02–04 (9 TODO markers, 26 plain citations for absent rules chapters/endpoint).
