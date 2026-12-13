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

A new `readerContext` store keeps two layers of device-local reading context: a saved copy (localStorage, per System) for the signed-out and cold-offline reader, and the context the active reader session started with. A signed-in online session starts from the account membership, seeding the saved copy only when the device has none; a signed-out or offline session starts from the saved copy. Later membership responses do not reset the active session, so signing in or reconnecting keeps the open Module and bookmark list even when the server's selection or bookmarks differ, and the saved device data is not overwritten. Explicit Module selection and bookmark changes update the account normally and then update the active session and the saved device copy.

**Superseded in part:** ticket 10 supersedes the disabled cold-offline Live bookmark behavior; cached Live content becomes readable while signed out or offline.

Bookmarks from the other source or whose Rule is absent from the cached copy stay listed but disabled, and the bookmark controls plus remove action are hidden or disabled for a read-only reader. Mutations refuse to run offline or signed out, queue nothing, and base their server write on the current account's own bookmark list rather than a stale membership or the device list. Logout/session change resets account-scoped membership, subscription, and bootstrap state (with an epoch guard against late responses), so a following login refetches and cannot patch the previous account's config; device-local cached content and saved reader data remain shared and untouched.

Tests cover persistence and reload, restored Tree/Index/search scope, an inactive-Module cross-Module link, read-only and disabled bookmarks, no bookmark requests in the local reader, sign-in and reconnect with differing server context, explicit selection/bookmark updates, and logout/login plus stale-membership account isolation. Frontend lint, type checking, all 662 unit tests, and an isolated production build passed.
