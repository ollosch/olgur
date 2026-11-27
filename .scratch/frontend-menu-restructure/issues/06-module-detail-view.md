# 06: Module Detail view

**What to build:** A module detail view showing a module's name, description, image, author-provided metadata, and the viewer's subscription state. The core module is shown as non-unsubscribable. The view is reached by clicking a module card in the System Detail view.

**Blocked by:** 03 (System Detail view).

**Status:** resolved

- [x] Module metadata (including cover image) and the current subscription state render.
- [x] The core module is shown as non-unsubscribable.
- [x] Module cards in System Detail open this view.
- [x] Tests cover metadata rendering and subscription state.

## Comments

Implemented in `dbc3803` on `tickets/frontend-menu-restructure`. Adds `/systems/:systemId/modules/:moduleId` with metadata, cover image, release/subscription state, core non-unsubscribable presentation, and System Detail card navigation.
