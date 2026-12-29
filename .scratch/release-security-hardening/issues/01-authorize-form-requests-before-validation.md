# 01: Authorize FormRequests before validation and DB reads

**What to build:** Move policy authorization into each resource FormRequest's `authorize()` so unauthorized callers get 403 before validation or database-touching checks, while keeping controller `Gate::authorize()` calls as defense-in-depth.

**Blocked by:** None

**Status:** resolved

- [x] Update every FormRequest that currently returns `true` in `authorize()` so it evaluates the matching policy via `$this->user()->can(...)`/`Gate::allows(...)` using route models/users: `StoreRuleRequest`, `UpdateRuleRequest`, `DeleteRuleRequest`, `StoreIndexEntryRequest`, `UpdateIndexEntryRequest`, `DeleteIndexEntryRequest`, `StoreGameDatumRequest`, `UpdateGameDatumRequest`, `ClassifyDraftChangeRequest`, `StoreSystemRequest`, `UpdateSystemRequest`, `StoreModuleRequest`, `UpdateModuleRequest`, `StoreMembershipRequest`, `UpdateMembershipRequest`, `StoreSubscriptionRequest`, `UpdateSubscriptionRequest`, `StoreModuleVersionRequest`, `AmendModuleVersionRequest`, `ReclassifyModuleDraftChangeRequest`, `StoreProofreadRequest`, `DeleteProofreadRequest`, `UpdateFormationManagerStateRequest` (plus auth/self requests: `LoginRequest`, `PasswordResetLinkRequest`, `NewPasswordRequest`, `RegistrationRequest`, `UpdateProfileRequest`, `UpdateMembershipConfigRequest` check an authenticated/guest rule as appropriate without running resource validation queries).
- [x] Ensure `StoreMembershipRequest` authorizes admin create or stubbed self-join using the authenticated user id/input comparison before `'user_id' => exists:users,id` runs; do not resolve/query the target user for authorization. `StoreSubscriptionRequest` similarly authorizes system admin or stubbed self-subscribe before `exists:users,id`. `StoreProofreadRequest`/`DeleteProofreadRequest` deny callers not eligible to proofread in the system before resolving entity ids/DB validation; controller `create`/`delete` still checks the per-Module policy.
- [x] Keep all existing controller `Gate::authorize(...)` lines in place after validation/at the action boundary as defense-in-depth (including `MembershipController`, `SubscriptionController`, `ProofreadController`, `RuleController`, `IndexEntryController`, `GameDatumController`, `ModuleController`, `SystemController`, `ModuleVersionController`, `ModuleDraftChangeController`, `FormationManagerStateController`).
- [x] Ensure FormRequest `authorize()` uses route model bindings where available (`$this->route('system')`, `$this->route('module')`, etc.) and never runs validation/`after()` hooks first; keep self-owned profile/membership-config requests available to the authenticated owner only.
- [x] Add/adjust feature tests asserting unauthorized requests with malformed/unique-violating/unknown-parent/unknown-user payloads return 403 (not 422) for representative resources (Store/Update Rule, IndexEntry, GameDatum, System, Module, Membership, Subscription, ModuleVersion, Amend, Proofread, draft-change reclassify/delete, ToolState); add at least one DB query/`DB::listen` assertion that an unauthorized write triggers no validation query against the target table.
- [x] Run `docker exec olgur-workspace-1 composer lint` and `docker exec olgur-workspace-1 composer test`.

## Comments

Implemented and verified: FormRequest authorize() now enforces policies before validation/DB probes; controller Gate::authorize() retained as defense-in-depth. Full `composer test` green.
