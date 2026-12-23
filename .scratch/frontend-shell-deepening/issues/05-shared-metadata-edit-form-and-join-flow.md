# 05: Shared metadata edit form and join flow

**What to build:** System and Module metadata edit screens use one shared form contract for validation, errors, image preview, and back navigation, and the simulated-join flow is shared between System presentation and Module detail.

**Blocked by:** 04 — Non-reader System entry module

**Status:** ready-for-agent

- [ ] One shared System/Module metadata edit form module owns form state, validation, error mapping, image preview, and back navigation.
- [ ] System edit and Module edit screens differ only by their fields and save operation; duplicated form markup and logic are removed.
- [ ] The simulated-join flow has one shared implementation used by System presentation and Module detail.
- [ ] Existing edit, validation, image-preview, back-navigation, and join behavior is preserved.
- [ ] View tests cover the shared form contract, validation/error behavior, and join flow across both entry points.
- [ ] Frontend tests, type-check, and lint pass.
