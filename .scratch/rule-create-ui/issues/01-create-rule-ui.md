# 01: Add Create Rule dialog, entry points, and mutation seam

**What to build:** Let Draft editors create a Rule from the UI through the existing create endpoint, with child and root entry points and immediate content/tree update.

**Blocked by:** None

**Status:** resolved

- [x] Add `createRule` support to `frontend/src/lib/contentMutations.ts` (POST helper in deps, mutation method posting to `/systems/{system}/modules/{module}/rules`), `contentStore.createRule`, and append helpers for loaded/saved Draft rules (mirror live only while Draft is displayed).
- [x] Add a Create Rule dialog reusing the edit-dialog form lifecycle and `ParentPicker`/`RuleSearchInput` with fields number, title, content, parent; compute `sort_order` as max sibling `sort_order` + 1 (or 0) for the chosen parent; handle validation errors/discard/read-only gates.
- [x] Add editor-only entry points: "Add rule" on the rule detail header (defaults parent to current rule) and a root-level create action in the rule tree/module surface (parent null). On success close the dialog and open/select the created rule.
- [x] Add tests for payload/sort_order, live vs saved copy updates, gating, field validation, discard, and both entry points; update existing dialog/test stubs and frontend docs.
- [x] Run `bun run type-check`, `bun run lint`, and Vitest unit suite.

## Comments

Resolved: added `buildRuleCreateRequest`, `ContentMutationDeps.post`, `createRule` mutation/payload handling to POST `/systems/{system}/modules/{module}/rules` with canonical newline normalization, read-only/Draft guards, and `appendRule` mirroring to the saved Draft copy and live loaded content only while Draft is displayed; added `contentStore.createRule`. Added `CreateRuleDialog` on the shared content edit-dialog lifecycle with number/title/Markdown content/parent fields, default parent, sibling `sort_order` computation, error/discard/read-only handling, and `created` event. Added editor-only `Add rule` on the rule detail header (child default) and root-level `Add root rule` actions in the per-module and flat trees, selecting the created Rule on success. Tests and frontend docs updated. Frontend type-check, lint, and full Vitest (133 files / 1868 tests) passed; no PHP changes.
