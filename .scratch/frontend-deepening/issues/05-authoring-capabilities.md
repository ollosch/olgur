# 05: Authoring capabilities

**What to build:** Every authoring control asks one capability question and gets a boolean. Permission, read-only, and source mode are combined once, inside the module that owns all three inputs.

**Why:** Roughly nineteen surfaces hand-combine the same three inputs with slightly different answers, and the existing authorization composable covers only one of them.

**Blocked by:** 03: One source truth.

**Status:** resolved

## Approach

`content.ts` already owns the three inputs: `permissionsFor` (the API permission map), `readOnly` (offline or signed-out device reader), and the displayed-source projection (`usesDraftContent` / `effectiveViewMode`). Ticket 03 made the source projection authoritative. This ticket widens that existing projection with one named boolean read per authoring operation; ownership stays in the content store and no new seam/store is extracted.

Two private helpers carry the shared conjunction:

- `canAuthorDraft(moduleId)` — not read-only, Draft is the displayed source for the Module, and `content.view_draft` is granted. The last condition keeps a saved Draft that the account cannot verify read-only (`draftAccessUnverified`).
- `grants(moduleId, permission)` — the null-guarded permission lookup.

Public capability reads:

| Read | Operation | Inputs |
|---|---|---|
| `canEditContent(moduleId)` | edit Draft Rule/Index content | `canAuthorDraft` + `content.edit` |
| `canDeleteContent(moduleId)` | delete Draft content | `canAuthorDraft` + `content.edit` (the backend authorizes deletion with `content.edit`) |
| `canProofread(moduleId)` | proofread a Rule, Index entry, or game datum | `canAuthorDraft` + `content.proofread` |
| `canProofreadAnyModule` | status-fetch decision | not read-only + any Module grants `content.proofread` |
| `canProofreadSystem` | system-wide proofread list | any Module's `canProofread` is true now |
| `canAmendLatestRelease(moduleId)` | Released-view back-edit | not read-only + Released displayed + released snapshot + `version.amend_latest` |
| `canPropagateToRelease(moduleId)` | apply a Draft correction to the latest Released snapshot | `canAuthorDraft` + released snapshot + `version.amend_latest` |
| `canPublishRelease(moduleId)` | publish Draft as a new release | `canAuthorDraft` + `version.publish` (no surface consumes it yet) |
| `canManageModule(moduleId)` | edit Module metadata | not read-only + `module.update` (source-independent) |
| `canLint` | system-wide broken-link lint | not read-only + (`system.manage` or any Module's `content.edit`) |

Amend has two named reads because the operation is offered from two different surface contexts: back-editing while Released is displayed, and propagating an edit while Draft is displayed. Collapsing them would either show the back-edit wrench in Draft or the propagation offer in Released, changing today's outcomes.

`permissionsFor`, `canViewDraft`, `canViewReleased`, and `canFetchReleased` remain the raw reads behind the capabilities and the content loader. `canEditModule` is removed; it was a permission-only half-capability used solely by the deleted composable.

Surfaces rewired:

- `RuleDetailChildren` — edit, delete, proofread, back-edit. The `canEdit` prop and its recursion are removed; each control asks the store for the Rule's Module.
- `IndexEntryResult` — Index edit and proofread.
- `GameDataView` — game-data proofread.
- `EditRuleDialog` — Draft-to-Released correction offer.
- `SystemHeader` — Proofread and Broken Links menu items.
- `RuleDetailView` — no longer passes a hand-combined edit predicate.
- `proofread.ts` — `canProofread` delegates to `canProofreadAnyModule`.
- `useBrokenLinks.ts` — `canLint` removed; `SystemHeader` reads `contentStore.canLint`.
- `EditModuleView` and `SystemDetailView` — Module management reads `canManageModule`; both views enter the System first, so the store's Module map is the same one they render.
- `useAuthorization.ts` — deleted.

Preserved outcomes:

- **Player** — no edit/delete/proofread/publish/manage/lint controls; source selection and reading unchanged.
- **Editor** — Draft edit/delete/proofread only while Draft is displayed; back-edit only while Released is displayed with a released snapshot; lint in either source.
- **System admin** — all Module permissions, all capabilities, lint.
- **Signed-out device reader** — read-only: every authoring capability false; bookmarks and source selection unchanged.
- **Offline** — read-only: every authoring capability false, including lint.
- **Unverified Draft** — the saved Draft stays readable but every authoring capability is false.

## Result

- [x] The content store publishes capability reads for the operations surfaces need: edit content, delete, proofread, amend the latest release, publish, manage a Module, and lint.
- [x] No production surface combines a permission key with read-only and source mode by hand.
- [x] The pass-through authorization composable is deleted.
- [x] Player, editor, system admin, signed-out, offline, and unverified-Draft outcomes are unchanged.
- [x] Capability tests live with the store; component tests stop re-proving the conjunction.
- [x] The frontend reference describes capability reads.
- [x] The result records that ownership stayed in the content store, so ADR-0001's seam order is unchanged.

## Comments

- Store-level coverage lives in `content.spec.ts` (`authoring capabilities`): 35 cases pin each read's permission, read-only, displayed-source, released-snapshot, and unverified-Draft conjunctions. `ruleEditingGating.spec.ts` now stubs the capability reads and proves each control consumes them; component specs no longer seed permissions plus source to re-derive the conjunction.
- `SystemHeader` and `GameDataView` specs stub the capability reads. The `useBrokenLinks` lint-authorization cases moved to the store spec; the composable now owns only fetch state.
- Ownership stayed in the content store. ADR-0001 item 5 records that its non-reader-surface trigger was handled by widening the existing projection; the seam order is unchanged and no new module was extracted.
- Docs updated: `docs/reference/frontend/stores.md`, `types.md`, `ui-shell.md`, and `docs/adr/0001-content-store-seams.md`.
- Checks: `bunx vitest --run` (855 passed), `bun run type-check`, `bun run lint`.
