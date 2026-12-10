# 07: Supply Formation Manager from Module content

**What to build:** Maintainers import and reimport formation data as BCS Module content, and players use the shipped Formation Manager with the selected Module's data, including offline when released content is available.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Representative formation data belongs to a non-Core BCS Module and can be imported, reimported, released, delivered to authorized players, and accessed offline after the necessary content is available.
- [ ] The content mechanism accommodates System-specific data without a newly hard-coded backend type for each data shape; choose its format, validation, and release contract using the real BCS example.
- [ ] Formation Manager asks for a Module selection before creating or opening a game, loads that Module's formations, and clearly handles a Module without formation data.
- [ ] Another Module using the already shipped Formation Manager can supply its data without a frontend rebuild; representative test Module content may be used without waiting for the user's BCS Rules.
- [ ] Olgur core provides a shared Scenario unsaved-changes guard and save-or-discard prompt usable by every System and Module. BCS connects its dirty state and save/discard behavior to it.
- [ ] Before switching Modules with any unsaved Scenario changes, prompt the player to save or continue without saving; a cancelled or failed save leaves the current Module and work intact. A switch cannot silently carry the previous Module's Tool data forward or discard unsaved changes.
- [ ] Tests exercise import, reimport, release, access, offline delivery, and the Tool consuming representative content. No formation editor or migration of test data is required.
