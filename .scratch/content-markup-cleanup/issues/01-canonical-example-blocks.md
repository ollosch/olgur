# 01: Canonical example blocks

**What to build:** Readers see example blocks through `[example]…[/example]` only, with the existing block rendering, collapse behavior, `EX:` label, and escaping semantics. Active local ASL/BCS/ZOC-BOND content data uses the canonical example syntax, and ignored local extraction tooling matches it so re-extraction does not reintroduce the old form.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] `[example]…[/example]` renders expanded and collapsed example blocks, including nested block content and content tokens, using the `EX:` label.
- [x] Backslash-escaped `\[example\]` and unmatched/malformed `[example]` syntax remain literal text.
- [x] Old `<ex>` and `[ex]` handling is removed from the renderer, tests, and reference docs.
- [x] Active local ASL/BCS/ZOC-BOND content data has all `<ex>` blocks converted to `[example]` syntax with no text loss.
- [x] Ignored local rule-image extraction tooling matches `[example]` blocks instead of `<ex>`.
- [x] Tests assert positive canonical example behavior (no absence-only tests for removed forms); frontend type-check, lint, and Vitest pass.

## Comments

Resolved: `[example]…[/example]` is the sole example syntax; old `<ex>`/`[ex]` renderer handling removed; local ASL data and ignored extraction script converted; tests/docs updated. Frontend type-check, lint, and Vitest passed.
