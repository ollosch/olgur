# Next features and later discussions

## Ollo's Todos
- **ASOP content review:** Manually review the 8 `TODO` markers and correct any best-effort unresolved rule links in `backend/data/asl/asl_asop.json` (26 targets awaiting chapters F/O/P/R and `G.12.2.1.2`). Edit the JSON in place and re-import.
- Decide on CG SSR Links, especially in ASL index.
  - MAYBE: Pull P,Q,CG index entries into modules. Only keep core in core.
- Rename Chapters 99 to "Footnotes"
- Convert "Case A" to a link in the rules and elsewhere.

## Next Features and Issues
- **Info Page** when a system is loaded and no rule displayed, that shows the current keyboard shortcuts. Clicking the System name in the upper left corner shows this screen again.
- **Remove conversion scripts and tests** from commits 31d98019 and the one after it. They were one offs.
- **Table modifier buckets:** Generic Tables support only modifier buckets (e.g. Firepower, Die Roll Modifier); clicking a modifier adds it to its matching bucket. No other logic beyond UI chrome. Replace/update the outdated `.scratch/semi-smart-tables/spec.md` direction.
- **Data manifests:** Check if we can Update `data/*/index.json` to a better format. Investigate Holland '44 import/index issues before using its data.
- **Rule picker reference exclusion:** Normalize stored Rule references (including the reserved `core:` qualifier and ranges) before excluding already-linked Rules in `RuleSearchInput`/`EditIndexEntryDialog`.
- **SOP popup/presentation follow-ups:** Consider routing popup nested lists and the settings popover through the shared rule-popup/portal seam so positioning, collision, dismissal, and narrow-panel fit match rule popups; nested-list triggers currently use a local hover/click panel. Revisit intro presentation if needed (intro is now hideable via its topic).
- **Trim eager Index editor mounts and duplicate pager/hydration logic:** Mount `EditIndexEntryDialog` only when opened; share the search “more…” pager and result hydration between the overlay and Index tab; debounce/memoize overlay search if needed.
- **Game-data singleton policy belongs in core?** The backend currently enforces one `sop` and one `formation` GameDatum per Module under the locked Draft mutation seam because Formation Manager expects a single roster accessor. Revisit whether formation singleton enforcement is tool-specific leakage into core and should instead be metadata-driven or owned by the tool.
- **Existing embedded HTML tables:** Their known rendering issue is deferred. Do not remove or convert that content as part of other work.

## End-to-end tests
- **Small Playwright smoke suite:** Add browser-level e2e coverage for critical flows the unit/feature suites mock: registration/email verification, password reset session invalidation, post-login redirect sanitization, CSRF cookie/API base behavior, permission-gated UI actions, and public media access (`nosniff`). Keep it a focused smoke set rather than duplicating existing unit/feature coverage; install Playwright when prioritizing this work rather than mid-spec.

## Tank Tool
- **HE vs vehicles (HE To Kill procedure):** Add the HE To Kill procedure against vehicles; the current To Kill engine rejects HE/SMOKE.
- **ATT (Area Target Type) vs vehicles (C.1.5.5 IFT resolution/choice):** Add Area Target Type resolution against vehicles, including C.1.5.5 IFT resolution and the weapon/ammo choice.
- **LATW rules spec (own To Hit tables/backblast):** Write a LATW rules spec covering LATW-specific To Hit tables and backblast; C3 LATW in AFPh/backblast is currently deferred.

