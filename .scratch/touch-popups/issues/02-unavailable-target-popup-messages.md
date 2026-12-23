# 02: Unavailable-target popup messages

**What to build:** The popup overlay can render a typed unavailable-target message. Acronyms with no matching Index entry say so, and disabled or unresolved Rule/range links (including links inside Index entries) explain why the target is unavailable instead of staying silent, without navigating.

**Blocked by:** 01 — Touch-usable Rule and acronym popups

**Status:** ready-for-agent

- [ ] Popup content has an explicit typed unavailable/message state rendered by the existing popup overlay in the same positioned surface.
- [ ] Tapping or hovering an acronym token with no matching Index entry opens the popup with a message such as “No Index entry found for `<term>`”.
- [ ] Disabled or unresolvable Rule and range links, including Rule links inside Index entries, open the popup with an unavailable-target message on mouse hover and touch.
- [ ] Disabled/broken targets never navigate, and existing Rule/range/acronym popup content remains unchanged.
- [ ] The unavailable message respects the acronym-popups setting for acronym tokens.
- [ ] Tests cover missing Index entries, broken Rule and Index-entry links, hover and touch delivery, no-navigation behavior, and popup overlay rendering of the message state.
- [ ] Frontend tests, type-check, and lint pass.
