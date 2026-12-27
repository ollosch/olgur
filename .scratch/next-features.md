# Next features and later discussions

## Core baseline completion

No remaining baseline features. Completed tools and surfaces are documented in `docs/reference/frontend/` (Formation Manager, ASL Terrain Effects Chart, ASL Tank Tool, SOP, Tables) rather than listed here.

## Next features after the baseline

- **ASOP content review:** Manually review the 9 `TODO` markers and correct any best-effort unresolved rule links in `backend/data/asl/asl_asop.json` (26 targets awaiting chapters F/O/P/R and `G.12.2.1.2`). Edit the JSON in place and re-import; `asop_converter.py` is a one-shot generator that overwrites it.
- **SOP popup/presentation follow-ups:** Consider routing popup nested lists and the settings popover through the shared rule-popup/portal seam so positioning, collision, dismissal, and narrow-panel fit match rule popups; nested-list triggers currently use a local hover/click panel. Revisit intro presentation if needed (intro is now hideable via its topic).
- **Content font size:** Allow users to increase reading content size independently of interface chrome. Decide which content surfaces and controls the setting covers.
- **Data manifests:** Update `data/*/index.json` to a better format. Investigate Holland '44 import/index issues before using its data.
- **Reader panel refinement:** The panel sizes and left-panel dock threshold are provisional; refine them through use.
- **ASL tool follow-ups:**
  - **TEC Railroads follow-up:** B rule 32 Railroads has one merged MF/MP cell spanning the eight movement columns (`See Railroad Movement Chart on the reverse side of this chart`). The schema has no cell-span support, so the text is stored only in `cells.infantry` and the other seven movement cells are blank — hiding Infantry hides the note, and the other columns show no movement data. Revisit with cell-span metadata or an explicit Railroads movement-data source.
  - **Tank Tool unit-schema follow-up:** `.scratch/asl-unit-schema/spec.md` normalizes ASL vehicle/ordnance authoring JSON (weapons, ammo/depletion dates, armor status/cells, `ta`, sizes, absent optional hardware) and replaces the frontend HTML/ammo/armor parsing heuristics in `types/asl.ts`, `lib/asl/units.ts`, and `toKill.ts` without changing Tank Tool rule math.
  - Tool bookmarks/favourites and scenario/save-game persistence remain deferred.

## Postponed or not part of the baseline

- **Existing embedded HTML tables:** Their known rendering issue is deferred. Do not remove or convert that content as part of other work.
- **Proofreading:** Temporary and experimental; postpone for now. Preserve the existing legacy flag and stored role data; do not redesign permissions as part of it. The proofread list and UI cover only Rules and Index entries; SOP/game-data proofread UI is removed while backend game-datum proofread support remains for this redesign.
  - **Later:** Decide whether a proofreader should read Draft content. Today a legacy proofreader can proofread Released content but has no Draft access; granting Draft access is a permission change and needs its own decision.
- **Offline Rule images:** Not important for now. Preserve existing on-demand image caching; automatic prefetching is postponed.
- **Name-first sign-in:** Explore asking for the user's name first, then showing available offline Systems when offline or asking for a password when online. Decide how user selection and offline identity relate to device-owned cached content.
- **Multiple active Modules:** Revisit Core plus several optional Modules when a concrete use case needs them; Core plus at most one is the current direction.
- **General permission system:** Explore a fuller permission model beyond the current System admin and Module editor roles.
- **Personal index entries:** Explore user-defined index entries, including Rule links and how they relate to shared index entries.
- **Authoring mode / chrome separation:** Separate authoring, proofreading, publishing, and System management controls from the game-table reader behind an explicit author mode, separate from the Draft/Release content source. Postponed while the user thinks about the mode; no current spec depends on it.
- **Stubbed payment UI gating:** The frontend shows Join/Subscribe/Unsubscribe and simulated-payment dialogs even when the backend payments stub is disabled, so self-service requests fail. Postpone exposing or gating self-service UI; keep the payments stub and backend policies untouched for now.

## Another Olgur core feature

