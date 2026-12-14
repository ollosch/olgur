# 05: Real SOP surface, data cutover, and navigation cleanup

**What to build:** Clicking the toolbar Sequence of Play button opens the real viewer in the responsive modal/right-panel surface, using the imported ASOP. The obsolete full-page SOP route, SOP global-search results, and SOP proofreading entry are gone.

**Blocked by:** 01 (generic SOP format and viewer content), 04 (ASOP phases 5–8 and full validation).

**Status:** ready-for-agent

- [ ] The toolbar opens the real Sequence of Play viewer instead of a placeholder.
- [ ] The viewer appears as a full-screen modal on narrow screens and a docked right panel when the viewport is wide or the panel is pinned, preserving the existing pin and resize behaviour.
- [ ] The panel header displays the SOP display name; SOP import takes that name from the JSON title instead of hardcoding an ASL title.
- [ ] The toolbar button is hidden when the active Modules provide no SOP.
- [ ] The selected Module's SOP takes precedence over Core, with Core used when the selected Module has none.
- [ ] The complete ASOP JSON is imported through the existing manifest/import path and displays in the real viewer.
- [ ] Expanded phases/pre-game and search state are remembered per SOP while the surface is closed and reopened in the same session, but not across reloads.
- [ ] The full-page SOP route and its view are removed; no navigation path targets them.
- [ ] SOP records are removed from global search; no game-data search behaviour is introduced or restored.
- [ ] Proofreading lists only Rules and Index entries; SOP records expose no proofread UI or proofread navigation.
- [ ] The placeholder component/store and obsolete viewer paths are removed.
- [ ] Tests cover toolbar visibility, Module-over-Core resolution, opening/closing the responsive surface, retained session state, and absence of SOP search/proofread navigation.
- [ ] Documentation and glossary references are updated for the one real SOP surface and the title/import behaviour.

## Comments

- Approved spec: `.scratch/sop-viewer/spec.md`.
- ASOP TODO review is a manual data-quality checkpoint inside the data tickets; unresolved TODOs remain visible markers rather than guessed tags.
