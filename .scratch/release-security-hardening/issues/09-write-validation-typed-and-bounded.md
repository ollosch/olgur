# 09: Tighten content and membership write validation and bounds

**What to build:** Validate back-edit content values per entity kind, add DB-aligned max lengths/array bounds across content and membership writes, validate `selected_module_id` as a subscribed Module, and reject oversize/malformed payloads with 422 before database exceptions.

**Blocked by:** 01

**Status:** resolved

- [x] In `backend/app/Http/Requests/AmendModuleVersionRequest.php`, validate `content` type/shape by `entity_type` before `ApplyModuleVersionBackEdit`: `rule` only `content` string (`max:65535`); `index_entry` only `definition`/`notes` strings (`max:65535`, at least one present); `game_datum` only `content` array; reject unknown keys, non-strings, and wrong array/string shapes with 422. Keep `entity_type`/`entity_id`/`expected_revision` rules and `ApplyModuleVersionBackEdit` behavior intact.
- [x] Add DB-aligned max lengths in shared validation: `ValidatesRule` (`number` max:255, `title` max:255, `content` max:65535), `ValidatesIndexEntry` (`term` max:255, `definition`/`notes` max:65535, `relations.rule_refs`/`relations.see_also` max:500 items with each string max:255), `ValidatesGameDatum` (`slug` max:255, `name` max:255, keep `content` array), and `StoreModuleVersionRequest` (`version_string` max:255, `notes` max:65535, `release_notes.*.note` max:65535). Ensure all string(255) columns have `max:255` and text columns accept at most `max:65535` before hitting MariaDB.
- [x] In `backend/app/Http/Requests/UpdateMembershipConfigRequest.php`, bound `config.bookmarks`, `config.sop.hidden_topics`, and `config.terrain_chart.bookmarks` to max 500 items (keeping existing per-item type/id/label bounds) and validate `config.selected_module_id` as a Module belonging to the route `system` that the authenticated user is subscribed to (422 otherwise; nullable allowed). Ensure membership config merge preserves other keys.
- [x] Add feature tests: `ModuleVersionBackEditTest` cases reject non-string content, wrong key sets, oversized strings (e.g. >65535 content, >255 slug/title/number/term) with 422 and no DB exception; `RuleControllerTest`, `IndexEntryControllerTest`, `GameDatumControllerTest` oversize column bounds; `MeTest`/membership config tests reject unsubscribed or other-system `selected_module_id`, accept subscribed module, reject over-bound bookmarks/hidden topics.
- [x] Update `docs/reference/backend.md` validation notes/columns (Rule/Index/GameDatum rules, ModuleVersion/Amend shape, membership config bounds and `selected_module_id` ownership rule).
- [x] Run `docker exec olgur-workspace-1 composer lint` and `docker exec olgur-workspace-1 composer test`.

## Comments

Implemented and verified: entity-kind amend content validation, DB-aligned max lengths and array bounds, subscribed selected_module ownership validation, tests and docs. Full `composer test` green.
