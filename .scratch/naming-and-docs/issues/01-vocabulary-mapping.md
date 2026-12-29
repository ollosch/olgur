# 01: Reconcile GLOSSARY vocabulary with code and reference docs

**What to build:** Document the canonical glossary terms and their technical identifier mappings for Index entry, Game data, and Manifest, and remove ambiguous or stale prose across the reference docs.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Update `GLOSSARY.md` so **Index entry** notes the technical `index` content kind/route/manifest key (`content.index`, `versions.index`) vs `index-entries` Draft collection route, **Game data** notes `GameDatum`/`game_data`/`game-data`/`gameData` as technical encodings (and keeps "Game item/asset" avoided), and **Manifest** is explicitly the per-system release/content response while importer/compiler inputs are called an **import manifest** (not a Manifest).
- [x] Update `docs/reference/backend.md` (entities, versioning, API shape, Importing External Data) so prose uses Index entry/Game data/Manifest and the importer input is an "import manifest"; record current slug rules there (System slug globally unique; Module slug unique per System; Game data slug unique per Module + type; shared System-resource slug/Module override; importer `<type>-<id>` game-data slugs).
- [x] Sweep `docs/reference/frontend.md` and `docs/reference/frontend/{types,stores,flows}.md` for ambiguous `index`/`manifest`/`game_data` prose and add brief mapping notes where helpful; keep existing technical keys/paths unchanged (no code or API renames).
- [x] Record the naming rule in the docs: new identifiers, UI copy, and prose use glossary terms; existing technical keys stay as documented encodings.
- [x] Verify with targeted grep that no doc describes an index entry as "index" alone or an import descriptor as unqualified "Manifest", and that no application code was changed for this ticket.

## Comments

Implemented and verified: GLOSSARY now defines the naming rule and technical encodings for Index entry, Game data, Manifest, and Import manifest; backend/frontend references reconciled with slug rules and importer terminology. Docs-only; no application code changed.
