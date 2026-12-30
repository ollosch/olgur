# 01: Make FormRequests the single authorization check

**What to build:** Remove redundant controller `Gate::authorize()` calls for endpoints that already authorize in a FormRequest, and fix the proofread FormRequest ability mismatch.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] For every controller action whose route resolves a FormRequest that authorizes the same ability (Store/Update Rule, DeleteContentRequest used by RuleController and IndexEntryController, Classify/ReclassifyDraftChange, Store/Update IndexEntry, Store/Update GameDatum, Store/Update Module, Store/Update System, Store/Update Subscription, Store/Update Membership, StoreModuleVersion, AmendModuleVersion, UpdateFormationManagerState), delete the redundant `Gate::authorize()` call from the controller.
- [ ] Keep controller `Gate::authorize()` calls for actions without a FormRequest; do not weaken any route that depended on the controller check.
- [ ] Fix `StoreProofreadRequest` / `DeleteProofreadRequest` to authorize `create` / `delete` (matching what the controllers authorized) and remove the matching controller `Gate::authorize()` calls.
- [ ] Add/adjust feature tests: unauthorized request with invalid payload returns 403 before validation; proofread create/delete authorization behavior is unchanged for allowed and forbidden users; add a policy/Gate spy assertion where practical proving one authorization evaluation per request.
- [ ] Update `docs/reference/backend.md` if it describes duplicate request/controller authorization behavior.
- [ ] Run `docker exec olgur-workspace-1 composer lint` and `docker exec olgur-workspace-1 composer test`.
