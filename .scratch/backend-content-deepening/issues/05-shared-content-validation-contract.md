# 05: Shared content validation contract

**What to build:** Store and Update requests for each content kind share one validation definition, the one-Sequence-of-Play-per-Module invariant has one owner, and controllers persist only validated payloads.

**Blocked by:** 04 — Align Index-entry tree contract

**Status:** resolved

- [x] Each content kind (Rule, Index entry, Game data) has one shared validation definition used by both Store and Update requests; only update-specific optionality and the ignored entity differ.
- [x] The one-SOP-per-Module rule is defined once and used by both Game-data create and update validation.
- [x] Controllers use the validated request payload for persistence and do not re-read raw input or hand-merge classification fields.
- [x] Invalid create and update payloads are rejected consistently, including the tree parent and uniqueness rules from the previous ticket.
- [x] Existing valid create/update behavior and response shapes are preserved.
- [x] Tests cover Store/Update parity, SOP uniqueness, and controller delegation for all three content kinds.
- [x] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.

## Comments

- Resolved. Added shared per-kind validation definitions in `App\Http\Requests\Concerns\ValidatesRule`, `ValidatesIndexEntry`, and `ValidatesGameDatum`, each used by Store and Update requests with only update-only optionality and ignored-entity differences. Extracted the single-SOP invariant into `App\Rules\UniqueModuleSop` shared by create and update validation; update still allows keeping the existing SOP record. Added `ClassifiesDraftChange::draftPayload()` (excludes `classification`) and updated all three content controllers to persist only the validated payload and pass the validated classification separately. Added Store/Update parity, SOP uniqueness, and validated-payload persistence tests for Rules, Index entries, and Game data; update Game data slug uniqueness now also falls back to the existing record's type when `type` is omitted. Updated `docs/reference/backend.md`.
