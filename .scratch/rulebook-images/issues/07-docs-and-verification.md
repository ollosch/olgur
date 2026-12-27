# 07: Docs and verification

**What to build:** Update reference documentation for the generic image endpoint, extraction conventions, unit counter image field, and Tank Tool changes; run final verification.

**Blocked by:** 01, 02, 03, 04, 05, 06

**Status:** resolved

- [x] Update `docs/reference/backend.md` for `GET /api/images/{system}/{module}/{category}/{filename}` and local storage path/categories, replacing the old rule-image endpoint docs.
- [x] Update `docs/reference/frontend.md`, `docs/reference/frontend/asl-tank-tool.md`, and `docs/reference/frontend/asl-unit-schema.md` for `slug`/`counter_image`, Tank Tool Reference counter image/fallback, and Kill Matrix removal of the silhouette/compact matrix table with responsive zone layout.
- [x] Document local extraction/manifest/log locations and untracked-asset deployment note (without committing assets or scripts), including the color-managed ASL rendering requirement and the `{slug}_back.png` back-side counter naming convention.
- [x] Run the required checks for touched code: backend `composer test` inside `docker exec olgur-workspace-1`; frontend lint/type/Vitest checks; verify no extracted images/scripts/manifests/logs are tracked by git.

## Testing

- Full backend and frontend checks green; `git status` contains no copyrighted assets.

## Out of scope

- Scenario spec work (`.scratch/scenarios/spec.md`).

## Comments

- Updated backend/frontend reference docs (generic media endpoint/storage, local extraction manifests/logs/untracked deployment note, color-managed ASL rendering via Poppler/lcms2 `pdf_render.py`, unit counter front/back naming including opaque white filling for transparent counter faces, slug/counter_image schema, Tank Tool header counter/fallback, and responsive Kill Matrix facing zones without silhouette/compact table).
- Verification: `docker exec olgur-workspace-1 composer test` passed (266 files, 100% coverage/type coverage, PHPStan/Rector/Pint clean); frontend `bun run lint`, `bun run type-check`, `bun run test:unit -- --run` passed (121 files / 1818 tests); `git status` confirms no extracted assets/scripts/manifests/logs tracked and `git diff --check` is clean.
