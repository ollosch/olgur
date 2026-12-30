# Proofreading Redesign

Status: ready-for-agent
Type: spec
Date: 2026-12-30
Source: Owner grilling session on 2026-12-30 (Q1–Q17).

## Problem Statement

Proofreading currently overlaps the wrong content source and surface: it can be applied in either Draft or Released view, covers only Rules and Index entries, and offers a system-wide Proofread list that is ugly and not useful. Its permission model treats System admins and Module editors as implicit proofreaders across any subscribed Module, while plain members need an explicit flag, and the toggle shows action words (“Mark done”, “Remove”) plus a `count/threshold` label rather than a clean review control.

Proofreading only makes sense for content players can actually read. Review marks should represent confidence in Released content, survive edits, back-edits, and new releases unless an admin deliberately resets them per Module, and be available on the proofreadable content kinds — Rules, root Index entries, generic Tables, and the ASL Vehicle and Ordnance records — without exposing Draft content or requiring a broader permission redesign. SOP and Formation Manager records are not proofreadable.

## Solution

Make proofreading a **Released-content-only** review feature with per-entity toggles and no Proofread list:

- Every **Rule** is independently proofreadable.
- Only **root Index entries** are proofreadable; marking a root implies its whole subtree. Child Index entries have no marks, toggles, or list rows.
- **Game data** records (`GameDatum`) are proofreadable as one entity only for type **Table**, **Vehicle**, and **Ordnance**. Generic Tables, plus the ASL-specific Vehicle and Ordnance records, are in scope; SOP and Formation records are not proofreadable. Per-record toggles appear on the Released surfaces where those records are viewed.
- Marks attach to the stable content entity id, not a released snapshot id, so they survive Draft edits, **Back-edits**, new revisions, and new releases. Nothing resets automatically.
- A **System admin** can manually reset all proofread marks for one **Module**.
- Permission to proofread a Module requires viewing it and qualifying as a System admin, an Editor of that Module, or a holder of the per-System `proofreader` flag. The flag never grants Module access, edit rights, or Draft content access.
- The toggle shows only a checkmark and the integer distinct-user count, clicks to add or remove the caller’s own mark, and colors the count by progress toward the System’s `proofread_threshold`: red below 50%, yellow from 50% through below the threshold, green when the threshold is reached.
- Remove the Proofread list/dialog and its System menu entry for now.

## User Stories

