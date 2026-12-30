# Content Markup Cleanup

Status: tentative
Type: spec
Date: 2026-12-30
Source: Cleanup audit grilling session (Q12/Q13/Q15/Q17); owner direction on non-HTML markup.

> **Tentative.** This captures the current direction and is expected to be expanded/grilled before implementation. It has no implementation tickets yet.

## Problem Statement

Stored content still carries HTML-style markup from the original ASL/BCS extraction:

- Example blocks exist as both `<ex>…</ex>` (legacy) and `[ex]…[/ex]`, with code paths for both.
- Rule and unit-note prose contains many `<br>` line breaks, plus `<i>`/`<b>` emphasis tags and other HTML tags such as `<sup>`, `<u>`, and `<sub>`.
- The frontend tolerates these legacy tags in multiple places: `renderContent.ts` handles `<ex>`, `[ex]`, and `<br>`; `tools/tank/lib/units.ts` converts `<br>`, `<b>`, and `<i>` in unit-note prose; docs describe legacy `<br>`/`<ex>` behavior.

We are pre-production and do not keep backwards compatibility. The owner wants one canonical, non-HTML content markup, no HTML/newline tolerance code, and clean content data.

## Solution

Standardize stored content on a small canonical markup:

1. **Example blocks use `[example]…[/example]` only.** Remove both `<ex>…</ex>` and `[ex]…[/ex]` recognition/code paths. `collapse_examples` System config continues to control whether examples render collapsed.
2. **Line breaks are canonical Markdown newlines (`\n`).** Convert every `<br>` variant (including malformed stray closing tags) to `\n`. Remove `<br>` handling from renderer/plain-text/unit-note preparation and docs. Only outgoing CRLF/CR → `\n` normalization remains.
3. **Emphasis uses Markdown underscores.** Convert `<i>…</i>` to `_…_` and `<b>…</b>` to `__…__` across stored content. Remove `<b>`/`<i>` tag conversion from unit-note preparation.
4. **Other HTML tags are left alone for now.** `<sup>`, `<u>`, `<sub>`, etc. stay in the data for a later manual grep/cleanup pass. Existing `<sup>` handling in unit-note preparation stays until that pass.

No bulk migration code is kept in the application. Converting the local content data is a one-off authoring operation.

## Captured Decisions

- **Canonical example syntax:** `[example]…[/example]`, chosen over keeping `[ex]` or using attribute-bearing syntax like `[color:name]`. No attributes are needed; example collapse remains System-config driven.
- **Example block behavior:** Preserve the current `[ex]` block semantics (examples may contain lists/tables/inline tokens and render as block content). The existing `EX:` label/example-block presentation stays unless revisited during grilling.
- **No `<ex>`/`[ex]` compatibility:** Remove both old forms from the renderer and all code/tests/docs rather than translating them at read time.
- **All `<br>` code removed:** Convert all stored `<br>` variants to `\n`; remove `<br>` conversion/plain-text handling from `renderContent.ts`, `tools/tank/lib/units.ts` (`stripHtml`/`prepareAslRuleContent`), and related docs/comments. Keep CRLF/CR → `\n` normalization for outgoing Rule writes; that is line-ending normalization, not `<br>` handling.
- **`<i>`/`<b>` → `_`/`__`:** Owner prefers underscore emphasis. Convert stored `<i>`/`<b>` tags to Markdown underscores and remove `<b>`/`<i>` conversion from unit-note preparation. Raw HTML remains escaped by the strict Markdown renderer (`html: false`).
- **Leave other tags for manual cleanup:** Keep `<sup>`, `<u>`, `<sub>`, etc. in data; do not implement a generic HTML-tag cleanup in this spec. Keep existing `<sup>` conversion in unit-note preparation for now; the owner will grep remaining tags manually.
- **Data scope:** Convert all local content data under `backend/data/asl`, `backend/data/bcs`, and `backend/data/zoc-bond` (rules, index/index entries, unit/vehicle/ordnance data, sidecar/report data where applicable), plus tracked frontend fixtures containing stored prose (notably `frontend/src/__tests__/fixtures/asl-normalized-units.json`). Known ASL files with markup include `asl_rules*.json`, `asl_index.json`, `asl_vehicles.json`, `asl_ordnance.json`, and `unit_schema_report.json`; inspect all three Systems' JSON data rather than assuming only rules need conversion.
- **Ignored local scripts:** Local ignored extraction/normalization scripts that parse or reintroduce old tags (for example `backend/data/asl/scripts/extract_rule_images.py` for `<ex>` blocks and `normalize_asl_units.py` for `<br>`) should be updated or noted so re-running them does not revive old markup. They are not committed repo code.
- **One-off conversion, not committed migration code:** Do not commit a migration script or runtime conversion layer. Do not delete ignored source data or backups as part of the conversion.
- **Malformed input:** Local data includes edge cases (unclosed `<b>` tags in some rule/vehicle files, stray `</br>` in a rules file). The one-off conversion must preserve text and handle these safely, with manual verification/grepping of results.
- **No removed-feature absence tests:** Do not add tests asserting that `<ex>`/`<br>`/`<i>`/`<b>` remain unsupported. Test positive canonical behavior only and update existing tests/docs to the new markup.

