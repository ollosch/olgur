# ASL Tank Tool — PoC

Status: complete
Type: spec
Date: 2026-12-27
Source: ASL Tank Tool PoC discussion, review of `backend/data/asl/asl_vehicles.json`, `asl_ordnance.json`, `asl_rules.json` (C.3–C.7), `HTML/TH.html`, `HTML/TK.html`, the existing `to-hit` table / `toHitHelper.ts`, and the retired Unit Browser / To Kill helpers in git history (`048e5f6^`)

## Problem Statement

An ASL player at the table needs one keyboard-free place to look up vehicle and ordnance data, estimate how a shot from one tank/ordnance against another is likely to resolve, and work out the Final To Hit number for an attack without reading or remembering the To Hit table's case text.

The PoC covers three flows in one ASL System Tool:

1. Select a vehicle or ordnance and see its data.
2. Select an attacker and target vehicle and see kill probabilities by Target Facing and hit aspect.
3. Pick a weapon profile (or a vehicle/ordnance) plus the attack situation and get the Final To Hit number, with the applied cases/modifiers available on demand.

All three flows are plain button/chip/picker interactions. Rule prose is hidden from the primary controls and only shown in a calculation breakdown view.

## Solution

Add an ASL Tank Tool to the shared responsive tool surface, opened from the toolbar and Super Search. It reads the active module's `vehicle` and `ordnance` game data (no new backend data type). It has three tabs — `Reference`, `Kill Matrix`, and `To Hit` — that share unit pickers and pure calculation modules.

The Reference tab provides a searchable/filterable vehicle/ordnance browser and detail view. The Kill Matrix tab shows a colour-coded 3 × 2 matrix (Front/Side/Rear × Hull/Turret) of kill probabilities for a chosen attacker, target, range, ammo, and attack conditions, with a selectable cell explanation. The To Hit tab derives the Basic/Modified/Final TH numbers and hit probability from the existing `to-hit` Table content plus attack state controls, hiding case letters and rule text in the main controls and exposing a breakdown panel that lists every applied case and modifier with rule links.

The To Kill lookup tables are authored as tracked frontend data for the PoC (source: `HTML/TK.html` and C.7 rules); the To Hit values stay driven by the active `to-hit` game-data table.

## User Stories

