# 01: Revisit Module-aware Save game files

**What to build:** Deferred discussion of Module-aware Save game files. This is not approved for implementation.

**Blocked by:** [System content issue 07: Supply Formation Manager from Module content](../../system-content-architecture/issues/07-module-formation-content.md).

**Status:** needs-info

**Origin:** System content architecture issue 08; postponed with Scenarios and Save games.

**Known direction:** A Module-provided Scenario and a player's Save game use the same JSON format, except a Save game may add other Tool configuration. The format can hold state for several Tools, each keyed by resource slug; neither contains System configuration. The user has deferred the save-game design and implementation, including the meaning of the envisioned personal "save folder."

## Earlier proposals to revisit

These are retained as discussion history, not approved acceptance criteria:

- Files identify their System and Module and contain the complete Formation Manager play state.
- Import creates an independent working copy; a wrong-Module file leaves current work and selection untouched and explains which Module is needed.
- Reimporting Module data does not alter an existing Save game; JSON saves can work offline when required content is available.
- Closing or switching Modules handles unsaved changes; legacy test-data compatibility and ASL Save games were previously out of scope.
