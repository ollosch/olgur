# Single Authorization Checks In Form Requests

Status: ready-for-agent
Type: spec
Date: 2026-12-30
Source: Owner grilling session on 2026-12-30 (question Q1).

## Problem Statement

Every write endpoint authorizes twice: the FormRequest's `authorize()` calls the policy, and the controller repeats the same `Gate::authorize()` call. The same applies on the flip side to a duplicate policy evaluation: the policy's membership/subscription/version queries run once for the FormRequest and again for the controller because nothing memoizes `PermissionInputs` on this path.

There is also a live mismatch: the proofread FormRequests authorize `viewAny`, while the controllers authorize `create` / `delete`. When the duplicate controller check is removed, the FormRequest ability must be the right one.

## Solution

Make the FormRequest the single authorization point for every endpoint that has a FormRequest, keeping the policy as the sole home of authorization business logic. Remove the redundant controller `Gate::authorize()` calls for those endpoints. Keep controller-level authorization only for endpoints that have no FormRequest. Fix the proofread request mismatch so the remaining FormRequest checks use the intended abilities.

## Implementation Decisions

- Authorization order is intentional: FormRequest `authorize()` runs before validation, so unauthorized requests receive 403 rather than 422 validation errors.
- FormRequest `authorize()` remains the only check for endpoints with FormRequests; controllers do not call `Gate::authorize()` again for the same ability.
- Endpoints without a FormRequest keep controller authorization unchanged.
- `super_admin` bypass stays in the global `Gate::before()` hook; no policy checks `$user->super_admin`.
- Proofread create/delete FormRequests authorize the same abilities the controllers used (`create` / `delete`), preserving behavior.
- No policy business logic moves into controllers.

## Testing Decisions

- Feature tests prove unauthorized requests with invalid payloads return 403 (not 422) through the FormRequest path.
- Feature tests cover proofread create/delete authorization after the ability fix.
- Existing authorization policy/feature tests stay green; where practical assert the policy/ability is evaluated once per request.
- Run `docker exec olgur-workspace-1 composer lint` and `docker exec olgur-workspace-1 composer test`.

## Out of Scope

- Permission model redesign, permission caching middleware, or changing policy logic.
- Endpoint/route redesign.

## Further Notes

- Duplicated call sites found during review: Store/Update Rule, DeleteContentRequest (Rule and Index entry delete), Classify/ReclassifyDraftChange, Store/Update IndexEntry, Store/Update GameDatum, Store/Update Module, Store/Update System, Store/Update Subscription, Store/Update Membership, StoreModuleVersion, AmendModuleVersion, UpdateFormationManagerState, plus the proofread requests (mismatched ability).