1. As an ASL player, I want a Tank Tool toolbar button when the active scope has vehicle or ordnance data, so that I can open the tool from the workspace.
2. As an ASL player, I want the Tank Tool to open in the shared right-panel/modal tool surface and replace any other open tool, so that it fits the existing workspace.
3. As an ASL player, I want the Tank Tool's tab, filters, and selections to survive closing and reopening it in the same session, so that I can switch between the reader and the tool quickly.
4. As an ASL player, I want the Tank Tool to close when its data disappears or the System changes, so that stale data is never shown.
5. As an ASL player, I want to search vehicles and ordnance by name, so that I can find a counter without typing exact capitalization or full designation.
6. As an ASL player, I want to filter the unit list by Vehicles/Ordnance and by nation, so that I can narrow a long list at the game table.
7. As an ASL player, I want selecting a unit to show its identity, armor/target data, armament, movement, and notes, so that I can read the counter's game data in one place.
8. As an ASL player, I want unit notes with rule references rendered safely, so that I can jump to the related rule without raw HTML.
9. As an ASL player, I want the Reference tab to stack the list and detail vertically in the docked panel and show them side by side in the wide modal, so that both layouts are usable.
10. As an ASL player, I want to pick an attacker and target vehicle plus range and ammo for the Kill Matrix, so that I can compare two counters.
11. As an ASL player, I want to see kill percentages for Front/Side/Rear Target Facing and Hull/Turret aspect in a graphical matrix, so that I can read the matchup at a glance.
12. As an ASL player, I want kill probability shown both per shot (including To Hit) and conditional on a hit, so that I understand what the number represents.
13. As an ASL player, I want an aspect-weighted overall kill chance for the selected facing, so that I do not have to mentally average hull and turret hits.
14. As an ASL player, I want to select a matrix cell to see the Modified TH#, Basic/Modified/Final TK# inputs and applied modifiers, so that I can trust the probability.
15. As an ASL player, I want the Kill Matrix to warn me clearly when the attacker has no usable gun/ammo or the target's armor data cannot be interpreted, so that bad data never produces a silent wrong result.
16. As an ASL player, I want to choose the attack conditions (posture, target motion, TEM, hindrance, HD, etc.) so that per-shot kill probabilities reflect my situation.
17. As an ASL player, I want to select an attacker vehicle/ordnance or enter a manual barrel size, barrel type, gun/turret type, ammo, and weapon kind, so that the To Hit calculator works both from counter data and for hypothetical or unusual weapons.
18. As an ASL player, I want exact range in hexes as input, so that range thresholds (Case L, C4, Case D) are correct.
19. As an ASL player, I want the To Hit tab to derive C4 gun/ammo modifications and the applicable Cases from my selections automatically, so that I do not have to know the To Hit table's case labels.
20. As an ASL player, I want the To Hit controls to prevent illegal combinations (mutually exclusive cases, Area restrictions, NA cases) by construction or by disabling, so that I cannot accidentally double-count modifiers.
21. As an ASL player, I want the result area to show Basic TH#, gun/ammo modification, Modified TH#, total DRM, the Final TH# to roll against, and hit probability, so that I can apply the roll immediately.
22. As an ASL player, I want a closed-by-default calculation breakdown showing every applied case/modifier, its DRM, the rule link, and which selections were auto-derived, so that I can audit the result.
23. As an ASL player, I want TH colour to be an explicit control that is pre-filled from the selected unit's known colour, while a manual weapon profile requires me to choose Black or Red, so that the rules' colour is used without guessing for manual profiles.
24. As an ASL player, I want legality or data warnings shown without wiping my selections, so that I can correct the input.
25. As an ASL player, I want all controls to work with touch-sized buttons, chips, selects, and steppers rather than typing where practical, so that the tool is usable at the table.
26. As an ASL player, I want the tool to work with cached/offline released content, so that it matches the rest of the reader.
27. As an ASL player, I want Super Search to find the Tank Tool by name or alias and open it, so that I can reach it without the toolbar.
28. As an ASL player, I want tank-vs-tank To Hit cases (A, B, C/C1/C2/C4, D, E, F, G, H, I, J/J1/J2, J3/J4, K, L, M, N, O, P, Q, R) handled, while unsupported edge cases are clearly marked, so that the common game-table situations are fast and honest.

## Implementation Decisions

### Tool surface, toolbar, and session state

- Add `'tank'` to `ToolSurfaceKind` in `frontend/src/components/game-data/ToolSurface.vue` and add a description; reuse the existing right-panel/modal, pin, resizer, and shared header hooks (`data-test="tank-panel"` etc.).
- Add `tankToolOpen` plus `toggleTankTool()`, `openTankTool()`, and `closeTankTool()` to `frontend/src/stores/gameDataPanel.ts`. Every tool-open action (SOP, Table, Formation Manager, TEC, Tank Tool) clears the others so only one tool is open.
- Mount `TankToolSurface.vue` in `frontend/src/views/SystemView.vue`, wire `@close`, and close/reset when the System id changes or the active vehicle/ordnance lists disappear.
- Add a toolbar button in `frontend/src/components/systems/SystemHeader.vue` with `data-test="tank-tool-toolbar-button"`, title/aria-label `Tank Tool`, pressed state, and an appropriate Lucide icon. Show it when `contentStore.activeVehicles.length + contentStore.activeOrdnance.length > 0`.
- Add a small `frontend/src/stores/tankTool.ts` Pinia session store holding active tab, reference filters/selection, kill-matrix attacker/target/range/ammo/conditions, and To Hit profile/conditions. It is session-only (no localStorage/IndexedDB/backend), and is cleared on System change and on System exit. Closing the tool keeps the state so reopening resumes the same view.
- Add a Tank Tool entry to the Super Search tools list: label `Tank Tool`, names including `Tank Tool`, `Tank`, `Tanks`, `Vehicles`, `Ordnance`, `To Hit`, `Tank Kill`; selecting it opens the tool. No vehicle/ordnance rows are published to Super Search in this PoC (the generic tool-published-results seam is specified by the Terrain Effects Chart spec).

### Unit data access and parsing

