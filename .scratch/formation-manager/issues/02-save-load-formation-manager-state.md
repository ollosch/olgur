# 02: Save and load Formation Manager state in one server slot

**What to build:** The Formation Manager explicitly saves its working state to one server-side slot per user, module, and tool, and loads that slot automatically when opened. The shared `tool_states` table and scoped Formation Manager endpoints establish persistence without introducing a table per tool. Save status, offline/signed-out behavior, module scoping, and tolerant loading are visible and tested.

**Blocked by:** 01 — Import the Arracourt formation roster and open the Formation Manager

**Status:** ready-for-agent

- [ ] A shared `tool_states` table stores id, user, module, tool id, name, JSON content, and timestamps, indexed by user/module/tool without enforcing a single-row constraint.
- [ ] Authenticated scoped GET and PUT endpoints manage the current user's Formation Manager state (`tool = formation-manager`) for a module: GET returns the state or `{ data: null }`; PUT validates and upserts the single current row while preserving its id; other tool rows and other users' rows are inaccessible.
- [ ] A policy enforces module-content access for reading and saving state, with the existing `super_admin` bypass; deleting the user or module cascades state.
- [ ] The frontend Formation Manager store loads the saved state when the panel opens for a module, starts empty when none exists, scopes working state by module, clears on System exit, and keeps in-memory edits across panel close/reopen within the session.
- [ ] An explicit Save button persists the version-1 state document; saved/unsaved/saving/error indicators are shown; failed saves preserve working state; Save is disabled while offline, signed out, or in flight with explanatory messaging and no hidden queue.
- [ ] Loading is tolerant: unsupported/missing/malformed document versions start empty with a warning; unknown side/formation/unit references are skipped with a dismissible warning while valid state loads.
- [ ] Backend policy/API/import-adjacent tests and frontend store/surface tests cover loading, saving, overwrite, scoping, authorization, validation, and failure behavior; full project checks pass.
