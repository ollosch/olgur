# Touch-usable popups — spec

Status: ready-for-agent
Type: spec
Date: 2026-12-23
Source: architecture review 2026-12-21, candidate #16 (tablet interaction and missing-target message)

## Problem Statement

Rule, range, and acronym popups are driven by a document-level mouseover listener that returns immediately on non-hover devices. On a tablet at the game table, tapping a Rule link navigates away instead of showing the popup, tapping an acronym does nothing, and tapping a broken target is silent. When an acronym has no matching Index entry or a Rule/Index-entry link has no resolvable target, the player sees no indication of why nothing happened. The same content therefore provides helpful previews on a desktop mouse but not on the touch device most players bring to the table.

## Solution

Make the existing popup seam pointer-aware: mouse hover and desktop click behavior stay as they are, while touch input opens the same popup on first tap, with the popup's existing explicit Open/Open range actions performing navigation. Acronym taps open matching Index entries; missing Index targets and unresolved Rule targets open the popup with a clear unavailable message instead of doing nothing. Dismissal works from outside taps and Escape, and positioning reuses the existing viewport clamping. Acronym content corrections remain out of scope until the user reviews the generated gap list.

## User Stories

1. As a tablet player, I want tapping a Rule link to open the Rule popup with its title, content preview, and explicit Open action, so I can preview before navigating.
2. As a tablet player, I want tapping a Rule range link to open the range popup with its Open range action, so I can preview the range before opening it.
3. As a tablet player, I want tapping an acronym token to open its matching Index entry or entries, so I can read the definition without leaving the rule.
4. As a tablet player, I want tapping an acronym with no matching Index entry to open a popup that says no Index entry exists for that term, so the gap is explicit rather than silent.
5. As a player, I want a Rule link or Index-entry link whose target cannot be resolved (including a broken link in an Index entry) to show a popup message stating that the target is unavailable, so I understand why navigation is disabled.
6. As a tablet player, I want tapping outside the popup or pressing Escape to dismiss it, so popups never obstruct reading.
7. As a tablet player, I want popups clamped within the viewport above or below the trigger as today, so long rule previews stay readable.
8. As a tablet player using a hybrid touchscreen device, I want touch/pen input to open popups even if the device also reports hover capability, so touch behavior is not disabled by the device class.
9. As a desktop mouse user, I want hover timing, click-to-navigate, popup links, and popup content to remain unchanged, so existing behavior does not regress.
10. As a desktop user, I want a broken target to explain unavailable state on hover too, so broken links are not silent on any device.
11. As a player with the acronym-popups setting disabled, I want acronym taps to remain inert while Rule-link popups still work, respecting my setting.
12. As a player, I want tapping a disabled Rule link not to navigate but still to explain why the target is unavailable.
13. As a player, I want tapping one trigger while another popup is open to replace the popup with the new target, not leave stale content.
14. As a maintainer, I want one document-level popup delegation seam that handles mouse, touch, and pointer input, with no per-link listeners.
15. As a maintainer, I want unavailable popup messages rendered by the existing popup overlay as a typed popup content state, not as ad-hoc toasts or duplicate overlays.
16. As a maintainer, I want existing popup navigation and rendering outcomes to stay centralized in the interaction module and popup overlay.

## Implementation Decisions

### Pointer and touch behavior

- Replace the early hover-capability bail-out with pointer-aware handling. Mouse hover continues to open popups after the existing delay; touch/pen tap opens the same popup immediately on first tap.
- On a touch/pen tap of a Rule link or range link, suppress navigation and open the popup; navigation happens only from the popup's existing explicit Open/Open range actions. On a mouse click, preserve direct navigation as today.
- On a touch/pen tap of an acronym token, open the matching Index entries popup. The document-level delegation seam remains the only listener owner; callers and rendered links do not add per-link Vue handlers.
- Prevent synthesized mouse/click events after touch from opening or navigating a second time. Hybrid devices use pointer type/event type, not only a hover media query.
- Outside tap/pointerdown and Escape dismiss the popup. Existing hide timing and "keep open while hovering/interacting inside the popup" behavior remain.
- Positioning, above/below clamping, and popup sizing reuse the existing popup overlay calculations.

### Missing targets and unavailable messages

- Extend the popup content union with an explicit unavailable/message state (typed, not an error toast). The existing popup overlay renders it in the same positioned surface as rule and acronym popups.
- An acronym token with no matching Index entry opens the popup with a message such as “No Index entry found for `<term>`”. This respects the acronym-popups setting: when disabled, acronym tokens remain inert.
- A Rule or range link that is classified as disabled or cannot be resolved opens the popup with an unavailable-target message (for example “Rule unavailable” or “Target unavailable”) instead of being silent. This includes Rule links rendered inside Index entries.
- Disabled/broken targets must still not navigate; the message explains the disabled state. The popup's existing rule/range/acronym content stays unchanged.
- Existing interaction store registration remains the one navigation outcome; the new unavailable state is additive and does not create another navigation path.

### Content scope

- Acronym data corrections and Index-entry additions are not part of this spec; they await the user's review of the generated acronym gap list.
- The popup seam is shared by reader content, Index-entry results, search results, and popup content; no new popup implementation is introduced for any surface.

## Testing Decisions

- Good tests simulate external interaction through the existing rule-delegation seam and popup overlay, not private timer or DOM-handler internals. Prior art is the existing rule-delegation, rule-link state, and content rendering tests.
- Cover mouse hover/click behavior, touch/pen tap on Rule and range links opening popups without navigating, popup Open/Open range actions navigating, acronym tap with entries, acronym tap with no Index entry showing the unavailable message, disabled/broken Rule and Index-entry links showing unavailable messages without navigating, outside/Escape dismissal, hybrid pointer behavior, and acronym-popups setting off.
- Component tests verify the popup overlay renders the unavailable state and that popup links continue to navigate through the shared interaction outcome.
- Tests should explicitly pin that desktop click-to-navigate remains unchanged and that touch does not produce duplicate open/navigate events.
- Required checks: frontend unit/component tests, type-check, and lint remain green.

## Out of Scope

- Adding or correcting acronym Index entries, definitions, or malformed `{{A:…}}` tokens in ASL content.
- Long-press gestures, hover previews on non-hover devices, or a redesign of popup visuals.
- Changing popup content layout beyond the additive unavailable message.
- Search, unified ranking, panel behavior, or proofreading.
- Offline image availability or rule content completeness.

## Further Notes

- Domain vocabulary follows `GLOSSARY.md`: Rule, Rule link, Index entry, Active Module, Module.
- Architectural vocabulary follows the codebase-design skill: module, interface, implementation, depth, seam, adapter, leverage, locality.
- The user will review the acronym gap list later; most entries look like content typos, with some genuinely missing from the Index. The missing-target message requirement covers both acronym tokens with no Index entry and Rule/Index-entry links with no resolvable target.
