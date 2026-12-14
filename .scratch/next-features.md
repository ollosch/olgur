# Next features and later discussions

## Core baseline completion

No remaining baseline features. The shared Sequence of Play viewer, content format, ASOP conversion/import, responsive surface, and membership preferences are implemented; the placeholder, full-page SOP route, SOP search results, and SOP proofreading are removed.

## Next features after the baseline

- **ASOP content review:** Manually review the 9 `TODO` markers and correct any best-effort unresolved rule links in `backend/data/asl/asl_asop.json` (26 targets awaiting chapters F/O/P/R and `G.12.2.1.2`). Edit the JSON in place and re-import; `asop_converter.py` is a one-shot generator that overwrites it.
- **SOP popup/presentation follow-ups:** Consider routing popup nested lists and the settings popover through the shared rule-popup/portal seam so positioning, collision, dismissal, and narrow-panel fit match rule popups; nested-list triggers currently use a local hover/click panel. Revisit intro presentation if needed (intro is now hideable via its topic).
- **Content font size:** Allow users to increase reading content size independently of interface chrome. Decide which content surfaces and controls the setting covers.
- **Matrix theme:** Try the proposed Matrix-inspired palette, including the tactical-paper colors, on actual Olgur screens. Decide how it relates to the existing theme settings after seeing it.
- **Data manifests:** Update `data/*/index.json` to a better format. Investigate Holland '44 import/index issues before using its data.
- **Reader panel refinement:** The panel sizes and left-panel dock threshold are provisional; refine them through use.

## Postponed or not part of the baseline

- **Existing embedded HTML tables:** Their known rendering issue is deferred. Do not remove or convert that content as part of other work.
- **Proofreading:** Temporary and experimental; postpone for now. Preserve the existing legacy flag and stored role data; do not redesign permissions as part of it. The proofread list and UI cover only Rules and Index entries; SOP/game-data proofread UI is removed while backend game-datum proofread support remains for this redesign.
  - **Later:** Decide whether a proofreader should read Draft content. Today a legacy proofreader can proofread Released content but has no Draft access; granting Draft access is a permission change and needs its own decision.
- **Offline Rule images:** Not important for now. Preserve existing on-demand image caching; automatic prefetching is postponed.
- **Name-first sign-in:** Explore asking for the user's name first, then showing available offline Systems when offline or asking for a password when online. Decide how user selection and offline identity relate to device-owned cached content.
- **Multiple active Modules:** Revisit Core plus several optional Modules when a concrete use case needs them; Core plus at most one is the current direction.
- **General permission system:** Explore a fuller permission model beyond the current System admin and Module editor roles.
- **Personal index entries:** Explore user-defined index entries, including Rule links and how they relate to shared index entries.

## Last Olgur core feature

- **Tool/table architecture:** Implement only after everything else is in place; this is the last Olgur core feature. The old Tool/table registry, override, formation-content, and numbered-slot proposals are superseded — design it fresh. Open decisions include resource registration and delivery, Module-content validation and import, Tool state and synchronization, and what previously cached content may do after access is lost. Archived Tool/table frontend code is reference only; do not rebuild it before this work. Other PDFs in `backend/data/asl/PDFs/` contain tables; whether to integrate them is undecided.

## Not Olgur core

- **Scenarios and Save games:** Depend on Tools being available and are not part of Olgur core. Revisit only after the Tool/table architecture exists; do not invent a format or workflow now. The SOP viewer already exposes serializable preference state and a replaceable save adapter for future Scenario/Tool init/save hooks.

## Architecture notes

- **Content store decomposition:** Tickets 12–18 are complete (ticket files removed after completion; see git history). The ownership map is in `docs/reference/frontend/stores.md`, the decision is [ADR-0001](../docs/adr/0001-content-store-seams.md), and tests/build pass. Remaining seams extract only when their trigger fires: editor mutations next (a second write path or bulk reparent), then device-copy lifecycle (a storage-backed reader capability), and composition/permissions last (multiple active Modules or a richer permission model).

## Standing constraints

- Do not delete existing backend records or ignored source data without a separate decision.
- There is no offline write queue. Unsaved editor input survives only in memory through a temporary disconnect; it is not persisted or synchronized.
- Content-mutation cache patches are not serialised per record. Two saves of the same Module in quick succession can lose one patch until the next offline sync rewrites the record. Accepted for now; revisit only if it causes visible staleness.
- Retired Tool/table frontend state and scenario data get no compatibility or migration code. Preserve the archived reference code, but do not reconnect it to the active frontend.
