# 08: Tank Tool documentation, next-features correction, and final verification

**What to build:** Update repo reference docs and next-features for the Tank Tool, document ignored/deferred rules, and run the full verification pass.

**Blocked by:** 01, 02, 03, 04, 05, 06, 07

**Status:** ready-for-agent

- [ ] Add/update focused frontend reference documentation: extend `docs/reference/frontend.md`, `docs/reference/frontend/ui-shell.md`, `stores.md`, and `types.md` with the Tank Tool surface, toolbar/Super Search entry, projections, session store, and pure engine modules; add a focused `docs/reference/frontend/asl-tank-tool.md` (or equivalent) covering tabs, inputs, supported cases/exclusions (including G and J3/J4), TH colour rules, data lookup, Kill Matrix tank diagram/threshold colors, layouts, and unsupported states.
- [ ] Include an explicit **Ignored / Deferred Rules** section in the Tank Tool reference doc listing everything knowingly not implemented (copy/expand the spec's list: Critical/Improbable/Multiple Hits, hit location, special notes/daggers, LATW/Bypass/Aerial/Ocean/wading, Spotted Fire/Leadership/overstack/encircled/CX/Stun, non-stabilized motion special dice, HE/Flame/DC/MOL/mortar TK, Critical Hit Case C, full destruction tables, ammo/RoF, bookmarks/saved state, etc.) so future work can pick it up without rediscovery.
- [ ] Verify `.scratch/next-features.md` stays consistent with the implemented Tank Tool/TEC notes (the ASL bullets were corrected during spec review) and update if implementation details differ.
- [ ] Review old `to-hit` helper/picker references in docs/tests and confirm retirement from ticket 07 is complete.
- [ ] Run full frontend checks (`bun run test:unit` / type-check / lint / build per `frontend/package.json`), fix regressions, and confirm no backend changes were required. Add a short manual verification checklist result (PC docked panel and mobile/half-screen modal layouts; Reference, Kill Matrix tank diagram, To Hit calculator, breakdown; retired table helper).
- [ ] Report delivered behavior, checks, commit, and remaining concerns.

## Testing

- Full frontend unit suite, type-check, lint, and build pass.
- Backend suite only if any backend file changed; this PoC should not require backend changes.
- Manual sanity check of the documented workflows through the running app if available.

## Out of scope

- Implementing ignored/deferred rules, bookmarks, saved state, or deleting reference tables.
- Unrelated docs or future Tool/table registry architecture.
