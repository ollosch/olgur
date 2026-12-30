# 01: Basic Table JSON import and validation

**What to build:** Tables are loaded from a local, gitignored per-table JSON folder during ASL Game data import, one Game data row per file in sorted filename order, with complete Basic Table schema validation and clear failure reporting. The YAML table format, table compiler, and table compile command are removed. Existing Ambush and IFT local table data are converted to the Basic Table JSON shape with their additive DRM and multiplicative FP buckets declared.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Import reads every JSON file directly inside the local ASL tables folder in sorted filename order, non-recursively, and imports one Table Game data row per file.
- [x] The local ASL import manifest points its tables setting at that folder; import reports a clear error when the folder is missing or contains no valid table files.
- [x] Duplicate table slugs in the folder are rejected with a clear error and the import rolls back.
- [x] The Basic Table schema validator accepts `content` with only `title`, `notes`, `buckets`, and `blocks`, validates note/block/row/column ids, refs, supported styles, existing grid structure, modifier-list structure, and additive/multiplicative bucket declarations.
- [x] Validator accepts additive buckets with literal integer amounts or manual markers, and multiplicative buckets with positive rational factors; it rejects wrong bucket types, missing buckets, conflicting or incomplete contribution fields, non-integer amounts, invalid factors, unknown bucket ids, duplicate ids, unknown keys at any level, and legacy context/picker/choice/quantity fields.
- [x] Invalid table schemas fail the import with clear schema error reporting and roll back the whole import.
- [x] YAML table sources, the YAML compiler, the compile command, production-guard coverage for that command, and documentation/tests referencing them are removed.
- [x] Local Ambush and IFT table files are valid Basic Table JSON, with Ambush using an additive DRM bucket and IFT using additive DRM and multiplicative FP buckets.
- [x] Automated import/validator tests use temporary fixture folders and cover valid import, sorted one-row-per-file behavior, duplicate slugs, invalid schemas, error reporting, and rollback.
