# Sequence of Play format simplification — spec

Status: ready-for-agent
Type: spec
Date: 2026-12-15
Source: design grilling on the Sequence of Play content contract, the shared viewer, and the generated ASL Advanced Sequence of Play data

## Problem Statement

The Sequence of Play contract was shaped around the ASL Advanced Sequence of Play and is heavier than a generic Sequence of Play needs. Every line is wrapped in an object whose only field is a node array, phases always require a `parts` layer, phases and parts require identifiers that only exist for viewer bookkeeping, and every node encodes its kind implicitly through the key that happens to be present. A small System's Sequence of Play should be able to be a title and phases of steps of lines without inheriting ASL-only layers or fields.

The representation of rule links is also inconsistent. Some rule references are parsed out of literal text tokens, while shared terms carry structured references, so punctuation and visibility rules are split between the viewer's parser and the content tree. The same punctuation problem shows up in labels and list-like prose: a label followed by a rule reference can have a colon or comma depending on legacy wording, and conditional list entries carry their separators as literal text, which leaves stray punctuation when a topic is hidden.

The ASL converter and its generated content are the main source of these shapes, but the viewer and format are shared by every System. Moving the ASL viewer into ASL would duplicate the shared Sequence of Play surface and is not the answer. The format should be simplified and made self-describing while one viewer continues to render both a minimal generic Sequence of Play and the full ASL content.

## Solution

Keep one shared Sequence of Play viewer and simplify the content contract into a small, explicit, data-driven format.

A line becomes an array of inline nodes instead of an object wrapping an array of nodes. Every node carries an explicit `type` discriminant. Plain text is literal prose; rule links are structured nodes; a shared term with multiple independently conditioned references is a structured link group; lists select a named delimiter style whose punctuation lives in code constants; conditional fragments are explicit groups or tagged nodes. Phases may go straight to steps or keep the optional parts layer, phase and part slugs disappear, and step numbers, topic refs, and other rich fields become optional.

All rule links are extracted from text. The converter emits structured rule references and shared link groups, removes the text token syntax from generated content, normalizes label punctuation such as a colon before a rule reference to the standard comma separator, and converts genuine parenthesized lists into lists with the parenthesis delimiter. Prose parentheses, ordinary prose punctuation, and sentence-ending full stops stay literal. The viewer never infers punctuation from English grammar; it only emits punctuation declared by structured lists and link groups or owned by conditional content.

The shared viewer keeps its existing surface, filtering, search, persistence, and nested-list presentation behaviour. The ASL converter and generated ASL content move to the simplified contract.

## User Stories

