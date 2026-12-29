# 0002 — Shared device copy across accounts is accepted

**Status:** Accepted  
**Date:** 2026-12-29

## Context

The offline reader deliberately keeps a device-local copy in IndexedDB: cached Released and Draft content, manifests, cached System/Module metadata, and the `reader.context` localStorage entry (selected Module, bookmarks, SOP hidden topics, Terrain Effects Chart preferences). These records are keyed by System, not by account.

A signed-out guest or a different account on the same device can therefore open a cached System, read cached Released or Draft content, and see the previous reader's bookmarks and browsing context. The server still refuses new content downloads and server-backed writes for a local reader, but the device copy itself is not access-controlled.

Making the device copy account-scoped, encrypting it per account, or wiping it on logout would conflict with the offline design: signed-out and offline readers must be able to open cached Systems, and a shared browser is not treated as a trusted personal vault. This was raised in the pre-release architecture review as a security concern and explicitly accepted by the owner.

Olgur is a reference reader for board-game and wargame rules. The content and reading state are not credentials or financial data. If someone picks up an unlocked phone and opens the app, having access to the cached rules is expected and acceptable.

## Decision

Accept the shared device copy and shared reader context as designed.

- Do not scope device-cache records or `reader.context` to an account for privacy reasons.
- Do not clear the device copy on logout or account switch.
- Continue to enforce authorization on the server for every fetch and write; local/offline readers stay read-only and never gain new-server-access through a stale cached permission.
- Do not add UI gating or a warning banner solely because a cached Draft copy is readable by a local reader on a shared device.
- Keep the existing device-copy controls (for example removing a cached System from the cached-systems screen) as content-management features, not as an account-privacy mechanism.

## Consequences

- Device-local reader data survives sign-out and account switches by design; the same device is treated as a shared reading surface.
- Future architecture reviews should not re-propose per-account cache namespacing, logout wipes, or Draft-access warning gating for this reason unless product assumptions change (for example if Olgur starts storing sensitive account data on the device or is used as a multi-user shared kiosk with stricter requirements).
- Server-side authorization, cached permission projections, and the read-only local-reader rules remain the enforcement points for what a reader may newly fetch, change, or send.
