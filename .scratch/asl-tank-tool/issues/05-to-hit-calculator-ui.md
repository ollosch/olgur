# 05: Tank Tool To Hit tab — button-driven Final TH# calculator and breakdown

**What to build:** The To Hit tab UI that turns attack selections into buttons/chips/steppers and shows the Final TH result plus an on-demand applied-cases breakdown.

**Blocked by:** 01, 02, 03

**Status:** ready-for-agent

- [ ] Build the To Hit tab with an attacker picker that supports selecting a vehicle/ordnance (auto-filling the weapon profile) or a Manual profile section exposing barrel size (caliber mm), barrel type (`none`/`*/L/LL`), gun/turret type (`T`/`ST`/`NT` only), stabilized, weapon kind (`Gun`/`MG`/`LATW`), and ammo. Overrides after selecting a unit are clear and non-destructive.
- [ ] Add target selection: vehicle picker (auto target size, flag nonstandard size), or manual Target type (`Vehicle`, `Infantry (Other)`, `Area`) with target size control; exact range stepper/number input; black/red TH colour toggle. Selecting a vehicle/ordnance pre-fills TH colour from the unit-derived colour helper; a manual profile starts with no colour selected and must require an explicit Black/Red choice before showing a complete result; always allow override. Ammo options disabled/marked when the selected profile does not carry them (simple availability parse only) with manual override allowed.
- [ ] Build plain-language attack state controls grouped so mutually exclusive states cannot co-select: firing status (normal / stationary AFPh / Bounding Fire with continuous-LOS MP / Motion Fire + stabilized), firer toggles (pinned, buttoned up, intensive fire, in woods/building/rubble, CA hexspines changed, captured, non-qualified, same hex, Deliberate Immobilization), target toggles (moving vehicles with DFF continuous-LOS MP options J1/J2; moving Infantry with FFNAM/FFMO toggles J3/J4; concealed, hazardous movement, HD, acquired level, bore-sighted, TEM, hindrance; only cases implemented by the engine). No "Case X" or rule prose in primary labels; disabled controls give a short reason (including Deliberate Immobilization legality).
- [ ] Show the result area: Basic TH# and colour, gun/ammo adjustment (C4 total), Modified TH#, total DRM, Final TH# roll threshold, and hit probability. Make the outcome readable at a glance; warnings appear in place without clearing inputs.
- [ ] Add a closed-by-default Breakdown disclosure/modal/tab listing every applied C4/C5/C6 item with plain label, signed adjustment, case identifier where helpful, rule link, and auto/manual origin; include a short assumptions/unmodeled note.
- [ ] Responsive layout via component container queries: controls stack vertically in the narrow docked panel; use horizontal grouping/columns in the wide modal; keep header/tabs fixed and body scrollable; touch targets ≥28 px.
- [ ] Add component tests for manual profile fields, unit auto-fill, TH-colour prefill vs manual-required vs override, range/colour/ammo behaviour, mutually exclusive controls, Case G disabled/validation reasons, J3/J4 controls, disabled reasons, result metrics/probability, breakdown contents, warnings, missing `to-hit` table state, responsive container-query hooks, and state via `tankTool` store.

## Testing

- Component tests for all controls, outputs, breakdown, warnings, disabled/exclusion states, and responsive hooks.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- Kill Matrix tab.
- Rule prose or full rule text in the primary UI.
- Changing engine rules (ticket 03); UI must consume the pure engine result.
