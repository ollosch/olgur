# Next features and later discussions

## Next features

- **Frontend redesign:** Follow the [frontend simplification discussion](frontend-simplification/spec.md); remaining decisions are still open.
- **Content font size:** Allow users to increase reading content size independently of interface chrome. Decide which content surfaces and controls the setting covers.
- **Matrix theme:** Try the proposed Matrix-inspired palette, including the tactical-paper colors, on actual Olgur screens. Decide how it relates to the existing theme settings after seeing it.
- **ASOP converter:** Update the ASOP converter.
- **ASOP JSON:** Update the ASOP JSON.
- **Data manifests:** Update `data/*/index.json` to a better format.

## To be discussed later

- **Cold-offline Live content:** Revisit whether previously cached Live content should be available read-only after a cold offline restart.
- **Scenarios and Save games:** Revisit Module-provided starting Scenarios and, once their direction is settled, player-owned Save game storage, file handling, and related workflows. The postponed issues are in the [separate topic](scenarios-and-save-games/spec.md).
- **Multiple active Modules:** Revisit Core plus several optional Modules when a concrete use case needs them; Core plus at most one is the current direction.
- **Permission system:** Explore a fuller permission model beyond the current System admin and Module editor roles.
- **ASL tables:** Consider integrating selected tables from the PDFs in `backend/data/asl/PDFs/`; the user has not yet selected which ones.
- **Personal index entries:** Explore user-defined index entries, including rule links and how they relate to shared index entries.
- **Content caching:** Redesign around automatic local-first Live and Released content as described in the [frontend simplification discussion](frontend-simplification/spec.md).
