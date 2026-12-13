# 01: Delete the unreachable SOP modal

**What to build:** Opening the Sequence of Play from the toolbar, a direct link, or search all resolve content through one live path. The legacy modal that can never open is gone, so the deferred viewer work starts from one SOP surface instead of three.

**Why:** The toolbar opens the placeholder, and the legacy modal's open action has no caller. Its 230 lines and its second content-resolution policy are unreachable.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The legacy SOP modal and its open-state store are removed; nothing mounts them.
- [ ] The toolbar placeholder, direct-link viewer, and search results behave exactly as before.
- [ ] The per-record SOP panel state used by the viewer is untouched; modal-only state is removed.
- [ ] Tests for the removed surface are deleted; the remaining SOP tests still pass.
- [ ] The frontend reference no longer describes the legacy modal as retained.
