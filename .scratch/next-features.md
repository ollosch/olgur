# Next features and later discussions

## Next features
These will be implemented next.

- **Content store decomposition:** [Architecture tickets 12–18](frontend-simplification/issues/12-content-kind-loader.md) are complete. `content.ts`'s five responsibilities and ownership map are recorded in `docs/reference/frontend/stores.md` and [ADR-0001](../docs/adr/0001-content-store-seams.md); content kinds (12), Rule references (16), and the Rule tree (18) are extracted seams. Remaining seams extract only when their trigger fires: editor mutations next (a second write path/bulk reparent), device-copy lifecycle after that (a storage-backed reader capability such as the deferred Rule-image prefetch), and composition/permissions last (multiple active Modules or a richer permission model).
- **Content font size:** Allow users to increase reading content size independently of interface chrome. Decide which content surfaces and controls the setting covers.
- **Matrix theme:** Try the proposed Matrix-inspired palette, including the tactical-paper colors, on actual Olgur screens. Decide how it relates to the existing theme settings after seeing it.

## Features that need decisions
These have to be narrowed down. How are they supposed to work exactly?

- **SOP format and viewer:** Decide the SOP JSON format before revisiting the shared viewer, ASOP converter, data, and filtering.
- **Data manifests:** Update `data/*/index.json` to a better format.
- **Scenarios and Save games:** Revisit Module-provided starting Scenarios and, once their direction is settled, player-owned Save game storage, file handling, and related workflows. The postponed issues are in the [separate topic](scenarios-and-save-games/spec.md).

## Features that need triage
These are optional features. Will we implement them or not?

- **Name-first sign-in:** Explore asking for the user's name first, then showing their available offline Systems when offline or asking for their password when online. Decide how user selection and offline identity relate to device-owned cached content before changing the current approach.
- **Offline Rule images:** Consider automatically downloading all images referenced by cached Rules, including images not yet viewed. Keep the existing on-demand image caching for now.
- **Multiple active Modules:** Revisit Core plus several optional Modules when a concrete use case needs them; Core plus at most one is the current direction.
- **Permission system:** Explore a fuller permission model beyond the current System admin and Module editor roles.
- **Personal index entries:** Explore user-defined index entries, including rule links and how they relate to shared index entries.
