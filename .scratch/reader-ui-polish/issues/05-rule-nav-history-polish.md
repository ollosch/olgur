# 05: Polish rule history navigation: icons, muted forward, larger breadcrumbs

**What to build:** Keep Back/Forward as browser history, use icon-only buttons, disable Forward when no forward page exists, and enlarge center breadcrumbs/hit targets.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] In `RuleDetailView.vue` (single-rule and range bars), replace text Back/Forward with `ArrowLeft`/`ArrowRight` icon buttons carrying accessible `aria-label`/title tooltips.
- [ ] Derive reactive forward-history availability (for example from Vue Router `history.state.forward` or a small history tracker) and disable/mute the Forward button when there is no next history entry; keep `router.back()`/`router.forward()` behavior.
- [ ] Enlarge the center breadcrumb navigation (slightly larger text and click padding/hover target for clickable segments; keep current segment non-clickable); adjust range center label similarly if useful.
- [ ] Add/adjust RuleDetailView tests for icon accessible labels, disabled Forward state at history end/enabled with forward entry, and breadcrumb click navigation/classes.
- [ ] Update docs if they describe rule nav buttons; run `bun run type-check`, `bun run lint`, and Vitest unit suite.
