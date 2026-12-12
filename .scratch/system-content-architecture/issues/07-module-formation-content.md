# 07: Supply Formation Manager from Module content

**What to build:** Maintainers import and reimport formation information as BCS Module content, and players use the shipped Formation Manager with the selected Module's data, including offline when released content is available. [Authored starting Scenarios](../../scenarios-and-save-games/issues/04-module-starting-scenarios.md) and their possible relationship to formation definitions are a separate postponed topic; this ticket must not require Scenario implementation.

**Blocked by:** None.

**Status:** needs-info

**Planning:** Implementation is paused pending explicit user authorization. The Module-content format, validation, and delivery contract remain open.

- [ ] Representative formation information is available from a non-Core BCS Module's content and can be imported, reimported, released, delivered to authorized players, and accessed offline after the necessary content is available.
- [ ] The content mechanism accommodates System-specific data without a newly hard-coded backend type for each data shape; decide its format, validation, and release contract using real BCS examples.
- [ ] Formation Manager asks for a game Module before consuming its formation information and clearly handles a Module without the required information.
- [ ] Another Module using the shipped Formation Manager can supply formation information without a frontend rebuild. Representative test fixtures are permitted; do not invent production content or require a separate formation file or record.
- [ ] Switching Modules does not silently carry the previous Module's Tool data forward.
- [ ] Tests exercise import, reimport, release, access, existing offline delivery, and the Tool consuming representative content. No formation editor or migration of test data is required.

**Safety direction:** Unsaved work must not be silently discarded. The save/discard flow and shared guard are deferred with Save games and are not implementation or test requirements of this ticket.
