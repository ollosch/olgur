# Backend content deepening — spec

Status: ready-for-agent
Type: spec
Date: 2026-12-23
Source: architecture review 2026-12-21, candidates #1, #2, #3, #5, #6, and #4 validation removal

## Problem Statement

Editors change Draft content through three controllers and a Rule deletion action that each reimplement the same transaction, snapshot, Draft change, and revision rules. Three content policies and the permission projection each reimplement the same role decisions. Store and Update requests repeat validation rules while config routes bypass validation and patch immutable keys by hand. Index-entry tree invariants disagree between the schema and requests, one relationship orders by a missing column, and cascade deletion hides child deletes from Draft history. Import orchestration lives in a large console command, and table import validates a nested table schema that is about to be redesigned. Every invariant has more than one owner, so changes require synchronized edits across shallow modules and tests cross duplicated paths.

## Solution

Deepen the backend content modules so every invariant has one owner: one draft-mutation module for Rule, Index entry, and Game data writes; one content-authorization module feeding policies and the permission projection; one validation contract per content kind and typed config; one tree contract shared by Rule and Index entry; callable import modules behind a thin import command; and no nested server-side table-content validation until the generic table schema is settled. Controllers and the import command authorize, validate, and delegate instead of reimplementing the rules.

## User Stories

1. As an Editor, I want every create, update, and delete of a Rule, Index entry, or Game data record to record a Draft change with before/after values, author, classification, and a revision bump in one transaction, so content and its history cannot diverge.
2. As an Editor, I want Rule deletion to support re-parent and recursive modes and record a Draft change for every affected node, so draft review shows the full change.
3. As an Editor, I want Index-entry deletion to use the same re-parent and recursive semantics with a Draft change for every affected entry, so deleting an Index entry cannot bypass draft history.
4. As an Editor, I want creating or updating a Rule or Index entry with a parent that is itself or one of its descendants rejected, so both content trees stay acyclic.
5. As an Editor, I want an Index entry term to be unique only under the same parent, so different branches of the Index can carry the same term.
6. As an Editor, I want Index-entry children ordered consistently by term, so reading order does not depend on a missing column.
7. As an Editor, I want Store and Update requests for the same content kind to enforce the same field rules, so create and edit validation cannot drift apart.
8. As an Editor, I want the one-Sequence-of-Play-per-Module rule enforced by one validation definition for both create and update, so conflicting SOP records are impossible.
9. As a System admin, I want System and Module configuration writes to validate the whole typed configuration and preserve immutable keys automatically, so controllers never persist raw unvalidated input or restore immutable fields by hand.
10. As a System admin, I want permission decisions for Rules, Index entries, Game data, and Draft changes to come from one content-authorization module, so role outcomes stay consistent and the permission projection matches enforcement.
11. As a System admin, I want proofreading behavior to remain unchanged while content authorization is consolidated, so postponed proofreading work is not disturbed.
12. As a System admin or Editor, I want existing editor and admin access on every content route to behave as before, so deepening changes structure rather than access.
13. As an import operator, I want `import:game` to remain the interface for importing a System while orchestration moves into callable modules, so manifests, modules, users, and releases can be tested without the console layer.
14. As an import operator, I want import provisioning and version publishing to share their rules with the equivalent non-import operations, especially pending semantic-group keys, so import-created releases match releases published from the UI.
15. As an import operator, I want the comment-tolerant JSON reader available inside the import implementation, so source manifests with comments and trailing commas still import.
16. As a content author, I want table source compilation to keep only its YAML envelope checks and table import to trust nested table JSON while the generic table schema is unsettled, so schema work does not require editing two synchronized validators.
17. As a content author, I want server-side table-content validation to be reimplemented when the generic table schema is fixed, so validation returns at the right seam later.
18. As a reader, I want valid content routes and response shapes to stay behaviorally unchanged, so the frontend needs no changes for this work.
19. As a maintainer, I want `ImportCounter` left untouched for now, so an experiment does not block the import deepening.
20. As a maintainer, I want existing HTTP feature tests and importer tests to be the primary verification surface, so the refactor stays grounded in external behavior.

## Implementation Decisions

### Draft mutations

- One draft-mutation module owns the transaction, before/after snapshot, classification, revision bump, and Draft change recording for create, update, and delete of Rules, Index entries, and Game data.
- Controllers authorize, validate, and delegate; they do not open transactions or call snapshot helpers directly.
- Rule deletion modes (`re_parent` default, `recursive`) move behind the same draft-mutation interface. Index-entry deletion adopts the same modes and records a Draft change for every affected entry.
- The existing Draft change storage and revision counter remain the stored record; callers stop coordinating them independently.

### Content authorization

