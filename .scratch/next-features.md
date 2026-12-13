# Next features and later discussions

## Next features

- **Frontend redesign:** Follow the [frontend simplification plan](frontend-simplification/spec.md) and its approved remaining tickets.
- **Content caching:** Implement automatic local-first Live and Released content as described in the [frontend simplification plan](frontend-simplification/spec.md).
- **Content font size:** Allow users to increase reading content size independently of interface chrome. Decide which content surfaces and controls the setting covers.
- **Content store decomposition:** After [reader content state cleanup](frontend-simplification/issues/11-simplify-reader-content-state.md), continue splitting `frontend/src/stores/content.ts`. Separate content loading/source selection, reader scope and Module composition, Rule-link resolution, search state, and editing mutations into focused modules with a smaller reader interface.
- **Matrix theme:** Try the proposed Matrix-inspired palette, including the tactical-paper colors, on actual Olgur screens. Decide how it relates to the existing theme settings after seeing it.
- **Data manifests:** Update `data/*/index.json` to a better format.

## To be discussed later

- **Name-first sign-in:** Explore asking for the user's name first, then showing their available offline Systems when offline or asking for their password when online. Decide how user selection and offline identity relate to device-owned cached content before changing the current approach.
- **SOP format and viewer:** Decide the SOP JSON format before revisiting the shared viewer, ASOP converter, data, and filtering.
- **Offline Rule images:** Consider automatically downloading all images referenced by cached Rules, including images not yet viewed. Keep the existing on-demand image caching for now.
- **Scenarios and Save games:** Revisit Module-provided starting Scenarios and, once their direction is settled, player-owned Save game storage, file handling, and related workflows. The postponed issues are in the [separate topic](scenarios-and-save-games/spec.md).
- **Multiple active Modules:** Revisit Core plus several optional Modules when a concrete use case needs them; Core plus at most one is the current direction.
- **Permission system:** Explore a fuller permission model beyond the current System admin and Module editor roles.
- **ASL tables:** Consider integrating selected tables from the PDFs in `backend/data/asl/PDFs/`; the user has not yet selected which ones.
- **Personal index entries:** Explore user-defined index entries, including rule links and how they relate to shared index entries.
