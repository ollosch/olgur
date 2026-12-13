# 07: Rule-link delegation seam

**What to build:** A clicked or hovered Rule link resolves through one path for the reader, the popup, and search. A missing registration can no longer silently drop navigation, and ranges resolve from the same source of truth.

**Why:** Search reimplements click delegation, four call sites read the Module context by hand, and one registration is optional, so popup clicks can no-op without an error.

**Blocked by:** 06: Rule-link render seam.

**Status:** resolved

## Approach

One interface, `frontend/src/composables/useRuleLinkTargets.ts`:

- `readTarget(node)` maps the nearest rendered link to `{ element, kind, reference, context, disabled }`. It is the only production code that reads `data-rule-number`, `data-rule-range`, `data-rule-module`, the enclosing `data-rule-context`, and `data-rule-disabled`.
- `resolveTarget(target)` resolves a single reference through `contentStore.resolveRuleReference`, or a range through one `contentStore.resolveRuleRange` call. It returns `{ kind: 'rule', rule }` or `{ kind: 'range', from, to }`, and null when the reference does not resolve. Range endpoints therefore go through the existing Rule-reference policy once; no caller parses a range or resolves endpoints individually.

The three consumers:

- **Reader** — `useRuleDelegation(options)` uses `readTarget`/`resolveTarget` for hover popups and click navigation. It is also the one navigation registration: it registers `RuleLinkNavigation` (`navigateRule`, `navigateRange`) with the interaction store, and disposes that registration on unmount.
- **Popup** — `RulePopupOverlay` resolves clicked links with the shared interface and calls `interaction.navigateRule`/`navigateRange`. The "Open" and "Open range" buttons navigate the already-resolved Rule/rules instead of rebuilding a reference.
- **Search** — `GlobalSearchOverlay` keeps its own selection outcome (route push plus overlay close) but `handleRuleLink` reads and resolves through the shared interface. Only rendered anchors are links; a result row's Rule-number span still selects the row.

`SystemView` makes one `useRuleDelegation({ navigateRule, navigateRange, getIndexEntriesMap })` call. Deleted: the second `registerNavigate(...)` registration, `registerNavigate`, `navigateToNumber`, `navigateToRange`, the registered-but-unused `getIndexEntriesMap`/`indexEntriesMapRef`, and the duplicate range fallback that resolved both endpoints one by one after parsing the range string.

## Result

- [x] One interface maps an element to a resolved Rule target or range.
- [x] Range endpoints resolve through the existing Rule-reference policy once.
- [x] Search delegates clicks instead of re-deriving rule and range selection.
- [x] There is one navigation registration path; the duplicate is removed.
- [x] The registered-but-unused interaction member is removed.
- [x] Reader, popup, and search agree on link states and range handling.
- [x] Delegation and search tests pass through the shared interface.

## Comments

- Deletion test: deleting `useRuleLinkTargets` forces the reader, the popup, and search to re-read the link attributes, choose the Module context, parse ranges, and call the resolver projections themselves — the three copies this ticket removes.
- Tests: `useRuleLinkTargets.spec.ts` owns target reading (container context, explicit qualifier, range, disabled, unresolved). `useRuleDelegation.spec.ts` pins hover/click, the popup-hover keep-open guard, disabled suppression, range navigation, and the registration lifecycle. `ruleLinkStates.spec.ts` pins popup link and range navigation through the registered outcome. `globalSearchOverlay.spec.ts` pins inactive, broken, unavailable-range, and successful range selection.
- Registration lifecycle: `registerNavigation` returns a disposer that only clears its own registration, so a later reader can never be unregistered by an earlier one.
- ADR-0001 is unchanged: the resolver policy stays in `lib/ruleReferences.ts`; this seam is above the content store and does not change the extract-a-content-store-seam order.
- Docs updated: `docs/reference/frontend/ui-shell.md`, `docs/reference/frontend/stores.md`.
- Checks: `bunx vitest --run` (877 passed), `bun run type-check`, `bun run lint`.
