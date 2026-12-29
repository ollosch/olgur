# Naming, glossary, and docs reconciliation

Status: complete
Type: spec
Date: 2026-12-29
Source: Pre-release architecture review cards `naming-glossary` ("Align naming and docs with GLOSSARY.md") and `content-tool-concerns` ("Revisit the ADR-0001 seam trigger for tool data in content.ts"); owner decision on external Markdown links/images.

## Problem Statement

Names and reference docs drift from `GLOSSARY.md` and from current behavior, so readers and future agents reason about a different domain than the code implements:

- The glossary says **Index entry**, while code/API/cache/manifest identifiers use the `index` content kind, version route/manifest key `index`, and draft route `index-entries`.
- The glossary says **Game data**, while code uses `GameDatum`, `game_data`, `game-data`, and `gameData`; prose sometimes says "game item/asset".
- **Manifest** is defined as the per-system release/content response, but the importer also has an "import manifest" (`GameImportManifest`, `data/*/index.json`).
- `GLOSSARY.md` defines **Proofreader** as a System admin or a Module's Editor (no separate role), while `docs/reference/backend.md` still describes the legacy `membership.proofreader` flag as a separate role; the separate security `proofread-projection` work updates the proofread semantics and must be coordinated so docs/glossary do not contradict.
- `docs/reference/frontend/flows.md` says `canSwitchView` is true only with `content.view_draft`, but code (and `stores.md`) also allows a cached Draft copy on the device.
- `docs/reference/backend.md` and the spec proposals must agree on subscription behavior: current controllers/policies allow stubbed self-service join/subscribe/unsubscribe when `StubbedPayments` is enabled, admin-created subscriptions may pass `editor` via `StoreSubscriptionRequest`/`SubscriptionController::store` -> `SubscribeToModule::execute(User, Module, bool $editor = false)` (self-service strips `editor` to false), admin subscription update toggles `editor`, and core auto-subscription remains; the docs previously described the self-service flow as future-only and users as unable to self-subscribe or remove their own subscriptions.
- `content.ts` has absorbed tool-owned projections (formation roster parsing, vehicle/ordnance/table projections, TEC preference normalization) and has a few test-only public exports (`isRuleAvailable`, `hasRuleReference`, `allGameData`), while ADR-0001's seam inventory and the `stores.md` ownership map have not been revisited after content-mutation-architecture work.

## Solution

This is the final docs/glossary reconciliation spec after the feature specs land. Update vocabulary and reference maps to match the actual code and canonical glossary, record the closed decisions, and reconcile ADR-0001/ownership mapping. Do not duplicate implementation tickets owned by other specs; coordinate with them and only consume their outcomes.

### Vocabulary decisions

- **Canonical prose and UI terms:** use **Index entry**, **Game data**, and **Manifest** per `GLOSSARY.md`. Existing technical identifiers (`index` content kind/route/manifest/cache key, `index-entries` draft collection route, `GameDatum`/`game_data`/`game-data`/`gameData`) stay as technical encodings for now; document the mapping in `GLOSSARY.md` and backend/frontend reference docs. New identifiers, docs prose, and UI copy use the glossary term; renaming existing API/cache keys is not part of this pass.
- **Manifest disambiguation:** **Manifest** remains the per-system response describing released versions and content URLs. Call the importer input an **import manifest** (for example `data/*/index.json` / `GameImportManifest`) and qualify roster/other local manifests explicitly; never use unqualified "Manifest" for importer/compiler inputs.
- **Slug contracts:** record the current slug rules in the backend reference: System slug globally unique, Module slug unique per System, Game data slug unique per Module + type, System resources share a slug within a System (Module override), and importer-generated game-data slugs use `<type>-<id>`.
- **Subscription/self-service behavior:** document what the code does today — admins grant subscriptions; when `StubbedPayments` is enabled, authenticated users may self-join a System, self-subscribe to a Module, and self-unsubscribe, but cannot grant themselves admin/editor. Admin-created subscriptions may pass `editor` via `StoreSubscriptionRequest`/`SubscriptionController::store` -> `SubscribeToModule::execute(User, Module, bool $editor = false)` (self-service strips `editor` to false), admin subscription update toggles `editor`, and core auto-subscription remains non-editor. Keep the postponed self-service UI gating note in `.scratch/next-features.md` untouched.
- **Proofreader semantics:** coordinate with the security `proofread-projection` spec. Its landing decides the canonical role/flag/permission projection; update `GLOSSARY.md` and `docs/reference/backend.md` (Membership fields, Authorization Summary, Proofread API auth, `content.view_draft` note) together to match that decision and the final code, never contradicting the glossary. Do not independently change code semantics here.
- **Stale flow contract:** `canSwitchView` is true when Draft is readable from server `content.view_draft` or from a Draft copy saved on the device; update `flows.md` to match code and `stores.md`.