1. As a maintainer of another System, I want to write a Sequence of Play with only a title, phases, steps, and lines, so that I do not have to invent parts, slugs, topics, or rule references.
2. As a maintainer of another System, I want a step to omit a rule number, so that ordinary sequence steps do not need fake rule numbers.
3. As a maintainer of another System, I want phases to use steps directly without a parts layer, so that a simple Sequence of Play stays shallow.
4. As a maintainer of another System, I want phases to keep an optional parts layer, so that a sequence with grouped steps can still express its structure.
5. As a maintainer, I want a phase to have either steps or parts, so that there is one clear shape for each phase.
6. As a maintainer, I want `intro`, `pre_game`, and phase descriptions to be optional, so that a minimal Sequence of Play can omit them.
7. As a maintainer, I want phase and part slugs removed, so that content does not carry bookkeeping identifiers that only the viewer uses.
8. As a maintainer, I want topic slugs kept, so that topic conditions and persisted hidden-topic preferences continue to have stable identifiers.
9. As a maintainer, I want every node to declare its `type`, so that the content is self-describing and validation does not depend on guessing which key a node happens to have.
10. As a maintainer, I want a line to be an array of nodes without an extra wrapper object, so that the stored JSON has no redundant layer.
11. As a reader, I want each sentence still rendered as one block line, so that the Sequence of Play stays scannable.
12. As a reader, I want conditional fragments in a line to hide their own punctuation, so that filtering never leaves orphaned commas, parentheses, or periods.
13. As a reader, I want sentence-ending punctuation preserved as written, so that the viewer does not add or duplicate full stops.
14. As a reader, I want a line that has no visible fragments after filtering to disappear, so that empty containers do not clutter the Sequence of Play.
15. As a reader, I want a phase with direct steps to filter and display like a phase with parts, so that the simpler format does not change reading behaviour.
16. As a reader, I want a step without a number to render without an empty number column, so that generic steps look clean.
17. As a reader, I want all rule links to render through the existing Module-aware rule link seam, so that clicking a rule reference opens the same rule popup everywhere.
18. As a reader, I want a single rule link to be a structured reference in the content, so that rendering and future display options do not depend on parsing literal text.
19. As a reader, I want a shared term such as “LC” rendered once with only its visible rule references, so that independently filtered references never duplicate or lose the term.
20. As a reader, I want shared link separators inserted only between visible references, so that hiding a topic never leaves stray commas.
21. As a reader, I want a link group label hidden when all of its references are hidden, so that no dangling label or separator remains.
22. As a reader, I want an opening-parenthesis shared term to render correctly, so that labels with literal punctuation before their first reference do not get an unwanted comma.
23. As a reader, I want labels such as “Offboard” followed by a rule reference to use the standard comma separator, so that the legacy colon wording does not survive as a one-off inconsistency.
24. As a reader, I want nested lists rendered with braces, brackets, parentheses, or no delimiters according to the list's declared style, so that each list reads like its source.
25. As a reader, I want list delimiter punctuation controlled in one place in code, so that the representation of brace, bracket, parenthesis, and delimiterless lists can be changed later without rewriting every list.
26. As a reader, I want separator-only lists to render entries with semicolons between visible entries only, so that conditional parenthetical lists do not leave stray semicolons.
27. As a reader, I want genuine parenthesized lists converted to list nodes, so that entries and links inside them participate in topic filtering like other lists.
28. As a reader, I want ordinary prose parentheses such as plural markers and explanatory asides to remain literal text, so that prose is not misread as structure.
29. As a reader, I want all four list delimiter styles to be selectable per list, so that a document can contain mixed delimiter styles including nested different delimiters.
30. As a reader, I want nested lists in inline or popup mode to keep working with the new list shape, so that the existing presentation preference still applies.
31. As a reader, I want lists whose visible items all disappear to hide their delimiters and separators too, so that no empty braces or stray punctuation remain.
32. As a reader, I want tagged text, groups, rule links, link groups, and lists to respect the same topic condition semantics, so that filtering behaves consistently across node types.
33. As a reader, I want a topic reference that is a real rule number to open as a rule link from the settings popover, so that topic references behave like other rule references.
34. As a reader, I want the Introduction and Pre-game topics to remain filterable without fake rule references, so that hiding those sections still works without meaningless `Intro` and `Pre` values.
35. As an ASL reader, I want the Advanced Sequence of Play regenerated in the simplified contract with the same PDF wording and topic filtering, so that simplifying the format does not change what I read.
36. As an ASL reader, I want phase markers, step actor badges, intro, pre-game indentation, phase descriptions, and the title to keep working, so that ASL presentation is preserved while ASL-specific fields stay optional metadata in the shared contract.
37. As an ASL reader, I want rule citations that resolve in rules data to become structured rule links, so that every resolvable citation is clickable.
38. As an ASL maintainer, I want citations with no matching rules data to stay literal text and be reported by validation, so that the viewer does not show disabled links.
39. As an ASL maintainer, I want the PDF-only DYO indentation sentence reviewed and made unconditional, so that the remaining intentional TODO marker is cleared.
40. As a maintainer, I want the converter to normalize label punctuation such as the `Offboard:` colon to the standard comma, so that punctuation is consistent across the generated ASL content.
41. As a maintainer, I want the converter to keep prose punctuation in text, so that the format stays structure-driven rather than becoming an English grammar engine.
42. As a maintainer, I want the viewer to contain no ASL-specific branches, so that every System keeps using the same shared Sequence of Play viewer.
43. As a maintainer, I want membership preferences and the two-state topic filter UI unchanged, so that this format change does not alter saved preferences or the surface behaviour.
44. As a maintainer, I want the converter validation gate to report topic existence, rule-link resolution, delimiter validity, structure validity, stale text tokens, and TODO markers, so that schema mistakes are caught before import.
45. As a maintainer, I want tests to use portable representative fixtures rather than workspace-only ASL data, so that CI does not depend on ignored data files.
46. As a maintainer, I want the existing surface tests to keep passing, so that the simplified contract does not regress the toolbar, panel, session state, search, or save/reset behaviour.

