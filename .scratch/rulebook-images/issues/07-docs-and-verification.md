# 07: Docs and verification

**What to build:** Update reference documentation for the generic image endpoint, extraction conventions, unit counter image field, and Tank Tool changes; run final verification.

**Blocked by:** 01, 02, 03, 04, 05, 06

**Status:** ready-for-agent

- [ ] Update `docs/reference/backend.md` for `GET /api/images/{system}/{module}/{category}/{filename}` and local storage path/categories, replacing the old rule-image endpoint docs.
- [ ] Update `docs/reference/frontend.md`, `docs/reference/frontend/asl-tank-tool.md`, and `docs/reference/frontend/asl-unit-schema.md` for `slug`/`counter_image`, Tank Tool Reference counter image/fallback, and Kill Matrix removal of the silhouette/compact matrix table with responsive zone layout.
- [ ] Document local extraction/manifest/log locations and untracked-asset deployment note (without committing assets or scripts).
- [ ] Run the required checks for touched code: backend `composer test` inside `docker exec olgur-workspace-1`; frontend lint/type/Vitest checks; verify no extracted images/scripts/manifests/logs are tracked by git.

## Testing

- Full backend and frontend checks green; `git status` contains no copyrighted assets.

## Out of scope

- Scenario spec work (`.scratch/scenarios/spec.md`).