- **Tool/table architecture:** Implement only after everything else is in place; this is the last Olgur core feature. The old Tool/table registry, override, formation-content, and numbered-slot proposals are superseded — design it fresh. Open decisions include resource registration and delivery, Module-content validation and import, Tool state and synchronization, and what previously cached content may do after access is lost. Archived Tool/table frontend code is reference only; do not rebuild it before this work. The ASL Tank Tool and Terrain Effects Chart PoCs consume active vehicle/ordnance game data and a tracked TEC dataset; broader integration of other PDF tables remains undecided. Server-side table-content validation is removed in the meantime and will be reimplemented once the generic table schema is fixed.

## Not Olgur core YET

- **Scenarios and Save games (deferred architecture; decisions captured, do not build yet):** Depend on Tools being available and are not part of Olgur core. The SOP viewer already exposes serializable preference state and a replaceable save adapter for future Scenario/Tool init/save hooks. Captured decisions:
  - **Vocabulary:** A **Game state** is a System-scoped collection of **Save sections**. A **Scenario** is a Module-provided Game state; a **Save game** is a player-owned Game state. Whether they are one entity or two remains open, but they share the payload shape. **Snapshot** stays reserved for publishing. The Arracourt Rules PDF in the BCS PDF set is the reference source for scenario setups and reinforcement information when Scenarios are built.
  - **Document shape:** Shared envelope: client-generated ULID `id`, `name`, `system`, `requiredModules`, `sections` (`sectionId -> {version, data}`), optional `source` (scenario slug/module/version), storage-managed timestamps. Keep it minimal. Scenarios are Module Game data: add `GameDataType::Scenario` in existing `game_data`/`game_datum_versions`, not a separate table; backend treats section payloads as opaque JSON and the owning feature validates its section on load (schema mismatch = skip section + warning). Schema changes may break saves; pre-production accepts no migration/data preservation.
  - **Sections:** Any feature registers a versioned save section under a stable id and owns its shape/serialization/validation — Tools and Olgur core surfaces alike; the SOP viewer may become a structural Tool while living in core. Tree, Bookmarks and History stay as they are. Savable state is opt-in; anything not in a save section is ephemeral (e.g. To Hit modifiers ephemeral; Tank Tool bookmarks and SOP filters savable). The save system stores the envelope and treats section payloads as opaque.
  - **Loading semantics:** Present sections overlay state; absent sections leave state untouched. No implicit "suggested settings". ASL Scenarios and Save games include SOP topic filters; BCS has none. Reset is a per-surface affordance, not universal (today only the SOP topic filter has one). Missing required Modules: partial load for available content plus a clear warning listing missing Modules; never auto-subscribe; unavailable sections preserved untouched. A shared save file loads as a Save game if required Modules are available and may work partially if not. BCS sections embed unit stats/state (self-contained); ASL Tank Tool bookmarks reference Module vehicle/ordnance data — the section owner decides embed vs reference.
  - **Config taxonomy:** Olgur preferences are device-only (colour scheme, content font size) and never part of a Game state. System configuration and Module configuration are shared server-side settings and never part of a Game state. Membership preferences are per-user per-System baselines (including feature settings such as SOP topic filters); loading a Game state overlays without modifying the baseline.
  - **Persistence and sync:** Always save locally in IndexedDB behind a replaceable storage adapter first. Server `game_states` table (user-owned Save games only) and cloud sync are deferred; rules/game-data sync is one-way read-only and there is no offline write queue yet. User-owned cloud sync needs ownership policies, revisions, a conflict rule, deletion/tombstones, and an offline write queue; saving locally then loading and pressing Save online is feasible meanwhile. JSON file export/import is deferred. One slot is enough now but multiple named slots are wanted soon; build the save record list-capable without building the full Scenario/Save-game system.

## Standing constraints

- Do not delete existing backend records or ignored source data without a separate decision.
- There is no offline write queue. Unsaved editor input survives only in memory through a temporary disconnect; it is not persisted or synchronized.
- Content-mutation cache patches are not serialised per record. Two saves of the same Module in quick succession can lose one patch until the next offline sync rewrites the record. Accepted for now; revisit only if it causes visible staleness.
- Retired Tool/table frontend state and scenario data get no compatibility or migration code. Preserve the archived reference code, but do not reconnect it to the active frontend.
