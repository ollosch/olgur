# 02: Canonical newlines and underscore emphasis

**What to build:** Stored content uses canonical Markdown newlines and underscore emphasis instead of HTML `<br>`/`<i>`/`<b>` tags. Readers see the same line breaks and emphasis through normal Markdown rendering, and renderer/unit-note preparation no longer converts or tolerates those HTML tags. Other tag families remain untouched for later manual cleanup.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Active local ASL/BCS/ZOC-BOND content data and tracked fixtures convert every `<br>` variant to `\n` and balanced `<i>/<b>` pairs to `_…_`/`__…__` (nested bold+italic to valid underscore Markdown verified with markdown-it).
- [x] The known malformed/unclosed `<b>` occurrences and markdown emphasis edge cases are manually corrected, and the converted data preserves all surrounding text.
- [x] `<br>` handling is removed from the renderer, plain-text stripping, and unit-note preparation; CRLF/CR → `\n` write normalization remains.
- [x] `<b>` and `<i>` tag conversion is removed from unit-note preparation; `_`/`__` prose renders through normal Markdown; existing `<sup>` handling and all other tag families remain untouched.
- [x] Ignored local unit-normalization tooling emits canonical newlines and underscore emphasis instead of `<br>`/HTML emphasis tags.
- [x] Tests and reference docs reflect canonical newline/emphasis behavior with positive behavioral coverage only; frontend type-check, lint, and Vitest pass.

## Comments

Resolved: local ASL JSON/JSONL content, reports, manifests and the tracked normalized-unit fixture now use canonical `\n` newlines and `_`/`__` emphasis (validated with markdown-it plus text-preservation checks); malformed/unclosed and intraword/boundary cases were corrected manually. Frontend renderer/plain-text/unit-note preparation no longer handles `<br>`/`<b>`/`<i>` (outgoing CRLF/CR normalization and `<sup>` handling remain); ignored `normalize_asl_units.py` emits canonical markup; tests/docs updated. Frontend type-check, lint, and Vitest passed.
