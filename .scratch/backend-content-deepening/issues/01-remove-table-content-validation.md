# 01: Remove nested table-content validation

**What to build:** Table source compilation keeps only its YAML envelope checks and table import trusts nested table JSON while the generic table schema is unsettled. The nested table-content validator and its tests are removed; server-side validation is noted as returning when the generic table schema is fixed.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] The nested table-content validator and its dedicated tests are deleted.
- [x] Table source compilation rejects only invalid YAML envelopes: non-mapping input, unknown top-level keys, missing `slug`/`name`/`title`/`blocks`, invalid slug format, and empty name.
- [x] Table import requires a `content` array on each row but does not validate the nested table shape or rule-token syntax inside it.
- [x] The committed Ambush, IFT, and To Hit table sources still compile and import successfully.
- [x] Table compiler and import tests are updated to cover envelope checks, canonical output, and acceptance of nested table JSON without the deleted validator.
- [x] Backend reference documentation records that server-side table-content validation is removed until the generic table schema is settled.
- [x] Full backend checks pass: 100% coverage, 100% type coverage, PHPStan, Pint, Rector.

## Comments

- Resolved. Deleted `App\Services\TableContentValidator` and its unit tests. `TableSourceCompiler` now enforces only the YAML source envelope (mapping, allowed top-level keys, required keys, kebab-case slug, non-empty name) and no longer invokes nested validation. `ModuleDataImporter::importTables()` now requires each row's `content` to be an array and otherwise throws `DomainException` (`Invalid table "<slug>": content must be an array.`), trusting nested table JSON and rule-token syntax. Updated `TableSourceCompilerTest`, `ImportGameTest`, and `docs/reference/backend.md`.
