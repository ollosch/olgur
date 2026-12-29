# 04: Single navigation path for Super Search link clicks

**What to build:** Ensure clicking a rendered Rule link in Super Search navigates exactly once (through the shared navigation outcome), prevents the document-level delegation from handling the same click again, and closes the overlay; add an integration test with delegation mounted.

**Blocked by:** 03 (Super Search group order)

**Status:** ready-for-agent

- [ ] Refactor `frontend/src/components/GlobalSearchOverlay.vue` link handling so Rule/range anchor clicks use the shared navigation outcome/seam (`interactionStore.navigateRule`/`navigateRange`/registered `useRuleDelegation` outcome) instead of an overlay-only route push that competes with document delegation; close the overlay on successful navigation and preserve disabled-link behavior (no navigation, unavailable message), range deep-link (`system-rule` + `?to=`), and row/span selection behavior (clicking a result row's Rule-number span selects the row; only anchors are links).
- [ ] Guarantee a single handler per click: stop propagation and/or guard `useRuleDelegation.onDocClick` on already-handled/default-prevented events so active link clicks handled by search are not navigated again by document delegation. Disabled links remain non-navigable and blocked from activating containing rows/controls.
- [ ] Add an integration test mounting `GlobalSearchOverlay` with `useRuleDelegation`/navigation registration attached to the document and dispatching real click events on an active Rule link inside results: assert exactly one navigation/router push, overlay closes, no duplicate navigation, and disabled links do not navigate. Keep detached overlay tests passing under the new path.
- [ ] Update `frontend/src/__tests__/globalSearchOverlay.spec.ts` and `composables/__tests__/useRuleDelegation.spec.ts`/relevant link tests; confirm existing inactive/unavailable/range link behavior remains covered.
- [ ] Update `docs/reference/frontend/ui-shell.md` Rule Popup and Global Search navigation notes (search uses the shared navigation seam; one navigation per click).
- [ ] Verify frontend `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`.