- Add `activeVehicles` and `activeOrdnance` computed projections to `frontend/src/stores/content.ts`: filter active Modules by `GameDatum.type`, dedupe by slug with selected Module overriding Core (same pattern as `activeTables`), and export them.
- Add pure defensive parsers in `frontend/src/lib/asl/units.ts` (and types in `frontend/src/types/asl.ts`) for raw vehicle and ordnance `content` records. Keep all raw string fields accessible; do not rely on the archived `unitUtils.ts` field-name map, which does not match current keys.
- Vehicle fields used for display: `nation`, `name`, `type`, `counters`, `dates`, `size`, `af`, `ta`, `ot`, `ma`, `ma_mount`, `ma_no-AP`, `ma_no-HE`, `sa`, `sa_mount`, `gt`, `am`, `b`, `x`, `ife`, `rof`, `mp`, `gp`, `gt`, `note`, `dagger`, `notes`, `bpv`, `rf`. Ordnance fields: `nation`, `name`, `type`, `counters`, `csize`, `rof`, `b`, `range`, `m`, `tsize`, `dates`, `special`, `bpv`, `rf`, `note`, `dagger`, `notes`. Empty fields are omitted in the detail view.
- Strip HTML tags for display and parse `csize`/`am`/`special` with a normalizer that detects `csize` overline (no AP) and underline (no HE) spans and superscript footnote text without losing the base string. Notes/dagger/notes are rendered through the safe rule-content renderer (`RuleContent`/`renderContent`), never `v-html`.
- Derive a weapon profile helper for vehicles/ordnance: parse `ma`/`csize` into `{ caliberMm, barrel: 'none'|'short'|'long'|'extraLong', isGun, isMg, isLatw, ammoAvailability }` where possible. The TH table only has gun types `T`, `ST`, and `NT` plus the separate Stabilized toggle; never expose `T-NT`/`1MT-NT`. Normalize vehicle `gt` codes into one of those three: `T` → `T`; `ST`/`RST`/`1MT` → `ST`; `NT` → `NT`; `T-NT` → `T`; `1MT-NT` → `ST`; blank → `NT` unless `ma_mount` is `T` (then `T`). Normalize ordnance turret type from `special` (`T`/`ST`/`NT`, default `NT` per C.2.3). The derived gun type remains a visible editable T/ST/NT selection so unusual cases can be corrected. Non-numeric `ma` (`CMG`, `BMG`, `AAMG`, `DC[...]`, blank) is marked unusable as a main gun with a clear reason. Parse simple ammo availability (`AP` default; detect APCR `A#`, APDS `D#`, HEAT `H#`, SMOKE `s#`/`sm`); complex date/depletion syntax is not fully interpreted.
- Add a pure TH-colour derivation helper for unit profiles (A.25/C.5.8/C.2.2.1 style rules): Area target type → Red; ATR/MG main armament → Black unless captured; captured/non-qualified → Red; nation/name/dates hints for Italian/French/Partizan and U.S. `(a)`/pre-1944 cases where identifiable; otherwise Black with a "verify A.25" note. The selected colour is always visible and explicit; changing it is always allowed.

### Reference tab

- Adapt the retired Unit Browser interaction patterns from `048e5f6^:frontend/archive/standalone-tools/src/components/layout/UnitBrowserPane.vue`, `UnitDetailCard.vue`, and `stores/unitBrowser.ts`: debounced search, All/Vehicles/Ordnance segmented filter, nation select, alphabetical list, and a detail view. Do not restore the old registry, tool modal, flags, or IndexedDB scenario library.
- Search ranks matches by prefix/contains on unit name (case-insensitive) and filters by type/nation; list is alphabetical by name, then nation. Show counts.
- Detail groups fields under Identity, Armor/Target, Armament, Movement, and Notes for vehicles, and Identity, Weapon, and Notes for ordnance. Show raw field labels from the data contract; do not invent values for empty fields.
- Responsive: use component container queries (no viewport breakpoints). In a narrow container (docked panel/phone) the list and detail are a vertical master/detail flow: selecting a unit shows the detail with a Back button; in a wide container (full-screen modal on a half PC) show a two-pane horizontal layout with the list on the left and detail on the right. Ensure the selected list row stays visible.

### To Hit calculation

