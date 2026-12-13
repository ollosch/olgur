# 01: Delete the unreachable SOP modal

**What to build:** Opening the Sequence of Play from the toolbar, a direct link, or search all resolve content through one live path. The legacy modal that can never open is gone, so the deferred viewer work starts from one SOP surface instead of three.

**Why:** The toolbar opens the placeholder, and the legacy modal's open action has no caller. Its 230 lines and its second content-resolution policy are unreachable.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] The legacy SOP modal and its open-state store are removed; nothing mounts them.
- [x] The toolbar placeholder, direct-link viewer, and search results behave exactly as before.
- [x] The per-record SOP panel state used by the viewer is untouched; modal-only state is removed.
- [x] Tests for the removed surface are deleted; the remaining SOP tests still pass.
- [x] The frontend reference no longer describes the legacy modal as retained.

## Comments

- Deleted `SopModal.vue`, `gameDataModal.ts`, and the `content-empty-states.spec.ts` suite that only covered the modal.
- Trimmed modal-only fixtures and tests from `game-data-sop.spec.ts`; kept `SopViewer`, panel-state, placeholder, direct-link, and search coverage.
- `modalState.spec.ts` now covers only the retained per-record `gameDataPanel` state.