## Implementation Decisions

### Shared viewer and format scope

- There is one shared Sequence of Play viewer for every System. The viewer is not moved into ASL and no second ASL viewer is added.
- The contract remains a superset: rich features are optional and data-driven, and a System without topics, nested lists, conditions, parts, or links gets a simpler document without viewer branches.
- The backend stores and imports Sequence of Play game data without validating its internal shape; no backend contract change is required. Membership preferences (`ignored_tags` hidden topics and `sop_nested_lists`) are unchanged.

### Content contract

Every inline node has an explicit `type` discriminant. Lines are arrays of inline nodes without a wrapper object; list items use the same line type. Conditions keep the existing semantics: omitted means always visible, a string is one tag, an array is AND, `{ any: [...] }` is OR, unknown tags are visible, and `TODO` is an intentional review marker that stays visible.

Decision-rich contract shape:

```ts
export type SopCondition = string | SopCondition[] | { any: SopCondition[] }

/** One sentence line = array of inline nodes. */
export type SopLine = SopNode[]

export type SopNode =
  | SopTextNode
  | SopGroupNode
  | SopRuleNode
  | SopLinksNode
  | SopListNode

export interface SopTextNode {
  type: 'text'
  content: string
  tags?: SopCondition
}

export interface SopGroupNode {
  type: 'group'
  nodes: SopNode[]
  tags?: SopCondition
}

export interface SopRuleNode {
  type: 'rule'
  ref: string
  tags?: SopCondition
}

export interface SopRuleRef {
  ref: string
  tags?: SopCondition
}

export interface SopLinksNode {
  type: 'links'
  label?: string
  labelSeparator?: string   // default: separator
  separator?: string        // default: ', '
  refs: SopRuleRef[]
  tags?: SopCondition
}

export type SopListDelimiter = 'brace' | 'bracket' | 'parenthesis' | 'none'

export interface SopListNode {
  type: 'list'
  delimiter: SopListDelimiter
  items: SopLine[]
  tags?: SopCondition
}

export interface SopTopic {
  slug: string
  label: string
  ref?: string
}

export interface SopTopicGroup extends SopTopic {
  topics: SopTopic[]
}

export interface SopPreGameItem {
  indent?: number
  lines: SopLine[]
}

export interface SopPreGame {
  label: string
  tags?: SopCondition
  description?: SopLine[]
  items?: SopPreGameItem[]
}

export interface SopMarker {
  text: string
  tags?: SopCondition
}

export interface SopStep {
  number?: string
  actor?: string | null
  lines: SopLine[]
}

export interface SopPart {
  label: string
  steps: SopStep[]
}

export interface SopPhase {
  label: string
  marker?: SopMarker
  description?: SopLine[]
  steps?: SopStep[]
  parts?: SopPart[]
}

export interface SopDocument {
  title: string
  presentation?: { nestedLists?: SopNestedListMode }
  topics?: { groups: SopTopicGroup[] }
  intro?: SopLine[]
  pre_game?: SopPreGame
  phases: SopPhase[]
}
```

Contract rules:

