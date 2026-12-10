# 08: Make BCS Scenario files Module-aware

**What to build:** Players export and import independent BCS Scenario files containing the full current Formation Manager play state for the correct System and Module.

**Blocked by:** 07: Supply Formation Manager from Module content.

**Status:** ready-for-agent

- [ ] A JSON export identifies the System and Module and captures the complete current Formation Manager play state needed to resume the Scenario.
- [ ] Importing a matching file opens a working copy without automatically saving online; modifying or exporting it does not silently alter another copy.
- [ ] Importing a file for a different Module leaves current work untouched, tells the player which Module to select, and does not change selection automatically.
- [ ] Existing Scenario state remains unchanged when its Module's formation data is reimported; JSON saves work offline when the necessary Module content is available.
- [ ] Closing the Tool or switching Modules handles unsaved Scenario changes before discarding or resetting state.
- [ ] Tests cover complete-state round trips, mismatched Modules, reimports, independent copies, and offline use. Legacy Scenario compatibility and ASL Scenarios are out of scope.
