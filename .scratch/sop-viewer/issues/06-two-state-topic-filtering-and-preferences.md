# 06: Two-state topic filtering and SOP preferences

**What to build:** The SOP topic/settings popover with visible/hidden checkboxes, group and leaf-topic controls, explicit Save/Reset, membership-persisted hidden topics, and the inline/popup nested-list preference with a content default and member override.

**Blocked by:** 05 (real SOP surface, data cutover, and navigation cleanup).

**Status:** ready-for-agent

- [ ] Each topic has one checkbox with only visible and hidden states.
- [ ] A group checkbox toggles all of its child topics; partially hidden groups show an indeterminate state.
- [ ] Groups with no subtopics are directly checkable leaf topics.
- [ ] Filtering affects sentence fragments, shared-term references, and nested-list items, and removes empty lines, steps, parts, and phases.
- [ ] Topic selection is initialized from membership preferences and can differ per member and System.
- [ ] Save persists hidden topics and the nested-list presentation override through a membership adapter, and reports success.
- [ ] Reset sets all topics visible locally but does not save.
- [ ] The same popover exposes the nested-list Inline/Popup control.
- [ ] Effective nested-list mode is the member override, then the SOP content default, then inline.
- [ ] The membership contract validates only inline or popup for the override.
- [ ] Bold-topic support is removed end-to-end from the viewer, membership contract, validation, serialization, tests, and documentation; hidden topics keep the existing stored field.
- [ ] The viewer consumes a serializable preference state and does not write membership directly; the persistence adapter can later be replaced by Scenario/Tool init/save hooks.
- [ ] Backend, frontend, type-check, lint, and static-analysis checks pass.
- [ ] Documentation is updated for the membership preference contract and removed bold support.

## Comments

- Approved spec: `.scratch/sop-viewer/spec.md`.
- The central configuration modal, Scenario/Save-game hooks, and the future standard-scenario reset baseline remain out of scope.