1. As a player reading Released content, I want proofreading controls only on Released content, so that review marks never apply to unpublished Draft changes.
2. As a player viewing Draft content, I want no proofreading controls or Proofread menu entries, so that the Draft editing surface stays free of review UI.
3. As a reader of a Module with no Released snapshot, I want nothing shown as proofreadable, so that I am not offered review actions for content that is not available to read.
4. As a reviewer, I want any Rule in Released content to be proofreadable independently, including parent or container Rules, so that each Rule can carry its own review confidence.
5. As a reviewer, I want a parent Rule’s mark not to imply anything about its child Rules, and vice versa, so that Rule reviews remain independent.
6. As a reviewer, I want only root Index entries to have proofread controls, so that proofreading a root entry covers its whole subtree without redundant child marks.
7. As a reviewer, I want child Index entries to show no proofread mark or toggle, so that implied coverage is clear.
8. As a reviewer, I want proofreadable Game data to include generic Tables and, as an ASL special, Vehicle and Ordnance records, so that those content entities can be reviewed without adding proofreading to SOP or Formation.
9. As a reviewer of a Table, I want the proofread toggle to mark the Table’s `GameDatum` record, not each internal table row, so that review attaches to the content entity that can be proofread.
10. As a Tank Tool user, I want a proofread toggle on each Vehicle and Ordnance record in Released content, so that I can mark individual unit records.
11. As a user viewing SOP or Formation Manager, I want no proofread toggle or proofread treatment, so that those surfaces stay free of review controls.
12. As a developer, I want proofread requests for SOP or Formation `GameDatum` records rejected by the backend, so that UI omission matches backend enforcement.
13. As a reviewer clicking an unmarked entity’s toggle, I want my mark added immediately, so that reviewing takes one click.
14. As a reviewer clicking an already-marked entity’s toggle, I want my mark removed, so that I can retract my own review.
15. As a reviewer, I want the toggle to show only a checkmark and the raw integer count, so that the control is compact and free of action words.
16. As a reviewer with a screen reader, I want the toggle to have an accessible label describing whether it adds or removes my proofread mark, so that the icon-only visible control remains understandable.
17. As a reviewer, I want the count colored red below 50% of the threshold, yellow from 50% up to but excluding the threshold, and green once the threshold is reached, so that progress is visible at a glance.
18. As a reviewer, I want the count to represent distinct users who marked the entity, so that repeated clicks by one user never inflate progress.
19. As a reviewer, I want my own click to be idempotent, so that I cannot create multiple marks for the same entity.
20. As a reviewer, I want proofread counts to survive Draft edits, Back-edits, revisions, and new Module releases, so that releasing new content does not erase review history without an admin decision.
21. As a reviewer, I want proofread marks keyed to the stable content entity rather than a released snapshot row, so that the same Rule, root Index entry, or Game data record keeps its review state across releases.
22. As a System admin, I want a manual per-Module reset action, so that I can decide when review confidence for a Module should start over.
23. As a System admin, I want resetting proofreading for a Module to clear all proofread marks for that Module’s content entities without touching other Modules, so that the reset scope is predictable.
24. As a System admin, I want reset proofreading to require confirmation, so that a destructive review reset is deliberate.
25. As a Module Editor, I want to be unable to reset Module-wide proofreading, so that destructive review resets remain with System administration.
26. As a System admin, I want to proofread any Module in the System without a Subscription, so that administration and review of all Modules stays possible.
27. As an Editor of a Module, I want to proofread that Module’s Released content without holding the separate `proofreader` flag, so that my Module ownership implicitly covers review.
28. As an Editor of one Module, I want to be denied automatic proofreading on another Module I merely subscribe to, so that editing one Module does not grant review rights elsewhere.
29. As an Editor who wants to proofread another subscribed Module without editing it, I want to be granted the `proofreader` flag, so that I can review that Module without gaining edit rights.
30. As a subscribed member granted the `proofreader` flag, I want to proofread my subscribed Modules’ Released content, so that I can contribute review marks without becoming an editor.
31. As a `proofreader`-flagged member without a Subscription to a Module, I want no access to that Module, so that the proofread flag never becomes an access grant.
32. As a `proofreader`-flagged member, I want no Draft content access, no edit rights, and no Module access, so that proofreading stays review-only.
33. As a member whose editor role is removed while my explicit `proofreader` flag remains, I want to keep proofreading my subscribed Modules, so that my explicit grant is respected across role changes.
34. As an Editor who was never explicitly granted the `proofreader` flag, I want to lose proofreading when my editor role is removed, so that implicit proofreading ends with the role that granted it.
35. As a System admin managing members, I want to grant or revoke the `proofreader` flag for non-admin members including editors, so that I can control proofreading for Modules they do not edit.
36. As a System admin managing members, I want System admins shown as automatic proofreaders rather than being offered an editable proofreader flag, so that the membership model stays understandable.
37. As a System admin, I want role changes not to auto-set or auto-clear an explicit `proofreader` flag, so that explicit grants and removals are always deliberate.
38. As a System admin, I want the membership API and member manager to continue supporting `proofreader` grants, so that the existing Membership model remains the home of the permission.
39. As a user, I want the old Proofread list/dialog and System menu entry removed, so that the only proofreading affordance is the per-entity toggle.
40. As a reviewer, I want proofreading to remain online-only, consistent with other server-backed review data, so that no offline write queue is introduced.
41. As a reviewer, I want a proofread request for Draft-only content, a non-root Index entry, or content outside the latest Released snapshot to be rejected, so that the Released-only model is enforced by the backend.
42. As a member with permission to view multiple Modules, I want proofread status filtered to Modules I can view, so that marks from hidden Modules are not exposed.
43. As a System admin, I want the System’s `proofread_threshold` (default 3) to continue controlling the green threshold and toggle progress colors, so that Systems can tune required review confidence.
44. As a developer, I want the proofread policy and the frontend `content.proofread` projection to agree, so that UI visibility matches backend enforcement.
45. As a developer, I want the existing released-content identity normalization to keep proofread marks aligned with Draft and Released entities, so that marks do not depend on released snapshot identifiers.
46. As a developer, I want proofreading coverage tests across Rules, root Index entries, Tables, and ASL Vehicle/Ordnance records, plus rejection/absence for SOP and Formation, so that future surfaces cannot silently lose or add proofread support.
47. As a developer, I want no data-preservation or compatibility layer for the old proofreading direction, so that the implementation can be clean pre-production.

## Implementation Decisions

### Proofreadable content