- `type` is explicit on every node; structural key discrimination is removed.
- `tags` is optional on every node kind.
- A phase has exactly one of `steps` or `parts`, never both.
- `slug` is removed from phases and parts. The viewer derives internal section keys from source position or another internal key; phase and part slugs are not content. Topic group and topic slugs remain because conditions and persisted hidden-topic preferences reference them.
- `number` is optional on a step; when absent the viewer omits the number display.
- `actor`, `marker`, `description`, `intro`, `pre_game`, `topics`, `presentation`, and topic `ref` remain optional.
- `pre_game` keeps its existing shape (label, tags, description, indented items).
- Topic `ref` is optional. `Intro` and `Pre` topic refs are removed while those filter topics remain. Remaining topic refs are validated as real rule references and rendered as rule links in the settings popover.
- Step `number` replaces the old step `ref`; rule references continue to use `ref` (single rule node `ref`, link refs `{ ref, tags? }`, topic `ref`).
- `intro`, `pre_game`, and phase descriptions are `SopLine[]`; phase steps and parts retain the shapes above.

### Rule links, text, and punctuation

- All rule links are structured nodes. Literal `{{L:...}}` token syntax is removed from generated content; text nodes contain literal prose only.
- Plain text is literal prose and keeps its punctuation. A single rule reference is a `rule` node. A shared term or label followed by multiple independently conditioned references is a `links` node.
- A `links` node renders its label only when at least one reference is visible. Visible references are joined with `separator` (default `, `). `labelSeparator` joins the label to the first visible reference and defaults to `separator` when omitted; it may be an empty string when the label already ends with literal punctuation such as an opening parenthesis.
- Link extraction splits text only at structured boundaries: rule links, link groups, lists, and conditional groups. Literal punctuation adjacent to a link stays in the surrounding text node or label; it is not tokenized character by character.
- Punctuation is never inferred from English grammar. The viewer emits only punctuation declared by structure: list delimiters and separators, and link group separators. Sentence-ending punctuation stays explicit in text; there is no auto-appended full stop.
- Conditional content owns its punctuation: punctuation that must disappear with a hidden fragment lives in that fragment's text, group, or tagged node.
- Genuine parenthesized lists whose entries contain independently conditional or link-bearing items use `delimiter: 'parenthesis'`. Prose parentheses and bracketed remarks that are not lists stay literal text.
- Label punctuation is normalized during conversion where legacy wording is inconsistent with the standard separator, such as `Offboard: A.2.5.1` becoming a label `Offboard` plus comma-separated rule reference.

### Lists and delimiters

- List punctuation lives in code constants, not in JSON. The JSON selects a style with `delimiter`:

  - `brace`: ` {` / `}` around the list
  - `bracket`: ` [` / `]` around the list
  - `parenthesis`: ` (` / `)` around the list
  - `none`: no delimiters
  - separator: `; ` between visible items
- `delimiter` is explicit on every list node; no omitted default.
- Delimiters and separators are rendered only when the list has visible items. Hidden items do not leave separators behind.
- The separator-only style (`none`) covers parenthesized or running semicolon-separated sequences whose surrounding parentheses belong to the sentence; genuine parenthesized lists use the parenthesis style when the parentheses delimit the list itself.
- Existing inline/popup nested-list presentation applies to the new list shape. Content with no lists still renders without presentation settings.

### Conversion and generated ASL content

