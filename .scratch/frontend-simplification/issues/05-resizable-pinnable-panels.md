# 05: Resize and pin reader panels

**What to build:** Players can pin and resize the left panel and the right SOP placeholder. On small screens the unpinned left panel opens from its button and slides over the Rules, and pinning it docks it and pushes the Rules aside. Also on small screens the unpinned right placeholder opens full-screen, and pinning it docks it and pushes the Rules aside; unpinning restores the small-screen behavior. On large screens, opened panels dock and push the Rules aside automatically without an extra pin. Both panel widths and each panel's pin preference are remembered per device.

**Blocked by:** 04: Open a responsive SOP placeholder

**Status:** resolved

- [x] On small screens the unpinned left panel opens from its button and slides over the Rule area; pinning the left panel docks it and pushes the Rules aside instead of overlaying them.
- [x] On small screens the unpinned right SOP placeholder opens full-screen; pinning it docks it and pushes the Rules aside even at small widths, and unpinning restores its small-screen full-screen behavior.
- [x] On screens wider than 1500px, an opened left panel and an opened right panel dock and push the Rules aside automatically without an extra pin action.
- [x] Each panel's width can be resized independently, and the chosen width is remembered per device.
- [x] Each panel's pin preference is remembered per device and applies the next time that panel is opened.
- [x] The left panel keeps its Tree, Index, Rule bookmarks, and history working while docked, overlaid, resized, and pinned.
- [x] Tests cover small and large screens, pinning and unpinning each panel, transitions across their responsive thresholds with panels open, and remembered widths and pin preferences.

## Comments

Both panels support device-local pin and width preferences, including responsive overlays and touch resizing. Frontend tests, type checking, lint, formatting checks, and an isolated production build passed. Panel sizes and the left breakpoint remain provisional.
