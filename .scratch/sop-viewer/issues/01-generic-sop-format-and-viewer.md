# 01: Generic SOP format and viewer content

**What to build:** A System-agnostic Sequence of Play content contract and viewer component that renders portable fixtures correctly: one sentence per line, conditional spans that own their punctuation, shared-term rule references, nested lists in inline or popup mode, actor badges, markers, search, collapsible content, and content without topics. The component is not wired into the app yet.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The content contract supports a display title, presentation defaults, topic groups with leaf groups, optional intro lines, an optional pre-game section, and phases with parts and steps.
- [ ] The line/node contract supports plain text, tagged spans with nested nodes, shared-term rule references with independently conditioned references, and nested lists with optional prefix/suffix.
- [ ] Conditions support one tag, all-must-pass lists, any-must-pass groups, omitted always-visible content, and unknown tags including TODO as visible.
- [ ] Each original sentence renders as its own line.
- [ ] Hiding a conditional span removes everything it owns, including punctuation; no orphaned parentheses, commas, or periods remain.
- [ ] A line disappears when all of its visible content is hidden; empty steps, parts, and phases also disappear.
- [ ] A shared term remains visible when at least one of its rule references is visible, and only visible references are joined beneath that term.
- [ ] Nested lists render inline by default with rulebook punctuation, or as a compact popup trigger when popup mode is requested.
- [ ] A nested list disappears completely — braces, trigger, and prefix/suffix — when all of its items are hidden.
- [ ] A popup nested list shows only visibly allowed items and never opens empty.
- [ ] Rule links render through the existing Module-aware rule rendering seam using the owning SOP Module context.
- [ ] Actor badges and phase markers are ordinary content metadata; the viewer contains no ASL-specific branches.
- [ ] Intro, pre-game, and phases are collapsible with pre-game and phases collapsed by default.
- [ ] Search filters only visible content, includes nested-list item text, and auto-expands matching phases.
- [ ] Content without topics and content without nested lists render normally.
- [ ] Tests use portable representative fixtures rather than workspace ASL data and cover the above behaviour through the viewer component seam.
- [ ] The old placeholder and full-page SOP route remain untouched by this ticket.

## Comments

- Approved spec: `.scratch/sop-viewer/spec.md`.
