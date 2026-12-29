# 04: Guard plain-text numeric entities and audit imported source JSONs

**What to build:** Prevent `plainRuleContentText` from throwing on out-of-range numeric HTML entities by decoding only valid Unicode scalar values and leaving invalid entities literal, and audit/normalize imported source JSON content for numeric/invalid entities.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `frontend/src/lib/renderContent.ts`: in the `plainRuleContentText` numeric entity decoder, validate code points before `String.fromCodePoint`; decode only valid Unicode scalar values (`0x0..0x10FFFF`, excluding surrogates `0xD800–0xDFFF`, rejecting `NaN`/non-finite/negative parses). Invalid decimal/hex entities remain the original literal entity text; named entities and valid numeric decoding are unchanged.
- [ ] Add `frontend/src/__tests__/renderContent.spec.ts` cases for out-of-range decimal/hex (`&#1114112;`, `&#x110000;`), surrogate code points (`&#xD800;`, `&#55296;`), huge digit strings, valid numeric entities, named entities, and a `TablePicker`/closed-label path (`plainRuleContentText`) asserting no throw and literal fallback.
- [ ] Audit imported source JSONs under `backend/data/**/*.json` (including ASL rule/index/SOP and other Systems' imported content) for numeric HTML entities and invalid/out-of-range code points; normalize valid numeric entities to literal characters where safe and correct invalid/out-of-range entities to the intended literal text, recording ambiguous cases for proofreading rather than inventing content. Do not change runtime import/migration behavior or touch unrelated manifests/backups.
- [ ] Record the audit result (scanned files, findings, fixes/remaining proofreading notes) in the ticket/commit notes; do not add any new Markdown entity feature or parser change.
- [ ] Verify frontend `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`; if any PHP files/tests change, also run `docker exec olgur-workspace-1 composer test`.
