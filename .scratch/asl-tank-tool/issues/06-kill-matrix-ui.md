# 06: Tank Tool Kill Matrix tab — graphical facing/aspect probabilities

**What to build:** The Kill Matrix tab UI with attacker/target/range/ammo/conditions selection, a graphical facing × aspect probability matrix, and cell-level explanation.

**Blocked by:** 01, 02, 03, 04

**Status:** ready-for-agent

- [ ] Build attacker and target unit pickers (attacker: vehicles and direct-fire ordnance with usable gun; target: vehicle records only), exact range, ammo selector (AP default; APCR/APDS/HEAT when available), and an optional collapsible Attack conditions section reusing the shared To Hit condition controls with defaults CE/stationary/no modifiers.
- [ ] Render the primary **tank diagram** view: a vector tank silhouette centred, with Front/Side/Rear zones around it. Each zone shows coloured threshold/probability tiles for Hull and Turret aspect: per-shot kill % prominently, conditional-on-hit % secondary, Final TK# threshold, and colour encoding both probability and Eliminated/Burning/Immobilize/Shock threshold bands; each facing also shows the Any-aspect weighted result. Include accessible legends/labels so color is never the only encoding.
- [ ] Keep a compact accessible 3 × 2 Front/Side/Rear × Hull/Turret table (or equivalent) alongside/below the diagram showing the same numbers for exact reading and keyboard navigation. Add a compact legend explaining per-shot vs given-hit, threshold colours, assumptions (Eliminated headline, no CH, direct fire, no special notes, TH conditions), and HD handling.
- [ ] Make diagram zones and table cells selectable (keyboard and pointer) and show a details panel with Basic/Modified/Final TH#, hit%, Basic/Modified/Final TK#, Case A/D values, AF used, all result thresholds (Dud 12, Eliminated, Burning Wreck, Immobilize/Shock), conditional/per-shot probabilities, and any warnings.
- [ ] Handle unsupported states gracefully: no usable gun/ammo, missing `to-hit` table, target armor unavailable/ambiguous, non-vehicle target, unsupported ammo/weapon; show a clear reason rather than a matrix with fake numbers.
- [ ] Responsive layout via component container queries: narrow docked/phone layout stacks the tank diagram and per-facing threshold cards vertically; wide modal layout centres the tank diagram with front/rear/side threshold graphics around it and details beside/below. Keep fixed selectors and scrollable body; controls ≥28 px touch targets; accessible labels for diagram zones/cells and colour is never the only encoding.
- [ ] Reflect attacker/target/range/ammo/conditions in the `tankTool` session store; keep state across tool close/reopen and reset on System change.
- [ ] Add component tests for pickers, defaults, tank diagram zones/threshold colors/labels, accessible table values, per-shot/conditional/any-aspect results, selection details, HD behaviour, unsupported states, assumptions/legend, and responsive container-query hooks; use mock records/fixtures including the worked Pz IVH vs T-34 M43 case.

## Testing

- Component tests for selectors, matrix rendering/values, cell details, unsupported/warning states, HD, responsive hooks, and session state.
- Full frontend checks pass; report behavior and concerns.

## Out of scope

- New probability math (ticket 04) or changing TK data.
- Target ordnance/counter units and special note/dagger exceptions.
- Saved scenarios/bookmarks/persistence.