## Code And Documentation Touchpoints

- `frontend/src/lib/renderContent.ts`: `[example]` extraction, removal of `[ex]` and `<ex>` branches, removal of `<br>` handling in plain-text stripping, comment/doc updates.
- `frontend/src/lib/contentText.ts`: comments/docs about legacy `<br>` (keep CRLF/CR normalization behavior).
- `frontend/src/tools/tank/lib/units.ts`: `stripHtml`/`prepareAslRuleContent` removal of `<br>`, `<b>`, `<i>` conversion; keep `<sup>` handling for now.
- Tests/fixtures touching stored markup (`renderContent`, `ruleContent`, `EditRuleDialog`, content/cache specs, `aslUnits`, `tankReference`, shared fixtures, etc.).
- Reference docs: `docs/reference/backend.md`, `docs/reference/frontend.md`, `docs/reference/frontend/{flows,stores,ui-shell,asl-unit-schema,asl-tank-tool}.md` where they describe `<br>`, `<ex>`, `[ex]`, `<b>`, `<i>`, or unit-note markup.

## Testing Decisions

- Assert positive canonical rendering: `[example]…[/example]` renders example blocks (expanded and collapsed via `collapse_examples`), including block content/tokens; Markdown newlines render line breaks; `_italic_`/`__bold__` render emphasis in rule/index/unit prose; raw HTML stays escaped.
- Update unit-note preparation tests to prove canonical newline/underscore prose passes through unchanged; keep `<sup>` behavior tests.
- Convert tracked fixtures and inline test content to canonical markup; remove tests whose only purpose was old markup form handling. Do not add absence-only tests for removed forms.
- Verify by grep that converted scope data has no remaining `<ex>`, `<br>`, `<i>`, or `<b>` tags (other than intentionally untouched tag families); inspect counts/key cases manually.
- Verification commands: frontend type-check, lint, Vitest unit suite; backend full `composer test` only if backend code changes (likely docs/data only); run local import/compile commands if data conversion affects local imports.

## Out of Scope

- Removing/handling the remaining tag families (`<sup>`, `<u>`, `<sub>`, etc.) or designing a replacement for `<sup>`.
- New markup tokens, color syntax changes, directives, or sanitizer/rendering architecture changes.
- Backend schema changes, proofreading UI, or content authoring UI.
- Committing local data conversions, backups, or scripts.
- Data-preservation/backwards-compatibility paths or removed-feature absence tests.

## Open Questions To Expand Later

- Keep the `EX:` example label as-is, or rename it now that syntax is `[example]`? (Current direction: keep unless owner changes it.)
- How to handle malformed/unclosed `<i>`/`<b>` occurrences found during conversion: fix manually in local data vs script best-effort conversion; verify converted underscore emphasis renders correctly in edge cases (punctuation/intraword boundaries).
- Whether to update ignored extraction/normalization scripts in place and whether to keep any one-off conversion helper outside the repo for reproducibility.
- Whether `unit_schema_report.json` and other generated report artifacts are converted directly, regenerated from updated scripts, or left as historical reports.
