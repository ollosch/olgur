# Import Hardening: TOC Depth In Import Manifests And Production Guard

Status: ready-for-agent
Type: spec
Date: 2026-12-30
Source: Owner grilling session on 2026-12-30 (features F06 corrected to `toc_depth` and F08).

## Problem Statement

Import manifests (`data/*/index.json`, **Import manifest**) do not declare a System's `toc_depth`; importing a System leaves `SystemConfig.toc_depth` at its default (currently 1), and `toc_depth` semantics are off by one for the desired behavior. The owner wants `toc_depth` declared per System in the Import manifest: ASL = 1 (two levels of chapter titles shown as TOC), BCS and ZOC Bond = 0 (one level), with default 0. The backend currently rejects `toc_depth = 0` (`min:1`).

Mutating importer/compiler commands (`import:game`, `formations:compile`, `tables:compile`) and `GameImporter::execute()` have no production guard and can write content or local data files in production if invoked accidentally.

## Solution

Add a per-System non-negative integer `toc_depth` to the Import manifest and apply it to `SystemConfig` on import (default 0). Change TOC display so `toc_depth = 0` shows one level of child rule titles and `toc_depth = 1` shows two levels (`showToc` when rule depth ≤ `toc_depth`), allow 0 through API/config validation/UI, and set defaults to 0. Refuse mutating import/compile commands in production in both command and service entry points, with no override flag.

## Implementation Decisions

### `toc_depth` in Import manifests

- `data/*/index.json` accepts a system-level `toc_depth` integer ≥ 0; omitted defaults to 0; invalid type/negative fails manifest loading with a clear error. Local ignored manifests are updated: ASL = 1, BCS = 0, ZOC Bond = 0 (files are gitignored; not committed).
- `GameImportManifest` carries `tocDepth`; `GameImporter` writes it into `SystemConfig` on create and updates `toc_depth` on existing Systems while preserving unrelated SystemConfig fields and immutable `global_rule_numbers` behavior.
- `SystemConfig` default `toc_depth` becomes 0; Store/Update System validation accepts `toc_depth` ≥ 0 (`min:0`); frontend Create/Edit System defaults and input min become 0; docs config table updated.
- TOC semantics: `RuleDetailView` shows the title-list TOC view when the selected rule's depth is `<= toc_depth` (root depth 0). Thus `toc_depth = 0` shows one level of child chapter/rule titles before full content; `toc_depth = 1` shows two levels (ASL).

### Production guard (F08)

- `import:game`, `formations:compile`, and `tables:compile` refuse to run when `app()->isProduction()`, printing a clear error and returning failure before parsing/writing anything.
- `GameImporter::execute()` also refuses in production (programmatic callers/tests) before opening a transaction or writing; `LintBrokenLinks`/`lint:broken-links` stays allowed (read-only).
- No `--force` or environment override.

## Testing Decisions

- Backend tests: manifest loader accepts/validates `toc_depth` (omitted → 0, 0 accepted, negative/non-int rejected); importer writes config on create and update preserving other config; System API accepts 0 (update existing `min:1` tests); production guard tests for the three commands and `GameImporter::execute()` proving no DB/file writes and failure result in production, while local/testing still works.
- Frontend tests: RuleDetailView TOC/full-content boundary for `toc_depth` 0 vs 1; Create/Edit System form accepts 0 and defaults 0.
- Update `docs/reference/backend.md` and frontend types/docs. Run `docker exec olgur-workspace-1 composer lint`, `docker exec olgur-workspace-1 composer test`, and frontend type-check/lint/Vitest.

## Out of Scope

- Delta manifests or other `index.json` format changes.
- Guarding read-only lint commands.
- Data-preservation migrations for existing imported Systems; re-import/update applies config.

## Further Notes

- Owner clarified `toc_depth` is per System (not per Module), default 0, and corrected F06 from `rule_depth` to `toc_depth`.
- Owner corrected semantics: 0 shows one level of chapter titles (BCS), 1 shows two levels (ASL).
