# 03: Shared panel focus and Draft badge

**What to build:** One panel-focus module provides focus-on-open and wrapped up/down navigation for Bookmarks, History, Tree, and Index with one disabled-entry rule, and Bookmarks and History share one Draft badge marker.

**Blocked by:** 02 — Single left-panel shell owner

**Status:** ready-for-agent

- [ ] One reusable panel-focus/navigation module discovers eligible entries, focuses the first entry on activation, and wraps up/down arrow navigation.
- [ ] Bookmarks, History, Tree, and Index use the shared module instead of local focus/arrow-key copies.
- [ ] Disabled entries are treated consistently across tabs, including skipping or disabling them with one rule.
- [ ] Bookmarks and History use one shared Draft badge marker.
- [ ] Tests cover focus-on-open, wrap-around navigation, disabled-entry handling, and Draft badge rendering.
- [ ] Frontend tests, type-check, and lint pass.
