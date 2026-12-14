# Next features and later discussions

## Core baseline completion

- **SOP viewer and format — the only remaining baseline feature.**
  - One shared Olgur core SOP viewer for ASL (ASOP) and other Systems; topic filtering comes from content, not ASL-specific viewer code.
  - Support nested SOP content, bolding, popup lists, topic filtering, ordered sentence fragments, nested tagged parts, combined-topic behavior, and content without topics.
  - Choose the ASOP representation and converter from the real legacy JS and the authoritative `backend/data/asl/PDFs/asop.pdf`; no legacy data migration is required.
  - The imported ASOP must be valid and usable; tests use portable representative fixtures, not workspace-only data.
  - The SOP button remains a placeholder until this work is complete.

## Next features after the baseline

- **Content font size:** Allow users to increase reading content size independently of interface chrome. Decide which content surfaces and controls the setting covers.
- **Matrix theme:** Try the proposed Matrix-inspired palette, including the tactical-paper colors, on actual Olgur screens. Decide how it relates to the existing theme settings after seeing it.
- **Data manifests:** Update `data/*/index.json` to a better format. Investigate Holland '44 import/index issues before using its data.
- **Reader panel refinement:** The panel sizes and left-panel dock threshold are provisional; refine them through use.

## Postponed or not part of the baseline

- **Existing embedded HTML tables:** Their known rendering issue is deferred. Do not remove or convert that content as part of other work.
- **Proofreading:** Temporary and experimental; postpone for now. Preserve the existing legacy flag and stored role data; do not redesign permissions as part of it.
  - **Later:** Decide whether a proofreader should read Draft content. Today a legacy proofreader can proofread Released content but has no Draft access; granting Draft access is a permission change and needs its own decision.
- **Offline Rule images:** Not important for now. Preserve existing on-demand image caching; automatic prefetching is postponed.
- **Name-first sign-in:** Explore asking for the user's name first, then showing available offline Systems when offline or asking for a password when online. Decide how user selection and offline identity relate to device-owned cached content.
- **Multiple active Modules:** Revisit Core plus several optional Modules when a concrete use case needs them; Core plus at most one is the current direction.
- **General permission system:** Explore a fuller permission model beyond the current System admin and Module editor roles.
- **Personal index entries:** Explore user-defined index entries, including Rule links and how they relate to shared index entries.

## Last Olgur core feature

- **Tool/table architecture:** Implement only after everything else is in place; this is the last Olgur core feature. The old Tool/table registry, override, formation-content, and numbered-slot proposals are superseded — design it fresh. Open decisions include resource registration and delivery, Module-content validation and import, Tool state and synchronization, and what previously cached content may do after access is lost. Archived Tool/table frontend code is reference only; do not rebuild it before this work. Other PDFs in `backend/data/asl/PDFs/` contain tables; whether to integrate them is undecided.

## Not Olgur core

- **Scenarios and Save games:** Depend on Tools being available and are not part of Olgur core. Revisit only after the Tool/table architecture exists; do not invent a format or workflow now.

## Architecture notes

- **Content store decomposition:** Tickets 12–18 are complete (ticket files removed after completion; see git history). The ownership map is in `docs/reference/frontend/stores.md`, the decision is [ADR-0001](../docs/adr/0001-content-store-seams.md), and tests/build pass. Remaining seams extract only when their trigger fires: editor mutations next (a second write path or bulk reparent), then device-copy lifecycle (a storage-backed reader capability), and composition/permissions last (multiple active Modules or a richer permission model).

## Standing constraints

- Do not delete existing backend records or ignored source data without a separate decision.
- There is no offline write queue. Unsaved editor input survives only in memory through a temporary disconnect; it is not persisted or synchronized.
- Content-mutation cache patches are not serialised per record. Two saves of the same Module in quick succession can lose one patch until the next offline sync rewrites the record. Accepted for now; revisit only if it causes visible staleness.
- Retired Tool/table frontend state and scenario data get no compatibility or migration code. Preserve the archived reference code, but do not reconnect it to the active frontend.
