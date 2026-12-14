# 06: Two-state topic filtering and SOP preferences

**What to build:** The SOP topic/settings popover with visible/hidden checkboxes, group and leaf-topic controls, explicit Save/Reset, membership-persisted hidden topics, and the inline/popup nested-list preference with a content default and member override.

**Blocked by:** 05 (real SOP surface, data cutover, and navigation cleanup).

**Status:** resolved

- [x] Each topic has one checkbox with only visible and hidden states.
- [x] A group checkbox toggles all of its child topics; partially hidden groups show an indeterminate state.
- [x] Groups with no subtopics are directly checkable leaf topics.
- [x] Filtering affects sentence fragments, shared-term references, and nested-list items, and removes empty lines, steps, parts, and phases.
- [x] Topic selection is initialized from membership preferences and can differ per member and System.
- [x] Save persists hidden topics and the nested-list presentation override through a membership adapter, and reports success.
- [x] Reset sets all topics visible locally but does not save.
- [x] The same popover exposes the nested-list Inline/Popup control.
- [x] Effective nested-list mode is the member override, then the SOP content default, then inline.
- [x] The membership contract validates only inline or popup for the override.
- [x] Bold-topic support is removed end-to-end from the viewer, membership contract, validation, serialization, tests, and documentation; hidden topics keep the existing stored field.
- [x] The viewer consumes a serializable preference state and does not write membership directly; the persistence adapter can later be replaced by Scenario/Tool init/save hooks.
- [x] Backend, frontend, type-check, lint, and static-analysis checks pass.
- [x] Documentation is updated for the membership preference contract and removed bold support.

## Comments

- Approved spec: `.scratch/sop-viewer/spec.md`.
- The central configuration modal, Scenario/Save-game hooks, and the future standard-scenario reset baseline remain out of scope.

- Resolved; tracked code and docs committed as `5fd3773 feat(sop): two-state topic filtering and membership preferences`.
- Membership contract: `MembershipConfig` drops `bold_tags` and adds nullable `sop_nested_lists` (`inline`/`popup` only, otherwise null); `UpdateMembershipConfigRequest` rejects other values with 422. `ignored_tags` remains the stored hidden-topic list. Frontend `MembershipConfig` updated accordingly.
- Viewer: `SequenceOfPlay` keeps a local editable serializable `SopPreferenceState` initialized/resynchronized from membership-supplied preferences and persists only through a `savePreferences` adapter prop (no membership-store import). `SystemView` wires the adapter to `membershipStore.updateMembership(systemId, { ignored_tags, sop_nested_lists })`.
- Popover (`SopSettingsPopover.vue`): two-state topic checkboxes (no bold/third state), group checkbox toggling all children with indeterminate partial state, direct checkboxes for leaf groups, expand/collapse arrows using session `expandedGroups`, nested-list Inline/Popup control, explicit Save (success/failure toast) and Reset (local hidden topics only, no PATCH, nested override preserved). Effective nested mode is member override, then content default, then inline. Hidden when content has neither topics nor nested lists; topic-less content with nested lists still exposes the nested control.
- Tests: backend membership cast/validation/serialization/round-trip and invalid-value rejection; frontend viewer preference init/resync, popover filtering, group/leaf/indeterminate, Save/Reset adapter payloads, inline/popup precedence, no-topic/no-list behavior, and SystemView membership PATCH/reset integration. Tracked repo has no remaining `bold_tags`/`boldTags` bolding references.
- Docs/glossary: updated backend membership table, frontend types/stores/ui-shell maps, and added settings-scope glossary entries (Olgur preferences, Membership preferences, Module configuration).
- Checks: frontend `bunx vitest run` 85 files/1028 tests, `type-check`, `lint`; backend `composer test` 848 tests, 100% coverage and type coverage, PHPStan/Rector/Pint clean.
- Remaining concerns: ignored converter still mentions `bold_tags` in an input-key ignore list (not tracked/shipped). Data-level review markers remain as recorded in tickets 02–04 (9 TODO markers, 26 plain citations).