## Saving / Scenarios
- **TEC deferred items:** Full save-game/scenario sections, PTO terrain conversion behavior, and broader tool bookmarks/favourites remain deferred; membership config + device copy is the current TEC persistence shape.
- **Scenarios and Save games (deferred architecture; decisions captured, do not build yet):** Depend on Tools being available and are not part of Olgur core. The SOP viewer already exposes serializable preference state and a replaceable save adapter for future Scenario/Tool init/save hooks. Captured decisions:
  - **Vocabulary:** A **Game state** is a System-scoped collection of **Save sections**. A **Scenario** is a Module-provided Game state; a **Save game** is a player-owned Game state. Whether they are one entity or two remains open, but they share the payload shape. **Snapshot** stays reserved for publishing. The Arracourt Rules PDF in the BCS PDF set is the reference source for scenario setups and reinforcement information when Scenarios are built.
  - **Document shape:** Shared envelope: client-generated ULID `id`, `name`, `system`, `requiredModules`, `sections` (`sectionId -> {version, data}`), optional `source` (scenario slug/module/version), storage-managed timestamps. Keep it minimal. Scenarios are Module Game data: add `GameDataType::Scenario` in existing `game_data`/`game_datum_versions`, not a separate table; backend treats section payloads as opaque JSON and the owning feature validates its section on load (schema mismatch = skip section + warning). Schema changes may break saves; pre-production accepts no migration/data preservation.
  - **Sections:** Any feature registers a versioned save section under a stable id and owns its shape/serialization/validation — Tools and Olgur core surfaces alike; the SOP viewer may become a structural Tool while living in core. Tree, Bookmarks and History stay as they are. Savable state is opt-in; anything not in a save section is ephemeral (e.g. To Hit modifiers ephemeral; Tank Tool bookmarks and SOP filters savable). The save system stores the envelope and treats section payloads as opaque.
  - **Loading semantics:** Present sections overlay state; absent sections leave state untouched. No implicit "suggested settings". ASL Scenarios and Save games include SOP topic filters; BCS has none. Reset is a per-surface affordance, not universal (today the SOP topic filter and TEC preferences have Reset); a future save section would overlay the membership baseline without modifying it. Missing required Modules: partial load for available content plus a clear warning listing missing Modules; never auto-subscribe; unavailable sections preserved untouched. A shared save file loads as a Save game if required Modules are available and may work partially if not. BCS sections embed unit stats/state (self-contained); ASL Tank Tool bookmarks reference Module vehicle/ordnance data — the section owner decides embed vs reference.
  - **Config taxonomy:** Olgur preferences are device-only (colour scheme, content font size) and never part of a Game state. System configuration and Module configuration are shared server-side settings and never part of a Game state. Membership preferences are per-user per-System baselines (including feature settings such as SOP topic filters and TEC preferences); loading a Game state overlays without modifying the baseline.
  - **Persistence and sync:** Always save locally in IndexedDB behind a replaceable storage adapter first. Server `game_states` table (user-owned Save games only) and cloud sync are deferred; rules/game-data sync is one-way read-only and there is no offline write queue yet. User-owned cloud sync needs ownership policies, revisions, a conflict rule, deletion/tombstones, and an offline write queue; saving locally then loading and pressing Save online is feasible meanwhile. JSON file export/import is deferred. One slot is enough now but multiple named slots are wanted soon; build the save record list-capable without building the full Scenario/Save-game system.

## Maybe
- **Split backend tests** into suites? The complete run takes a "long" time.
- **Content font size:** Allow users to increase reading content size independently of interface chrome. Decide which content surfaces and controls the setting covers.

## Postponed or not part of the baseline
- **Offline Rule images:** Not important for now. Preserve existing on-demand image caching; automatic prefetching is postponed.
- **Name-first sign-in:** Explore asking for the user's name first, then showing available offline Systems when offline or asking for a password when online. Decide how user selection and offline identity relate to device-owned cached content.
- **Multiple active Modules:** Revisit Core plus several optional Modules when a concrete use case needs them; Core plus at most one is the current direction.
- **General permission system:** Explore a fuller permission model beyond the current System admin and Module editor roles.
- **Personal index entries:** Explore user-defined index entries, including Rule links and how they relate to shared index entries.
- **Authoring mode / chrome separation:** Separate authoring, proofreading, publishing, and System management controls from the game-table reader behind an explicit author mode, separate from the Draft/Release content source. Postponed while the user thinks about the mode; no current spec depends on it.
- **Stubbed payment UI gating:** The frontend shows Join/Subscribe/Unsubscribe and simulated-payment dialogs even when the backend payments stub is disabled, so self-service requests fail. Postpone exposing or gating self-service UI; keep the payments stub and backend policies untouched for now.

## Standing constraints

- Do not delete existing backend records or ignored source data without a separate decision.
- There is no offline write queue. Unsaved editor input survives only in memory through a temporary disconnect; it is not persisted or synchronized.
- Content-mutation cache patches are not serialised per record. Two saves of the same Module in quick succession can lose one patch until the next offline sync rewrites the record. Accepted for now; revisit only if it causes visible staleness.
- Retired Tool/table frontend state and scenario data get no compatibility or migration code. Preserve the archived reference code, but do not reconnect it to the active frontend.
