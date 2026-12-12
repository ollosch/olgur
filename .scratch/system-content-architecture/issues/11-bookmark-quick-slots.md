# 11: Add Bookmark slots and default shortcuts

**What to build:** Players bookmark Tools and tables in numbered slots and open the effective resource from the System browser or keyboard. Rule bookmarks remain separate and unlimited.

**Blocked by:** 06: Register and override Tools.

**Status:** needs-info

**Planning:** Implementation is paused pending explicit user authorization. Real legacy-bookmark handling remains open. The detailed Save game/unsaved-state flow is part of the [postponed Scenarios and Save games topic](../../scenarios-and-save-games/spec.md).

- [ ] Tool/table bookmarks occupy ten preliminary slots numbered `0`–`9`, scoped per user and System rather than per Subscription. Each slot is itself a bookmark of a System resource slug.
- [ ] Each slot has a button in the System browser's button bar. An unavailable resource leaves its slot assigned and visibly disabled until the user removes or reassigns it; it becomes usable when available again.
- [ ] Activating a slot resolves the current effective resource by slug, including selected-Module overrides of Core. Reassigning a slot replaces its previous assignment.
- [ ] Rule bookmarks remain separate and unlimited and cannot be assigned a slot. Tools may provide their own bookmarks independently of these slots.
- [ ] Default shortcuts are `f` for search, `t` for the table browser, `o` for the Tool browser, and unmodified `0`–`9` for the correspondingly numbered slots. `i`, `b`, and `h` are not default shortcuts; their surfaces remain accessible.
- [ ] Number shortcuts work while another Tool or table is open, except while typing, when a control or Tool claims the key, or when an unsaved-changes safeguard intervenes. An unavailable slot does not open a resource.
- [ ] Tests cover persistence, direct number-to-slot mapping, buttons, reassignment, overrides, unavailable targets, input and claimed-key guards, and separation from Rule bookmarks.

**Open:** Confirm handling of existing real bookmarks; do not silently discard existing user data. Earlier direction proposed an overflow dropdown when space is scarce; coordinate responsive styling with the separate frontend redesign without deferring the agreed button-bar functionality.
