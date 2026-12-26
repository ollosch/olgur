# 08: Display visibility preferences

**What to build:** Add a device-local Formation Manager settings popover to show/hide Fatigue, Artillery, MSR, Prepared Defense, and Done so players tracking those markers with physical counters do not see stale app states.

**Blocked by:** 06 — Formation card and detail layout refinements

**Status:** ready-for-agent

- [ ] Add a tool-local settings popover in the Formation Manager surface header with toggles for Fatigue, Artillery, MSR, Prepared Defense, and Done; default all visible.
- [ ] Persist preferences device-locally through existing localStorage helpers (Olgur preferences), device-wide for the tool, excluded from Formation state and saved state documents.
- [ ] Hiding a category hides its detail controls, formation-card badges, and related UI: side artillery pool when Artillery hidden; Clear Done action and Done dimming when Done hidden. Stored state values remain untouched and reappear when re-enabled.
- [ ] Add store/surface tests for local persistence, hiding/showing controls and badges, preserved state values, and hidden pool/Clear Done/dimming; full frontend checks pass.
