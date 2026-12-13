# 14: Root TOC projection

**What to build:** The TOC row is written once, and the root Rules come from one projection. The accessor functions drilled through three components disappear.

**Why:** The row markup exists in three places, and the left panel and header are told to build root Rules even though the tree projection already computes them.

**Blocked by:** 03: One source truth.

**Status:** resolved

## Approach

- `frontend/src/lib/ruleTree.ts` grows a fourth projection on the existing `RuleTree`:
  `rootRulesByModule: Map<string, Rule[]>` — each Module's `parent_id === null` Rules in
  `sort_order`, built while `buildRuleTree()` already walks the per-Module roots for
  `flattenedRulesByModule`. This is the only root filter left in production code.
- `frontend/src/stores/content.ts`:
  - `rootRulesFor(moduleId): Rule[]` reads `rootRulesByModule` (empty array when a Module has no
    loaded roots).
  - `flatRootRules` is derived from the same projection:
    `activeModules.flatMap((m) => rootRulesFor(m.id))`. Module order (core first, then non-core
    by `sort_order`) and in-Module `sort_order` are unchanged.
  - `flatRootRules` moves down beside the other `ruleTree` projections; it no longer filters
    `rulesByModule` itself.
- New row component `frontend/src/components/systems/RuleTocRow.vue`:
  - Props: `rule: Rule`, `showVersionBadge?: boolean` (default `false`).
  - Emits: `select: [rule: Rule]`.
  - Renders the existing number span, title span with `RuleContent`, and — only when
    `showVersionBadge` — the trailing `VersionStatusBadge` and the `flex-1 min-w-0` title class.
    Button classes, spacing, and click target are unchanged.
- Call sites:
  - `SystemView.vue` flat TOC: `v-for="rule in contentStore.flatRootRules"` through the row with
    `show-version-badge`; grouped TOC: module header plus `contentStore.rootRulesFor(mod.id)`
    rows without the badge.
  - `LeftPanelContent.vue` grouped tree: `contentStore.rootRulesFor(mod.id)`; flat tree keeps
    `contentStore.flatRootRules`.
  - `RuleTocView.vue`: the in-rule child TOC renders through the same row (no badge).
- Prop-chain removal: `buildTopLevelRules` and its redundant twin `getModuleRules` are deleted
  from `SystemView`, `SystemHeader`, and `LeftPanelContent`. `LeftPanelContent` already reads the
  content store directly, so the header no longer forwards anything but the existing
  selection/expansion/emit contract.
- Unused depth prop: `RuleDetailChildren.tocDepth` is declared and forwarded but never read
  (`depth` is read by `headingTag`/`headingClass`). Remove `tocDepth` from the props, the
  recursion, `RuleDetailView`, and the specs that pass it. `RuleDetailView`'s own `tocDepth`
  computed stays because it gates TOC vs full view.

## Acceptance

- [x] One projection supplies each Module's root Rules from the existing tree.
- [x] One row component renders both the flat global-number TOC and the grouped TOC.
- [x] The three-hop prop chain for root Rules is gone.
- [x] The unused depth prop on Rule detail children is removed.
- [x] TOC tests assert the rendered rows for both system shapes.
- [x] TOC layout and ordering are unchanged.

## Comments

- `RuleTree.rootRulesByModule` is the one root projection: `buildRuleTree()` computes each
  Module's roots once and reuses the same array for the depth-first flatten. `contentStore`
  exposes `rootRulesFor(moduleId)` and derives `flatRootRules` from it; no production code filters
  `parent_id === null` for a TOC or tree any more.
- `RuleTocRow` is the one TOC row. `SystemView` uses it for both shapes (flat passes
  `show-version-badge`), `RuleTocView` uses it for the in-rule child TOC, and the button/spacing/
  title classes are the previous markup. The badge remains only on flat rows and left-panel module
  headers.
- Removed props: `buildTopLevelRules` and `getModuleRules` from `SystemView` → `SystemHeader` →
  `LeftPanelContent`. `SystemHeader` no longer forwards rule builders; `LeftPanelContent` reads
  `contentStore.rootRulesFor` (grouped) and `flatRootRules` (flat) directly.
- Unused depth prop: `RuleDetailChildren.tocDepth` was declared and forwarded to itself but never
  read; `depth` is read by `headingTag()`/`headingClass()` and stays. `tocDepth` is removed from
  the component, its recursion, `RuleDetailView`, and the three specs that passed it.
  `RuleDetailView`'s own `tocDepth` computed still gates TOC vs full view.
- Pinned before refactoring: `SystemView root TOC` asserts both shapes' rendered row numbers and
  order (core roots by `sort_order`, then the selected Module), the grouped headings, badge
  presence on every flat row and absence on grouped rows, and the real-shell grouped tree nodes.
  `RuleTocRow` and `RuleTocView` specs pin the row contract and the in-rule child TOC. The
  projection is pinned in `ruleTree.spec.ts` and `content.spec.ts`.
- Deletion test: deleting `rootRulesByModule`/`rootRulesFor` forces `SystemView` and
  `LeftPanelContent` to re-filter and re-sort `rulesByModule`; deleting `RuleTocRow` forces all
  three surfaces to re-own the number/title/badge markup.
- Docs updated: `docs/reference/frontend/stores.md` and `ui-shell.md`.
- Checks: `bunx vitest --run` (946 passed), `bun run type-check`, `bun run lint`.
