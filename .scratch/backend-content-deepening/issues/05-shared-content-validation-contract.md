# 05: Shared content validation contract

**What to build:** Store and Update requests for each content kind share one validation definition, the one-Sequence-of-Play-per-Module invariant has one owner, and controllers persist only validated payloads.

**Blocked by:** 04 — Align Index-entry tree contract

**Status:** ready-for-agent

- [ ] Each content kind (Rule, Index entry, Game data) has one shared validation definition used by both Store and Update requests; only update-specific optionality and the ignored entity differ.
- [ ] The one-SOP-per-Module rule is defined once and used by both Game-data create and update validation.
- [ ] Controllers use the validated request payload for persistence and do not re-read raw input or hand-merge classification fields.
- [ ] Invalid create and update payloads are rejected consistently, including the tree parent and uniqueness rules from the previous ticket.
- [ ] Existing valid create/update behavior and response shapes are preserved.
- [ ] Tests cover Store/Update parity, SOP uniqueness, and controller delegation for all three content kinds.
- [ ] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.
