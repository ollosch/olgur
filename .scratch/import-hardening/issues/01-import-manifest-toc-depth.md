# 01: Add per-System toc_depth to Import manifests and fix TOC display semantics

**What to build:** Read `toc_depth` (default 0, ≥0) from `data/*/index.json` Import manifests into SystemConfig on import, allow 0 in config/UI, and make TOC display levels match 0 = one level, 1 = two levels.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Add `tocDepth` to `GameImportManifest`; in `GameImportManifestLoader` read/validate optional system-level `toc_depth` integer ≥0 (invalid type/negative throws clear error; omitted defaults 0). Update `GameImporter` to write `toc_depth` into `SystemConfig` on create and update existing System `toc_depth` while preserving other config fields/immutable global rule numbers.
- [ ] Change `SystemConfig::fromArray` default `toc_depth` to 0; change `ValidatesSystemConfig` to `min:0`; update `SystemFactory`/tests that assume 1; update `CreateSystemDialog`/`EditSystemView` defaults/input min to 0 and frontend types/docs.
- [ ] Change `RuleDetailView.vue` `showToc` condition from `depth < toc_depth` to `depth <= toc_depth` (root depth 0) so 0 shows one level of child titles and 1 shows two; add tests for both boundaries and leaf/full content.
- [ ] Update local ignored `backend/data/asl/index.json` (`toc_depth: 1`), `bcs/index.json` (`0`), `zoc-bond/index.json` (`0`) (do not commit ignored data files).
- [ ] Update `docs/reference/backend.md` System Config table/semantics and frontend docs; run `docker exec olgur-workspace-1 composer lint`, `docker exec olgur-workspace-1 composer test`, and frontend type-check/lint/Vitest.
