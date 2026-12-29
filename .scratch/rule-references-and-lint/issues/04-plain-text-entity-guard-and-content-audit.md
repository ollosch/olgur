# 04: Guard plain-text numeric entities and audit imported source JSONs

**What to build:** Prevent `plainRuleContentText` from throwing on out-of-range numeric HTML entities by decoding only valid Unicode scalar values and leaving invalid entities literal, and audit/normalize imported source JSON content for numeric/invalid entities.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] `frontend/src/lib/renderContent.ts`: in the `plainRuleContentText` numeric entity decoder, validate code points before `String.fromCodePoint`; decode only valid Unicode scalar values (`0x0..0x10FFFF`, excluding surrogates `0xD800–0xDFFF`, rejecting `NaN`/non-finite/negative parses). Invalid decimal/hex entities remain the original literal entity text; named entities and valid numeric decoding are unchanged.
- [x] Add `frontend/src/__tests__/renderContent.spec.ts` cases for out-of-range decimal/hex (`&#1114112;`, `&#x110000;`), surrogate code points (`&#xD800;`, `&#55296;`), huge digit strings, valid numeric entities, named entities, and a `TablePicker`/closed-label path (`plainRuleContentText`) asserting no throw and literal fallback.
- [x] Audit imported source JSONs under `backend/data/**/*.json` (including ASL rule/index/SOP and other Systems' imported content) for numeric HTML entities and invalid/out-of-range code points; normalize valid numeric entities to literal characters where safe and correct invalid/out-of-range entities to the intended literal text, recording ambiguous cases for proofreading rather than inventing content. Do not change runtime import/migration behavior or touch unrelated manifests/backups.
- [x] Record the audit result (scanned files, findings, fixes/remaining proofreading notes) in the ticket/commit notes; do not add any new Markdown entity feature or parser change.
- [x] Verify frontend `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`; if any PHP files/tests change, also run `docker exec olgur-workspace-1 composer test`.

## Completion notes

Audit (2026-12-29): scanned 45 `backend/data/**/*.json` files (28 imported/content files; 17 backups/manifests/work/reports/Counters not edited).

- Numeric entities: 17 × valid `&#x0338;` in non-imported raw backup `backend/data/asl/backups/asl_vehicles.json`; left untouched because raw backups are normalizer inputs and repo convention forbids editing them (`docs/reference/frontend/asl-unit-sidecar.md`); the normalizer already handles/strips it. No numeric entities found in imported source JSONs. `&#!` in `asl_rules_k.json` is literal profanity punctuation, not an entity.
- Malformed named entities normalized in 5 imported source files (18 replacements): `asl_rules.json` 10 (`&frac1/2;`→`½`, `&gt:`/`&ge:`/`&lt:`→`>`/`≥`/`<`, `&gt`→`>`, `&quot`→`"`, `&amp`→`&`, `&Delta`→`Δ`), `asl_rules_p.json` 2 (`&frac12`→`½`, `&ge`→`≥`), `asl_rules_q.json` 1 (`&frac12`→`½`), `asl_ordnance.json` 2 (`&gt`→`>`, `&Delta`→`Δ`), `asl_vehicles.json` 3 (`&quot`→`"` ×2, `&deg`→`°`).
- Remaining proofreading: `asl_rules.json` has `{{A:HIP}}&concealed` (ambiguous intended text; left unchanged) and `HIPof any` in the same sentence; literal `&D`/`&E` in `R&D`/`TO&E` are not entities. Non-imported generated report `to_hit_validation_report.json` still contains `&Delta`/`&dr`; raw backups contain `&dagger`/`&quot`/`&deg`/`&Delta`/`&gt`; all left untouched as non-imported.
- Frontend guard: `decodePlainEntities` validates finite integer code points `0x0..0x10FFFF` excluding surrogates via `decodeNumericEntity`, preserves invalid numeric literals, and keeps named entities unchanged. Added `renderContent.spec.ts` coverage for out-of-range decimal/hex, surrogates, huge digit strings, zero/control code points, valid numeric entities, named entities, and the closed `TablePicker` label path.