- Proofreading targets **Released content** only: content in the latest released snapshot of a Module.
- The latest released snapshot of each Module is the source of truth for whether an entity is currently proofreadable.
- **Rule:** every Rule in Released content is proofreadable independently; parent/container Rules are included and there is no parent/child rollup.
- **Index entry:** only root Index entries (released entries with no parent in the released snapshot) are proofreadable. A mark on a root implies its subtree; child Index entries are never valid proofread targets and expose no toggle.
- **Game data:** only `GameDatum` records of type **Table**, **Vehicle**, and **Ordnance** are proofreadable as one entity. SOP and Formation records are not proofreadable. Internal rows of a Table are not separate proofread targets. Non-GameDatum surfaces such as the hardcoded TEC are not proofreadable under this spec.
- Backend validation rejects proofread marks for Draft-only entities, entities outside the caller’s System, non-root Index entries, SOP and Formation records, and entities absent from the latest Released snapshot.

### Mark identity and persistence

- A proofread mark belongs to one user, one System, one content entity type, and one stable content entity id.
- The stable content entity id is the logical content entity id carried across released snapshots by the existing released-content normalization (`rule_id`, `index_entry_id`, `game_datum_id`), not a released snapshot row id.
- Marks are unique per user/entity and add/remove operations are idempotent.
- Counts are distinct users per entity. The System `proofread_threshold` (default 3) remains configurable through System config.
- Marks survive Draft edits, Back-edits, Module revisions, and new Module releases. Nothing resets marks automatically on edit, Back-edit, or publish.
- A **System admin** (with global super-admin bypass) may manually reset proofreading for one Module. Reset clears all proofread marks for that Module’s content entities and leaves other Modules’ marks untouched.
- The existing polymorphic proofread record shape remains the model home for marks; no data migration or compatibility layer is required pre-production.

### Permissions

- A user must hold a **Membership** in the System.
- The user must be able to view the target Module: a **System admin** can view all Modules in the System without a Subscription; any other user must be subscribed to the Module.
- The user qualifies to proofread the target Module when any of the following is true:
  - the user is a **System admin** for the System; or
  - the user is an **Editor** on the Subscription to the target Module; or
  - the user’s Membership holds the per-System `proofreader` flag.
- Being an Editor of a different Module does not qualify the user to proofread the target Module. To proofread another subscribed Module without editing it, the user must hold the `proofreader` flag or have editor on that Module.
- The `proofreader` flag grants no Module access, no content edit, and no Draft content access. Reviewing remains online-only and review-only.
- The backend proofread policy is authoritative. The permission map exposes `content.proofread` per Module using the same decision.
- `memberships.proofreader` remains the stored per-System flag. System admins and Editors get proofreading implicitly without the stored flag being auto-written. Role changes do not auto-set or auto-clear the stored flag.
- Membership management shows the proofreader toggle for non-admin members, including Editors. System admins show proofreading as automatic rather than presenting an editable proofreader flag.
- The membership API continues to grant/revoke the `proofreader` flag; an Editor granted the flag can proofread other subscribed Modules without editing them.

### Proofreading UI

- Proofreading controls appear only while **Released** content is displayed. Draft view exposes no proofread toggles, no Proofread list, and no System menu entry.
- Remove the system-wide Proofread dialog/list, its System menu entry, and needs-proofreading derivation for now.
- The per-entity toggle displays only a checkmark icon and the raw integer count (`✓ 1`, `✓ 2`, …), including `✓ 0` when unmarked. No `/threshold`, no action words, and no “Mark done”/“Remove” text.
- Clicking an unmarked toggle adds the current user’s mark; clicking a marked toggle removes it. The toggle exposes an accessible label/tooltip describing add versus remove.
- Toggle color uses `count / threshold`:
  - `< 50%`: red
  - `>= 50%` and below the threshold: yellow
  - `>= 100%` (threshold reached): green
- Game data proofread toggles attach to the record’s surface:
  - Table surface header for the currently selected Table `GameDatum` record.
  - Tank Tool unit detail view for each Vehicle and Ordnance `GameDatum` record.
- SOP and Formation Manager surfaces expose no proofread toggles or marks.
- Rules and root Index entries continue to show toggles where they are displayed in Released content; child Index entries never show one.

### API contracts

- Proofread status endpoints remain System-scoped:
  - `GET /api/systems/{system}/proofreads` returns the threshold and the per-entity status map (`count`, `me`) for valid targets filtered to Modules the caller can view.
  - `POST /api/systems/{system}/proofreads` accepts `{ entity_type, entity_id }`, validates the target against the latest Released snapshot and eligible entity rules, records the caller’s mark idempotently, and returns the updated status map.
  - `DELETE /api/systems/{system}/proofreads/{entity_type}/{entity_id}` removes the caller’s own mark when they still qualify to proofread that Module.
- Manual reset is a System-admin-only endpoint per Module: `DELETE /api/systems/{system}/modules/{module}/proofreads`, returning `204` after clearing that Module’s proofread marks. Super-admin bypass remains governed by the global authorization hook.
- Authorization for proofread create/delete follows the existing FormRequest/policy seam; reset authorization follows the existing policy seam.

