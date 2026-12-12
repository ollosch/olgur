# 06: Register and override Tools

**What to build:** Players discover registered System Tools declared by Modules through the shared shell, and a selected Module's same-slug Tool replaces its corresponding Core Tool.

**Blocked by:** 05: Discover and open effective tables.

**Status:** needs-info

**Planning:** Implementation is paused pending explicit user authorization. The exact registration and Module declaration interfaces remain open.

- [ ] The System registry from issue 05 hosts Tools and tables under stable System resource slugs; the shell does not interpret their game-specific behavior. Players use a Tool browser separate from the table browser.
- [ ] BCS Core declares Formation Manager once, so it remains discoverable without a Module selected and is available to every BCS Module without redeclaration. The Tool clearly handles absent selection and formation data.
- [ ] A selected Module's same-slug Tool override supplies the effective renderer and replaces the corresponding Core Tool for discovery and opening. A Module can use a shipped implementation without a frontend rebuild.
- [ ] Effective Tool resources can be addressed by the slug-based Bookmark slots in issue 11. Rule bookmarks are separate and unlimited; Tools may also offer their own bookmarking capabilities.
- [ ] An unavailable Tool implementation produces an informative message and renders no Tool. Representative discovery, overrides, and unavailable implementations are verified through the shell.

**Open:** Confirm how real existing bookmarks are preserved; migration of legacy test data was not required by the earlier plan.