- The ignored ASL converter is updated to emit the simplified contract and regenerates the ASL Sequence of Play content.
- Converter work includes: converting embedded rule tokens to structured `rule` nodes; converting shared term nodes to `links` nodes with label/separator defaults; converting brace, bracket, and genuine parenthesized lists to `list` nodes with explicit delimiter styles (including separator-only lists for conditional running sequences); removing phase and part slugs; renaming step references to `number`; removing `Intro` and `Pre` topic refs while keeping the topics; normalizing label punctuation such as the `Offboard:` colon to a comma; and clearing the reviewed PDF-only DYO indentation sentence's TODO because it needs no topic condition of its own.
- Resolvable ASL citations become structured rule links. Citations without matching rules data remain literal text and are reported by validation rather than emitted as disabled links.
- The converter validator checks the new contract: node type validity, delimiter selection, structure rules (including exactly one of phase steps/parts), topic existence, rule-link resolution, absence of stale text token syntax, and remaining TODO markers.
- The generated ASL content keeps the same authoritative PDF wording, topic filtering, actor badges, markers, intro/pre-game content, phase descriptions, indentation, and nested-list content behaviour.
- The converter remains a local data-generation and validation gate, not a runtime or CI dependency. ASL data remains outside tracked CI fixtures.

### Viewer changes

- The viewer and pure content helpers operate on the new contract: explicit node dispatch, line arrays, optional phase steps/parts normalization, optional step numbers, `rule` and `links` rendering through the existing Module-aware rule link seam, and list delimiters/separators from code constants.
- Phase expansion keys use an internal key derived by the viewer/content helper rather than a content slug. Search auto-expansion, collapse state, and filtering preserve phase identity.
- Hidden-topic visibility, empty-node/line/step/part/phase removal, search across nested lists, inline/popup nested lists, settings save/reset, and the responsive surface are preserved.
- Topic refs displayed in settings use the same rule link rendering seam when present.

## Testing Decisions

Good tests exercise observable behaviour through existing seams with portable representative fixtures. They do not assert internal store state, workspace-only ASL data, or implementation details beyond the content contract. Tests should render the viewer or call pure content helpers and assert what a reader sees and can interact with.

### Seams

1. **SOP viewer/content seam (primary)**: existing Sequence of Play content and viewer tests with portable fixtures. Cover the simplified contract: explicit node types, line arrays, `text`/`group`/`rule`/`links`/`list` rendering, link group label/separator defaults and overrides, hidden reference/label behaviour, list delimiter styles and separator placement, separator-only parenthesized lists, phase-level `steps` and `parts`, optional step numbers, optional descriptions/intro/pre-game, search/filtering visibility, punctuation ownership, and empty container removal.
2. **SOP surface regression seam**: existing Sequence of Play surface tests confirm the shared surface, session state, topic settings, save/reset, nested-list preference, and no-topic/no-list content still behave with the updated contract types and fixtures.
3. **ASL converter validation gate**: the existing ignored converter/validator validates the regenerated ASL content against the authoritative PDF, legacy topic taxonomy, rules data, and the simplified contract. This is a data-quality gate, not a CI test; CI continues to use portable fixtures.

No new backend seam is required. Backend feature tests remain relevant only as regression protection for unchanged SOP import and membership contracts.

### Verification

Frontend verification includes the full unit suite, type check, and lint. Backend verification is unchanged unless implementation touches PHP; if PHP changes are needed, the full required backend suite still applies.

## Out of Scope

- Moving the Sequence of Play viewer into ASL or maintaining two viewers.
- Redesigning the Sequence of Play surface, toolbar entry, responsive modal/panel, pinning, or resize behaviour.
- Changing membership preferences, hidden-topic persistence, or nested-list preference save/reset semantics.
- Proofreading redesign or game-data proofreading support.
- Global search changes.
- Arbitrary recursive grammar abstraction, automatic punctuation inference, or auto-appended sentence full stops.
- Adding or repairing missing ASL rules chapters to resolve citations that currently lack rules data; those citations remain literal text and are reported by validation.
- Scenarios, Save games, Tool init/save hooks, or a central configuration modal.

## Further Notes

- The older resolved spec and tickets in `.scratch/sop-viewer/` describe the previous contract and remain historical context; this spec covers the follow-up simplification.
- The current branch is `dev`. Implementation should be committed as atomic follow-up work on this branch, not `main`.
- The contract shape above was settled during design grilling and is decision-rich; exact helper/component function names may follow existing module style during implementation.
