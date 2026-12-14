# 01: Generic SOP format and viewer content

**What to build:** A System-agnostic Sequence of Play content contract and viewer component that renders portable fixtures correctly: one sentence per line, conditional spans that own their punctuation, shared-term rule references, nested lists in inline or popup mode, actor badges, markers, search, collapsible content, and content without topics. The component is not wired into the app yet.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] The content contract supports a display title, presentation defaults, topic groups with leaf groups, optional intro lines, an optional pre-game section, and phases with parts and steps.
- [x] The line/node contract supports plain text, tagged spans with nested nodes, shared-term rule references with independently conditioned references, and nested lists with optional prefix/suffix.
- [x] Conditions support one tag, all-must-pass lists, any-must-pass groups, omitted always-visible content, and unknown tags including TODO as visible.
- [x] Each original sentence renders as its own line.
- [x] Hiding a conditional span removes everything it owns, including punctuation; no orphaned parentheses, commas, or periods remain.
- [x] A line disappears when all of its visible content is hidden; empty steps, parts, and phases also disappear.
- [x] A shared term remains visible when at least one of its rule references is visible, and only visible references are joined beneath that term.
- [x] Nested lists render inline by default with rulebook punctuation, or as a compact popup trigger when popup mode is requested.
- [x] A nested list disappears completely — braces, trigger, and prefix/suffix — when all of its items are hidden.
- [x] A popup nested list shows only visibly allowed items and never opens empty.
- [x] Rule links render through the existing Module-aware rule rendering seam using the owning SOP Module context.
- [x] Actor badges and phase markers are ordinary content metadata; the viewer contains no ASL-specific branches.
- [x] Intro, pre-game, and phases are collapsible with pre-game and phases collapsed by default.
- [x] Search filters only visible content, includes nested-list item text, and auto-expands matching phases.
- [x] Content without topics and content without nested lists render normally.
- [x] Tests use portable representative fixtures rather than workspace ASL data and cover the above behaviour through the viewer component seam.
- [x] The old placeholder and full-page SOP route remain untouched by this ticket.

## Comments

- Approved spec: `.scratch/sop-viewer/spec.md`.
- Resolved. Added `frontend/src/types/sop.ts` (contract), `frontend/src/lib/sopContent.ts` (pure condition/visibility/search helpers), `frontend/src/components/game-data/SequenceOfPlay.vue` (viewer), and `frontend/src/components/game-data/SopNodes.vue` (recursive node renderer). Tests: `sop-content.spec.ts` (20) and `sequence-of-play.spec.ts` (21), all with portable fixtures.
- Intro renders expanded and is search-filtered; pre-game and phases are collapsible and collapsed by default, matching the spec's viewer-behaviours list. Actor labels are an opaque string, so the contract carries no ASL alphabet.
- Session-retained search/expansion state and the membership Save/Reset adapter are intentionally left to tickets 05 and 06; the viewer already consumes a serializable `SopPreferenceState`.
