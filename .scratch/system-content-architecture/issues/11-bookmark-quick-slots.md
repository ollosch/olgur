# 11: Assign keyboard quick slots to bookmarks

**What to build:** Players assign keyboard shortcuts to existing table and Tool bookmarks as quick slots, then open bookmarked resources immediately. Rule bookmarks remain separate in their bookmark panel and cannot be assigned shortcuts.

**Blocked by:** 06: Register and override Tools.

**Status:** ready-for-agent

- [ ] Players can assign and remove keyboard quick slots for existing table and Tool bookmarks; Rule bookmarks remain in their separate bookmark panel and cannot be assigned a slot.
- [ ] There are ten quick slots. Their eventual presentation is in the top button bar beside Olgur core Tool buttons, collapsing into a dropdown when space is scarce; coordinate that presentation with the separate frontend redesign.
- [ ] Activating a slot opens the same effective resource as its bookmark, respecting the current Module selection and overrides.
- [ ] Slot assignments are stored on the player's Subscription: ZBS uses the selected Module's Subscription; BCS and ASL use the Core module's Subscription even when other Modules are selected. With no Module selected, use the Core module's Subscription.
- [ ] A Core-subscription slot can refer to a bookmarked Tool or table supplied by a non-Core Module. When its target is unavailable under the current selection, the slot remains assigned and is shown as unavailable; it becomes usable again when the target is available.
- [ ] Slot assignments persist and behave predictably when their bookmark is removed.
- [ ] Pressing an unmodified number key immediately opens its assigned bookmark: 1–9 open slots 1–9 and 0 opens slot 10. Activation follows the existing `f` shortcut's global scope and guards, including suppression while typing in an input.
- [ ] Reassigning a slot replaces its previous bookmark assignment.
- [ ] Tests verify the number-key mappings, typing and shortcut guards, reassignment, unavailable targets, and exclusion of Rule bookmarks.