### ADR-0001 and ownership map

- Retain `docs/adr/0001-content-store-seams.md` as the historical accepted record; do not delete or rewrite its historical decision narrative.
- After content-mutation-architecture work lands, update the `contentStore ownership map` in `docs/reference/frontend/stores.md` to reflect the current interfaces/callers/tests/couplings/seam triggers, including the current content-kind/mutation seams. If the seam inventory, order, or triggers change, record a new ADR (for example `0003`) that supersedes ADR-0001 with a link back; otherwise record the re-evaluation in the ownership map.
- Explicitly re-evaluate ADR-0001's seam inventory against tool projections in `frontend/src/stores/content.ts` (`activeFormationRoster`/`parseFormationRoster`, `activeTables`, `activeVehicles`, `activeOrdnance`/`hasTankData`, TEC preference normalization, and similar tool data). Apply the `content-tool-concerns` decision: do not extract a tool-projection seam for size alone; extract a game-data/tool projection seam only when the next concrete tool need lands and passes the ADR deletion test, otherwise keep composition in `content.ts` and document the trigger.
- Remove or wire the test-only exports (`isRuleAvailable`, `hasRuleReference`, `allGameData`) as part of the seam cleanup, updating tests and the ownership map interface lists. Coordinate with content-mutation-architecture work to avoid conflicting edits.

### Closed decisions

- **External Markdown links/images:** Accepted / no action (owner decision). Authored Markdown may link to and embed arbitrary external URLs; do not restrict hosts/proxy images/add link attributes in this pass. Record this policy in `docs/reference/frontend/ui-shell.md` alongside the Markdown rendering rules. `{{I:…}}` remains an in-app Rule image token that derives the generic `/api/images/...` URL from the owning System/Module; it is not an external Markdown image. No `renderContent.ts` code change.
- **External media policy recorded, not hardened:** the security review's `markdown-external-media` card is closed by this owner decision; do not open a hardening ticket for it.

## User Stories

1. As a maintainer, I want glossary terms and code/API identifiers mapped explicitly, so that future work uses one vocabulary without breaking existing technical keys.
2. As an agent, I want reference docs to describe current subscription/self-service/slug behavior, so that I do not implement against false claims.
3. As an agent, I want proofreader docs to agree with the security spec and glossary, so that the domain model does not contradict itself.
4. As a reader, I want external Markdown links/images behavior documented as accepted, so that future agents do not re-open a closed policy.
5. As a maintainer, I want ADR-0001 preserved as history while the live ownership map and seam decisions reflect current `content.ts`, so that we neither forget the original decision nor ignore new responsibilities.
6. As a maintainer, I want test-only store exports removed or wired, so that the public store interface reflects real application contracts.

## Implementation Decisions

- Documentation changes are limited to `GLOSSARY.md`, `docs/reference/backend.md`, `docs/reference/frontend.md` (index/map updates as needed), `docs/reference/frontend/flows.md`, `stores.md`, `types.md`, `ui-shell.md`, `docs/adr/` entries, and the refactor of the three test-only exports in `frontend/src/stores/content.ts` plus tests. No backend/API/code renames.
- Coordinate with the security workstream (`proofread-projection`, `lint-scope`, `permission-ui-gates`) and content-mutation-architecture work (`write-seam`, `content-kind-seam`, `content-kind-descriptor`) so tickets here only reconcile docs and the small dead-export cleanup, not duplicate their implementation tickets.
- The spec is final reconciliation after those feature specs land; tickets with external dependencies state them in `Blocked by` and should be applied in the same commit/PR window as their dependency outcome rather than guessing future behavior.

## Testing Decisions

- Documentation-only tickets verify claims against the cited source files and grep for stale wording; no backend tests are required unless PHP changes (none expected).
- The dead-export cleanup touches frontend code and must run `bun run test:unit -- --run`, `bun run type-check`, and `bun run lint`; update affected specs (`content.spec.ts`, `bookmarks.spec.ts`, and any grep hits) and keep existing behavior covered.
- No backend PHP changes are required for this spec; run `docker exec olgur-workspace-1 composer test` only if a ticket unexpectedly changes backend files.

## Out of Scope

- Renaming API routes, cache keys, model/table names, or content-kind strings (only document mappings and name new code by glossary terms).
- Changing authorization, proofreading, subscription, or permission semantics (owned by the security workstream).
- Restricting or proxying external Markdown images/links (closed decision: no action).
- Refactoring content mutation seams or tool projections (owned by content-mutation-architecture/speculative follow-ups; this spec only records the re-evaluation).
- Changing `.scratch/next-features.md` (preserved; existing notes remain).

## Further Notes

- `docs/reference/frontend/stores.md` already describes `canSwitchView` with cached Draft correctly; `flows.md` is the stale map to fix.
- Keep cross-links to ADR-0001 and the new ownership map valid after any ADR addition.