- One content-authorization module owns view-draft and create/update/delete decisions for Rules, Index entries, Game data, and Draft changes.
- The model policies become thin adapters that delegate to that module, and the current-user permission projection reads the same decisions instead of recomputing roles.
- `super_admin` bypass remains global and is never re-checked inside policies.
- Proofreading policy behavior stays unchanged; only shared content-authorization decisions move.
- Existing authorization outcomes for members, editors, system admins, and super admins are preserved.

### Validation and typed configuration

- Each content kind has one shared validation definition used by both Store and Update requests; the only differences are the update-only optionality and the ignored entity.
- The one-SOP-per-Module invariant exists in that single validation definition.
- System and Module configuration each have one whole-object validation and write contract. Immutable keys are enforced by that contract rather than copied and restored in controllers; controllers persist only the validated payload.
- Invalid parent references, parent cycles, and duplicate sibling terms are rejected in validation, using the shared tree guard.

### Tree contract

- Index-entry term uniqueness is per parent: `(module_id, parent_id, term)`.
- A parent must exist in the same Module for both Rules and Index entries, and a parent may not be the record itself or one of its descendants.
- Index entries are ordered by term consistently, including child relationships; no `sort_order` column is added.
- Index-entry deletion no longer relies on the database cascade to hide child deletes: the explicit deletion mode handles re-parenting or recursive deletion and records each Draft change.

### Import orchestration

- The `import:game` command becomes a thin adapter for argument handling and reporting. Manifest parsing, module/content loops, core reconciliation, provisioning, version publishing, and the comment-tolerant JSON reader move into callable import modules.
- User provisioning and core-subscription setup reuse the same provisioning action as non-import paths.
- Pending semantic-group keys are computed by one shared helper used by both import publishing and release-note coverage validation.
- CLI options, output behavior, import order, transaction boundaries, and rule-number integrity guarantees are preserved.
- `ImportCounter` is explicitly left alone; it may remain an experiment.

### Table content validation

- Delete the nested table-content validator and its unit/feature tests.
- Remove nested validation calls from table source compilation and table import.
- Table source compilation retains only the YAML envelope checks needed to build a row: top-level mapping, allowed top-level keys, required `slug`, `name`, `title`, and `blocks`, kebab-case slug, and non-empty name.
- Table import still requires each row to carry a `content` array, but does not validate the nested table schema or rule-token syntax inside it.
- Server-side table-content validation is planned to return when the generic table schema is fixed; no replacement contract is invented now.

### Compatibility

- Existing HTTP routes, response shapes, and authorization outcomes remain unchanged, except for the corrected Index-entry uniqueness, parent-cycle rejection, and deletion semantics.
- No frontend changes are required by this spec.
- Pre-production data is expendable; no data migration or compatibility code is written.

## Testing Decisions

- Good tests exercise external behavior through the highest existing seam. Content writes, authorization, validation, and tree invariants are tested through HTTP feature requests; import behavior is tested through the `import:game` command. Private helper modules are not tested directly when the feature seam already covers them.
- The draft-mutation module is verified by create/update/delete Draft change records, revision bumps, transaction rollback, and Rule/Index-entry re-parent and recursive deletions at the HTTP seam.
- Authorization tests cover the role matrix and permission projection for all content kinds, including preserving proofreading behavior.
- Validation tests cover Store/Update parity, whole-config writes, immutable keys, SOP uniqueness, duplicate terms under the same versus different parents, and self/descendant parent rejection.
- Table tests keep source-compiler envelope and canonicalization coverage, update import tests to prove nested table JSON is accepted without the deleted validator, and remove tests that only exercised the deleted validator.
- Import tests cover provisioning, core reconciliation, comment-tolerant JSON, release-note grouping, and publish parity. Prior art is the existing HTTP feature suite, importer command feature tests, policy tests, and system/module configuration tests.
- Required checks: backend full suite with 100% coverage, 100% type coverage, PHPStan zero errors, Pint and Rector clean. Reference documentation that describes removed table validation or changed content-write structure is updated.

## Out of Scope

- The generic table schema redesign and the future server-side table-content validator.
- The table player surface, table helpers, table navigation, or ordnance/vehicle viewer.
- `ImportCounter` cleanup or removal.
- Proofreading redesign or Draft access for proofreaders.
- Frontend changes, new endpoints, or data-preservation migrations.
- Missing ASL chapters, rule images, or any other content completeness work.
- Unified search and other frontend deepening specs.

## Further Notes

- Use `GLOSSARY.md` vocabulary: System, Module, Rule, Index entry, Game data, Draft change, Sequence of Play (SOP), Editor, System admin.
- Architectural vocabulary comes from the codebase-design skill: module, interface, implementation, depth, seam, adapter, leverage, locality. Each extracted module must pass the deletion test.
- The table-validator removal is deliberately interim; the user will reimplement server-side validation when the generic table schema is settled.
- No ADR conflict; the content-store ADR-0001 is frontend-only.
