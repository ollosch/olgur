# Create Rule UI

Status: ready-for-agent
Type: spec
Date: 2026-12-30
Source: Owner grilling session on 2026-12-30 (feature F01).

## Problem Statement

The backend already supports creating Rules (POST `/api/systems/{system}/modules/{module}/rules`), and the frontend supports editing, deleting, and moving (changing `parent_id` in the edit dialog) Rules. There is no way for an editor to create a Rule from the UI: no button, dialog, store action, or mutation seam method.

## Solution

Add a Create Rule dialog and entry points for editors. Reuse the edit-dialog form/ParentPicker components, submit through the content mutation seam to the existing create endpoint, and patch the loaded/saved Draft content so the new Rule appears in the tree and reader immediately.

## Implementation Decisions

- Access: draft editors only (`contentStore.canEditContent(moduleId)`), with the same offline/read-only guard and error feedback as edit.
- Entry points: an "Add rule" action adjacent to Edit on the rule detail header (parent defaults to the current rule, creating a child), and a root-level create action from the rule tree/module surface with `parent_id = null`. The dialog's ParentPicker allows changing parent within the current module.
- Dialog fields: number, title, content (Markdown), parent. Reuse `EditRuleDialog` layout/form composables and `ParentPicker`/`RuleSearchInput`; no Released propagation option (new Rule is Draft only), no classification UI (matches existing update path).
- `sort_order`: backend requires it; compute at submit as the next sibling order (max existing sibling `sort_order` + 1, or 0 when no siblings) for the chosen parent.
- Add `createRule` to `ContentMutationSeam`/`contentMutations.ts` (needs a POST helper in mutation deps), `contentStore.createRule`, and append helpers for loaded/saved Draft copies. Only mirror into loaded content while Draft is displayed, following the existing draft-write rule; patch saved Draft cache copy when present.
- After success, close the dialog and open/select the created Rule (and keep the tree consistent). Backend and API resources stay unchanged.

## Testing Decisions

- Add `contentMutations`/content store tests for create POST payload, error mapping, read-only/offline gating, live-only-when-Draft and saved-copy append behavior.
- Add dialog/component tests for field validation, parent picker, sort_order computation, discard confirmation, and the two entry points (child/root); update editing gating specs.
- Update docs (frontend reference) for rule creation; run frontend type-check/lint/Vitest and `docker exec olgur-workspace-1 composer test` if any PHP changes (none expected).

## Out of Scope

- Drag-and-drop reordering, sibling sort editing, or tree context menus beyond the create affordances.
- Backend/API changes; auto-numbering rules.
- Delete/move UX changes (already implemented).

## Further Notes

- Owner confirmed Delete and move (set new parent via edit) already exist; only Create is missing.