- Pure module `frontend/src/lib/asl/tankToHit.ts` produces a full result object from an attack input; it has no Vue/Pinia/DOM dependency. Tests cover derivation, exclusions, probabilities, and warnings.
- The calculator reads C3/C4/C5/C6 numeric values, row labels, and notes from the active `to-hit` `TableDocument` (resolved from the active tables by slug `to-hit`). Its engine does not depend on the retired interactive picker metadata (`contexts`/`picker`); the table's blocks remain the single source of truth for values. If that table is unavailable, the tab shows a clear unavailable state rather than hardcoded fallback values. Reuse `twoD6ProbabilityAtMost` from `frontend/src/lib/twoD6.ts` and the existing `to-hit` table IDs where possible.
- Input model:
  - **Attacker:** pick a vehicle/ordnance (derives weapon profile) or use Manual profile: `caliberMm` (positive integer), `barrel` (`none`/`short`/`long`/`extraLong`), `gunType` (`t`/`st`/`nt`), `stabilized` (boolean), `weaponKind` (`gun`/`mg`/`latw`), ammo (`AP`, `APCR`, `APDS`, `HEAT`, `HE`, `SMOKE`). Manual fields are always editable even after selecting a unit (overrides shown as manual).
  - **Target:** select a vehicle (auto target size from `size`, with `size` values outside -2..+2 flagged) or choose Target type `Vehicle`/`Infantry (Other)`/`Area` and target size manually. `Area` forces red TH colour and the Area restrictions; mortar ordnance forces `Area` (C.3.3.3).
  - **Range:** exact integer hexes (stepper + direct numeric input), >= 0. Derive C3 range band internally and expose it in the breakdown.
  - **TH colour:** `Black`/`Red` segmented control that is always present and explicit. When a vehicle/ordnance is selected, pre-fill it from the unit-derived TH colour helper (Area red, ATR/MG black unless captured, captured/non-qualified red, nation/name/date heuristics, fallback black with a "verify A.25" note). A manual weapon profile has no default colour and requires the user to choose Black or Red before the result is complete. The user can always override the pre-filled colour. Never silently pick a colour for a manual profile.
  - **Attack state:** controls grouped so mutually exclusive cases cannot both be chosen. All labels are plain language (no "Case X" text in primary controls):
    - Firing status: `Normal`, `Advancing Fire Phase (stationary)`, `Bounding/First Fire`, `Motion Fire`, plus `Stabilized` for the attacker; Bounding Fire also asks MP spent in continuous LOS (`>3` / `2.5–3` / `≤2`). Case B, C, C1, C2, C4 are derived from this group. Case C4 non-stabilized motion shares a "double lower dr" special probability mode (and warning); if that branch is not modeled, the option is disabled with a note rather than silently wrong.
    - Firer state toggles: `Pinned`, `Buttoned Up` (default CE; `RST`/`1MT` firing MA warns/forces BU per C.5.9), `Intensive Fire`, `In woods/building/rubble` (terrain modifier for Cases A/B/E), `CA changed` (0–? hexspines, first + additional; not in BFF), `Captured`, `Non-qualified`, `In target's hex`, `Deliberate Immobilization`, `TEM`/`Hindrance` numeric steppers, etc.
    - Target state toggles: `Moving` (with DFF continuous-LOS MP group for vehicles: `≤3 MP` → J1, `≤1 MP` → J2, other → J; for Infantry (Other) moving under DFF: `FFNAM` J3 and `FFMO` J4 toggles instead of J/J1/J2, both selectable when both conditions hold), `Concealed`, `Hazardous Movement`, `Hull Down` (HD), `Acquired` (`none`/`-1`/`-2`), `Bore-sighted`, `TEM` (numeric) — HD/TEM mutual choice, `Hindrance` (numeric).
  - Supported cases and auto-derivation: A (from CA hexspines × first/additional + turret type, ×2 in firer terrain, not BFF/Area/LATW), B (+2/+3 AFPh stationary, not with C/C1/C2), C/C1/C2/C4 (Bounding/Motion, one of the three aim variants by continuous-LOS MP, stabilized/turret-type totals from the table; C4 adds +1 for stabilized or doubles the lower dr otherwise), D (+2 pinned; forbids F), E (+2/+4 same hex; forbids J3/J4/L/M, Area prohibited), F (+2 intensive fire; only Guns; forbids B/AFPh/D; NA with pinned/other incompatible states), G Deliberate Immobilization (+5; only an ordnance/Gun attack vs a vehicle target; validates range ≤6, Basic TK# of chosen ammo > target's lowest hull AF, target not HD/Immobilized, not Area/MG/IFE/indirect, Acquisition/Case N not selected; hull hit only, no normal TK resolution and no CH; when validation fails the control is disabled with a plain reason), H (+2/+4 captured/non-qualified; red TH), I (+1 buttoned up), J/J1/J2 (+2/+3/+4 moving vehicle under DFF; J1 ≤3 MP, J2 ≤1 MP; J2 replaces J/J1; O excludes all J cases), J3 FFNAM (-1; DFF vs moving non-Assault Infantry, Case J is NA) and J4 FFMO (-1; DFF vs moving Infantry in Open Ground, Case J is NA), K (+2 concealed; pillbox/cave exceptions not modeled), L (auto from exact range 2→-1 / 1→-2; NA vs Motion/Non-Stopped target or firer, Area, same-hex, Aerial), M (-2 bore-sighted; conflicts N and E), N (-1/-2 acquired; conflicts M/G; NA non-mortar SW), O (-2 hazardous movement; excludes all J/J1/J2/J3/J4 cases), P (auto from target vehicle `size` or manual target size -2..+2), Q (numeric TEM; Area does not apply Q to TH DR), R (numeric hindrance).
  - C4 automated rows: barrel suffix (`*` only >12, `L` only >12, `LL` >12/+1 and >24/+2) for Guns/ordnance (not MG/LATW); APCR/APDS range lookup; SMOKE +2 at ≤12; caliber ≤57mm and additional ≤40mm rows from the table. Each applied row is listed in the breakdown; C4 changes Modified TH#, not DRM.
  - Area target type: red Basic TH#, no C5 C1–C4/E/G/L, no Case Q on TH DR; own-hex fire and Bounding/Motion Fire are prohibited and return an unavailable result; Area uses only C4 rows that apply (barrel/caliber/SMOKE/ammo terms as the table shows).
  - Exclusions/NA markers are enforced in the calculation engine, not just hidden in the UI. Disabled/conflicting controls show a short reason (e.g. "Not with Bounding First Fire") without rule paragraphs.
- Output:
  - `Basic TH#`, `TH# colour`, `Gun/ammo modification (C4 total)` with applied row lines, `Modified TH#` (= Basic + C4), `DRM total` (C5+C6 with signed values), `Final TH#` = Modified TH# − DRM total (display as "Roll 2d6 ≤ Final TH#"; if the internal name must be precise, also show "Modified TH#" and "Final TH DR target"), and `Hit probability` via 2d6 distribution.
  - Warnings for unavailable ammo, illegal/unsupported combinations, non-standard target size, unparsed weapon, non-stabilized motion special dice, and table missing.
  - Breakdown disclosure/panel lists every applied row: source (C3/C4/C5/C6), plain label, DRM/TH# modification, rule citation link, and auto/manual origin. Unapplied/disabled cases are not listed as applied; show a short "not applicable" note only when it helps explain a disabled control.
  - Do not model Critical Hits, Improbable Hits, Multiple Hits, hit location (that belongs to Kill Matrix), RoF/malfunction/ammo depletion, or rule prose. (Deliberate Immobilization G and J3/J4 FFNAM/FFMO are modeled; see Supported cases.)
  - After the Tank Tool engine/UI works, retire the legacy interactive To Hit helper/picker from the generic Table surface (ticket 07): strip `contexts`/picker metadata from `to-hit.yaml` and remove the helper/picker frontend code while keeping the `to-hit` grid/modifier-list reference content and `backend/resources/tables/asl/` sources for the generic IFT/Ambush/To Hit tables.

### To Kill data and kill-probability matrix

- Transcribe the To Kill lookup data needed by the PoC into a tracked frontend data module (e.g. `frontend/src/lib/asl/toKillTables.ts`) with a clear source comment (`HTML/TK.html`, `asl_rules.json` C.7): AP table (caliber/barrel → Basic TK#), APCR/APDS table, HEAT table, AP/APCR/APDS Case D range adjustments, unarmored TK values, AF sequence `[0,1,2,3,4,6,8,11,14,18,26]`, and nationality/colour exceptions that can be identified from `nation`/`name`/`special` (e.g. Russian/Japanese brown 76L/76LL, Italian grey 90L, etc.). HE, Flame, DC, MOL, mortars, aircraft, and special notes are out of scope; unsupported ammo/weapon disables the matrix with a reason.
- Pure module `frontend/src/lib/asl/toKill.ts`:
  - Parse target `af`/`ta` into `{ frontHull, frontTurret, sideHull, sideTurret, rearHull, rearTurret, unarmored/partial flags }`: upper/lower values, single value applies to both front and side/rear, `u` unarmored, `uT` partial turret/rear upper-superstructure, `ta` `+`/`-` adjustments applied to the named facings (`F,S,R`, case-insensitive) using the AF sequence; `af:""`, odd `ta` (`✱`, lowercase variants), `6T/3T`, and nonstandard records flagged/blocked rather than guessed. `PzKpfw IVH` and `T-34 M43` from C.7 rules/example are the calibration fixture.
  - Basic TK# from attacker weapon profile (caliber + barrel) and ammo; apply Case A (+1 rear armored facing), Case D range for AP/APCR/APDS vs armored facing (0 for HEAT/HE/unarmored); Final TK# = Modified TK# − AF (no AF subtraction for unarmored or partial unarmored facing/aspect). Critical Hit (Case C) is not applied in the PoC UI (see Ignored / Deferred Rules).
  - Kill probability conditional on hit: `P(2d6 < FinalTK# and 2d6 != 12)`; expose `P(eliminated)`, and optional breakdown of Dud/Immobilize/Shock/Burning Wreck thresholds without mixing them into the kill total. Per-shot probability = `P(hit) × P(kill | hit, facing, aspect)` using the same TH engine/conditions. Aspect weighting for the overall number uses the Original TH DR colored/white dice split: turret when coloured dr < white dr, hull otherwise, over pairs whose sum + DRM ≤ Modified TH#. If HD is on, only turret hits are hits; hull cells are unavailable.
  - Default kill = Eliminated (TK DR < Final TK# excluding original 12 Dud). Matrix cells are selectable to show TH/TK breakdown; no AoE/terrain effects.
- Matrix view:
  - Select attacker (vehicle or direct-fire ordnance with usable gun) and target vehicle (armored/unarmored vehicle records; ordnance counters are not To Kill targets in this PoC), exact range, ammo (AP default; APCR/APDS/HEAT if available), and a collapsible "Attack conditions" section reusing the To Hit condition controls (default CE/stationary, no TEM/hindrance/etc.; target moving/HD/concealed etc. available).
  - Primary presentation is a **tank diagram**: a top-down/centre tank silhouette (SVG or equivalent vector graphic, not a raster image dependency) with Front, Side, and Rear zones around it. Each zone displays coloured threshold/probability tiles for Hull and Turret aspect: per-shot kill % prominently, conditional-on-hit % secondary, Final TK# threshold, and color encoding both probability and Eliminated/Burning/Immobilize/Shock threshold bands per the legend. Each facing also shows the Any-aspect weighted result. Threshold bands use distinct accessible colors/patterns and text values, never color alone. Selecting a zone/tile opens/populates the details panel with Basic TH#, C4, DRM, Modified TH#, hit%, Basic TK#, Case A/C/D values, AF used, Final TK#, all result thresholds (Dud 12, Eliminated, Burning Wreck, Immobilize/Shock), conditional/per-shot probabilities, and unsupported-data warnings.
  - Keep a compact accessible 3 × 2 Front/Side/Rear × Hull/Turret table (or equivalent) available alongside/below the diagram for exact numbers/keyboard navigation. A compact legend explains percentages, threshold colors, and assumptions (per-shot headline includes To Hit; conditional secondary; Eliminated headline excludes Dud; no CH by default; direct fire; special notes ignored).
  - On narrow containers, stack the tank diagram and the per-facing threshold cards vertically; on wide containers show the tank diagram centred with front/rear/side threshold graphics around it and the details panel beside/below. Use container queries, not viewport classes.
  - Show unsupported-state cards for: no usable gun/ammo, target armor data unavailable/ambiguous, missing TH table, or target not a vehicle.

### Layout, accessibility, and tests

- All tool surfaces use the shared `ToolSurface` shell. Tool content uses `flex min-h-0 flex-1 flex-col overflow-hidden` with fixed header/tab controls and a scrollable body. Use component-level CSS container queries (CSS `@container` utility classes already used by Formation Manager) to switch narrow/wide internal layouts; no manager-wide breakpoint tiers.
- Touch targets are at least 28 px (prefer 32 px) for buttons/chips; steppers have accessible labels; selected states use `aria-pressed`; matrices/cells are keyboard reachable and labelled with attacker/target/facing/aspect and probability.
- Unit pickers are button/select driven; numeric inputs (range/TEM/hindrance) use steppers plus number fields where needed; no free-text required except search/range.
- Tests: pure unit tests for unit parsing, weapon/armor parsing, To Hit derivation/exclusions/probabilities (including C4, Case L, Case P, Area, conflicts), To Kill lookup/matrix math (Pz IVH vs T-34 M43 worked example), and preference/state helpers. Component/surface tests for shell/toolbar/open-close mutual exclusion, tabs, reference browser list/detail/back split, To Hit controls/disabled states/breakdown, Kill Matrix matrix/cell details/unsupported states, and responsive container-query hooks. Assert markup classes/hooks because jsdom does not compute CSS layout.
- Full frontend unit tests, type-check, lint, build must pass. Backend tests only if any backend files are touched (this PoC should require none).

## Out of Scope

- Vehicle/ordnance data editing, proofreading, or new backend game-data types; ordnance counters as To Kill targets.
- Bookmarking/favourites, saved scenarios/Save games, server persistence, and offline write queues.
- HE/Flame/DC/MOL/mortar To Kill resolution, full AFV Destruction/Gun Destruction/DC tables, ammo depletion, malfunction, RoF, Shock/Immobilize secondary probabilities beyond optional display thresholds.
- Documentation of unrelated tools or the generic Tool/table registry architecture.
- Keeping the `backend/resources/tables/asl/` YAML sources: they remain the tracked source for the generic IFT, Ambush, and plain To Hit reference tables. Retiring the interactive To Hit helper/picker does not delete those reference tables or the table compiler; whether the reference tables themselves should be dropped is a separate future decision.

## Ignored / Deferred Rules (must revisit)

These are knowingly not implemented in this PoC but are documented in the Tank Tool reference doc so they are not forgotten when extending the calculator/matrix:

- To Hit: Critical Hits (C.3.7), Improbable Hits (C.3.6), Multiple Hits (C.3.8), same-hex Target Facing via coloured TH dr (D.3.2), full hit-location/CH probability handling (C.3.9), full A.25 TH-colour date/name parser (heuristic pre-fill only), special C4 28LL/40LL always-APCR TH exception, Captured/non-qualified effects beyond the C5.8 Case H/red TH rule, and special vehicle/ordnance note/dagger overrides (multiple TK DR, turret-treated-as-unarmored, etc.).
- To Hit edge cases intentionally unsupported/disabled in the UI with a warning: LATW own TH tables/backblast (C.3/C.5.3.4), Bypass/VBM (D.2.3.2.1), Aerial attacks, Ocean/Heavy Surf (G.13.4.4.5), wading vehicle (G.13.4.2.2), Aerial upper-cliff-cave (G.11.8.6), Spotted Fire (C.9.3.1), Leadership (A.7.5.3.1), overstacked personnel/vehicles (A.5.1.2/A.5.1.3.1), Encircled (A.7.7), CX (A.4.5.1), Stun (D.5.3.4), Motorcyclist/Cavalry targets (D.15.5/A.13.5), non-stabilized Motion Fire double-lower-dr special probability mode unless implemented as a warning.
- To Kill / matrix: Critical Hits (Case C/CH doubling; engine flag off, no UI toggle in PoC), Multiple Hits, target ordnance/gun counters as targets, HE/Flame/DC/MOL/mortar TK, full AFV Destruction/Gun Destruction/DC position tables, Aerial AF/Underbelly, ammo depletion/malfunction/RoF/Crew survival/Recall, full Burn/Immobilize/Shock outcome resolution beyond threshold display, and note/dagger exceptions.
- Tool features deferred: vehicle/ordnance bookmarks/favourites, saved scenarios/Save games/server persistence, counter artwork preview, proofreading/editing of unit data.

## Resolved Decisions

- TEC data uses the official PDF charts as canonical. See `.scratch/asl-terrain-chart/spec.md`.
- Tank Tool lookup data (TK tables) is tracked frontend static data for the PoC.
- TH colour is always explicit: pre-filled from unit rules when a unit is selected, and required from the user (no default) for manual weapon profiles.
- Gun type choices are only `T`, `ST`, `NT`, plus the separate Stabilized toggle; vehicle `gt` data codes are normalized into those three.
- Kill Matrix headline is per-shot kill % with conditional-on-hit %, any-aspect weighted, and contextual result thresholds shown via the tank diagram/colors; headline kill definition is Eliminated only.
- The existing interactive To Hit helper/picker is retired after the Tank Tool engine/UI is working; the generic IFT/Ambush/To Hit reference tables remain.
- Deliberate Immobilization (G) and J3/J4 FFNAM/FFMO are included in the PoC.

