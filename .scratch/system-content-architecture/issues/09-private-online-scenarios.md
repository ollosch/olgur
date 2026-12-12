# 09: Revisit private online Save games

**What to build:** Deferred discussion of private online Save games. This is not approved for implementation.

**Blocked by:** 08: Revisit Module-aware Save game files.

**Status:** needs-info

**Known direction:** A Save game may contain additional Tool configuration but never System configuration. The user has deferred persistence and save-flow design; a separate per-user, per-Module table was discussed but not specified.

## Earlier proposals to revisit

These are retained as discussion history, not approved acceptance criteria:

- Online Save games are private, scoped to the selected Module, and contain the complete current play state.
- Names are unique per user and Module; Save updates an opened online save and Save as creates another.
- A name conflict offers overwrite or Save as, never merge; cancelled or rejected actions preserve current work.
- JSON files and online saves are independent copies. ASL Save games and migration of legacy test data were previously out of scope.
