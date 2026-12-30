# 01: Use inverted theme colors for text selection

**What to build:** Add a global `::selection` style using the theme's primary/primary-foreground colors (green background, dark text).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Add `::selection { background-color: var(--primary); color: var(--primary-foreground); }` (and any needed `::-moz-selection` equivalent if compatible) in `frontend/src/styles.css`.
- [ ] Verify no component-level selection overrides conflict and that selection is readable in rule content, dialogs, and tool panels.
- [ ] Run `bun run type-check`, `bun run lint`, and frontend build/unit tests.
