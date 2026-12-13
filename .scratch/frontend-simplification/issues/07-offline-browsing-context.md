# 07: Restore offline browsing context

**What to build:** In the device-local signed-out or offline reader, the last selected Module for a System is restored, with the existing Core-plus-one browsing, Index, and search behavior, while cross-Module Rule links continue to resolve across every cached accessible Module. Rule bookmarks saved earlier are shown read-only, and server-backed bookmark changes are unavailable until the player is signed in and online.

**Blocked by:** 06: Automatically cache Released content

**Status:** ready-for-agent

- [ ] Opening the reader signed out or offline restores the last selected Module for the System on that device.
- [ ] The restored browsing context uses the existing Core-plus-one behavior for the Tree, Index, and search, and cross-Module Rule links resolve across all cached accessible Modules.
- [ ] Rule bookmarks saved earlier are shown read-only, and creating, renaming, or removing a Rule bookmark is unavailable while signed out or offline.
- [ ] Bookmarks whose content is unavailable in the current mode remain visible but disabled; they do not enable cold-offline Live content.
- [ ] No bookmark or other server-backed change is queued for later; the player can retry the action after signing in online.
- [ ] Coming back online or signing in preserves the current reader state and the local copies, with no destructive data loss and no automatic context reset.
- [ ] Interaction tests cover restoring the Module, Core-plus-one browsing and search, cross-Module links, read-only bookmarks, unavailable bookmark changes, and the return online.