### Documentation

- Update backend and frontend reference documentation to describe Released-only proofreading, the revised permission rule, stable entity marks, manual per-Module reset, toggle appearance/colors, Game data coverage, and the removed Proofread list.
- The Proofreading section has been removed from the future-features notes; the glossary defines the updated **Proofreader** role.

## Testing Decisions

A good test asserts externally observable behavior at the highest available seam, not implementation shape: HTTP status/validation/database effects for backend proofread behavior, permission-map outcomes for projected capabilities, and rendered toggle visibility/content/color/actions for frontend surfaces. Avoid tests that only inspect private store internals or component implementation details.

- **Backend HTTP feature seam:** extend proofread controller/policy/permission-map feature coverage for:
  - Released-only target eligibility: Draft-only content rejected, any released Rule accepted, root Index accepted, child Index rejected, Table/Vehicle/Ordnance Game data accepted, SOP/Formation Game data rejected, out-of-System target rejected.
  - Permission matrix: System admin without Subscription, Editor of target Module, Editor of another Module denied, `proofreader`-flagged subscriber accepted, `proofreader` flag without Subscription denied, plain subscriber denied, and `content.proofread` matching those outcomes.
  - Mark semantics: one mark per user/entity, distinct-user count, add/remove behavior, status filtering to viewable Modules.
  - Persistence across Back-edit and new release: marks on stable content ids remain counted after a Back-edit and after publishing a new Module release.
  - Manual reset: System-admin-only authorization, Editor denied, super-admin bypass, clears only the target Module’s marks and leaves other Modules intact.
  - Membership behavior: proofreader grant/revoke API remains available for non-admin members including Editors; stored flags are not implicitly set/cleared by role changes.
- **Frontend store/API seam:** use the shared fake content source/content store seam to verify proofread status loading, capability gating in Released mode only, add/remove actions, counts, threshold color bands, removal of needs-proofreading/list state, and reset action responses.
- **Frontend component/service surface tests:** verify:
  - Toggle visible content is only checkmark + integer count; accessible add/remove label; click adds/removes; red/yellow/green boundaries including 0%, 50%, just below threshold, and threshold reached.
  - Rule toggle available in Released view for any Rule, hidden in Draft view; root Index toggle shown, child Index toggle absent.
  - Game data toggles present on the selected Table and Tank Tool Vehicle/Ordnance detail surfaces, hidden in Draft, and absent from SOP and Formation Manager surfaces.
  - System menu no longer exposes Proofread; removed list behavior is not reintroduced.
  - Membership manager shows proofreader toggle for non-admin members including Editors and shows System admins as automatic proofreaders.
  - Per-Module reset action appears only for System admins and requires confirmation before clearing.
- **Prior art:** existing proofread controller/policy/permission-map feature suites, membership feature suites, read-path cost checks, proofread store/component tests, content-store capability tests, tool surface component suites, and membership manager tests provide the patterns to extend.
- Verification for implementation tickets follows repo rules: backend full `composer test` for PHP changes and frontend type-check/lint/Vitest for frontend changes; update reference docs alongside behavior.

## Out of Scope

- Reintroducing or redesigning a Proofread list/dialog, needs-proofreading browser, or system-wide review queue.
- Review comments, notes, history, attribution UI, notifications, or audit log for proofreading.
- Draft proofreading, proofreader Draft content access, or permission changes beyond the `proofreader` flag/module-access model described here.
- Automatic reset of marks on edit, Back-edit, publish, or deletion.
- Offline proofreading or an offline write queue.
- A separate Module admin role.
- Proofreading individual child Index entries or internal rows of a Table.
- Proofreading SOP or Formation Manager records.
- Proofreading non-GameDatum content such as hardcoded TEC data.
- Authoring-mode/chrome separation and broader permission-system redesign.
- Data-preservation or compatibility code for old proofreading behavior.

## Further Notes

- Owner confirmed proofreading should be kept and redesigned, not dropped.
- Owner confirmed the Proofread list should be removed for now; it is ugly and not functional.
- Owner explicitly left the decision of when to reset a Module’s proofreading to the System admin/designer; the system must not reset automatically.
- Only Table, Vehicle, and Ordnance `GameDatum` types are in scope; SOP and Formation records and the hardcoded TEC are not proofreadable.
- The conflict between transparent editor proofreading and editors needing the flag for other Modules is resolved by showing the proofreader toggle to all non-admin members including Editors, while System admins see automatic proofreading.
- No implementation is included in this spec; tickets below implement it.
