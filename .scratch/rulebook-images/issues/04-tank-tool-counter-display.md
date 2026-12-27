# 04: Tank Tool Reference counter and Kill Matrix cleanup

**What to build:** Show ASL unit counter images in the Tank Tool Reference detail header and simplify the Kill Matrix layout.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Extend normalized unit types/parsing (`frontend/src/types/asl.ts`, `frontend/src/lib/asl/units.ts`) with `slug` and `counterImage` from `counter_image`; handle absent/null gracefully.
- [ ] Build the counter image URL through the generic endpoint using the owning System/Module context (`/api/images/asl/core/units/{counter_image}` via the shared URL helper, not a hardcoded route). Render the counter in `TankUnitDetail`'s header when present; hide it cleanly when absent or when loading fails (no broken-image placeholder). Do not add list-row thumbnails.
- [ ] In `TankKillMatrixTab`, remove the central top-down tank silhouette and the compact matrix table block beneath the diagram. Arrange the three facing zone cards side-by-side at wide container widths and stacked on narrow widths, keeping the existing Front/Side/Rear tiles and Any aspect controls. Keep the `kill-matrix-details` selected-cell breakdown panel.
- [ ] Update component/unit tests and snapshots/markup expectations for the new header image, fallback behavior, and removed silhouette/table; update the ASL unit schema fixture/docs notes as needed.

## Testing

- Vitest coverage for `parseAslUnits` slug/counterImage mapping, detail header rendering/fallback, Kill Matrix layout/removed elements, and existing matrix behavior. Run lint/type checks/frontend tests.

## Out of scope

- Extracting images (ticket 03).
- To Hit and Kill Matrix calculation logic changes.
