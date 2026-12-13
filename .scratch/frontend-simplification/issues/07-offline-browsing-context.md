# 07: Restore offline browsing context

**What to build:** In the device-local signed-out or offline reader, the last selected Module for a System is restored, with the existing Core-plus-one browsing, Index, and search behavior, while cross-Module Rule links continue to resolve across every cached accessible Module. Rule bookmarks saved earlier are shown read-only, and server-backed bookmark changes are unavailable until the player is signed in and online.

**Blocked by:** 06: Automatically cache Released content

**Status:** resolved

- [x] Opening the reader signed out or offline restores the last selected Module for the System on that device.
- [x] The restored browsing context uses the existing Core-plus-one behavior for the Tree, Index, and search, and cross-Module Rule links resolve across all cached accessible Modules.
- [x] Rule bookmarks saved earlier are shown read-only, and creating, renaming, or removing a Rule bookmark is unavailable while signed out or offline.
- [x] Bookmarks whose content is unavailable in the current mode remain visible but disabled; they do not enable cold-offline Live content.
- [x] No bookmark or other server-backed change is queued for later; the player can retry the action after signing in online.
- [x] Coming back online or signing in preserves the current reader state and the local copies, with no destructive data loss and no automatic context reset.
- [x] Interaction tests cover restoring the Module, Core-plus-one browsing and search, cross-Module links, read-only bookmarks, unavailable bookmark changes, and the return online.

## Comments

A new `readerContext` store mirrors each membership's `selected_module_id` and Rule bookmarks into localStorage for the device whenever memberships load or change. While a membership is loaded it stays authoritative; when none is loaded (signed out, cold offline, or briefly after signing in) `contentStore.selectedModuleId` and the bookmark list fall back to that device copy, so the reader keeps the same Core-plus-one scope and bookmarks instead of resetting to Core-only. Bookmarks from the other source or whose Rule is absent from the cached copy stay listed but disabled, and the bookmark controls plus remove action are hidden or disabled for a read-only reader. Mutations still refuse to run while offline or signed out, queue nothing, and re-fetch the membership before a later online retry if it is not loaded yet. Reconnect and sign-in leave the device copy and current selection in place. Tests cover persistence and reload, restored Tree/Index/search scope, an inactive-Module cross-Module link, read-only and disabled bookmarks, no bookmark requests in the local reader, and both reconnect and sign-in transitions. Frontend lint, type checking, all 658 unit tests, and an isolated production build passed.
