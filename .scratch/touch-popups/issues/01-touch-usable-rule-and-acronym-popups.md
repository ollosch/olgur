# 01: Touch-usable Rule and acronym popups

**What to build:** Pointer-aware popup interaction makes the existing Rule, range, and acronym popups work on touch and pen input while preserving desktop mouse hover/click behavior. Touching a Rule or range link opens the popup without navigating; touch on an acronym opens its Index entries; explicit popup actions navigate; outside tap and Escape dismiss.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Desktop mouse hover opens popups with existing timing and content; desktop click on a Rule/range link continues to navigate directly.
- [ ] Touch/pen tap on a Rule or range link suppresses direct navigation and opens the corresponding popup; the popup's explicit Open/Open range action performs navigation.
- [ ] Touch/pen tap on an acronym opens its matching Index entries; disabling acronym popups in settings leaves acronym taps inert while Rule popups still work.
- [ ] Pointer input is handled by type/capability so hybrid touchscreen devices use touch behavior without disabling it behind a hover-only check.
- [ ] One document-level delegation seam handles all pointer input; no per-link handlers are added.
- [ ] Outside tap/pointerdown and Escape dismiss the popup; existing viewport positioning and above/below clamping are preserved.
- [ ] Mobile synthesized events do not produce duplicate popup opens or navigation.
- [ ] Tests cover hover/click parity, touch/pen Rule/range/acronym opening, popup navigation actions, dismissal, hybrid pointer behavior, and the acronym setting.
- [ ] Frontend tests, type-check, and lint pass.
