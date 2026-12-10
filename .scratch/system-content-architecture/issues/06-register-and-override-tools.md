# 06: Register and override Tools

**What to build:** Players discover registered System Tools declared by Modules through the shared shell, and a selected Module can intentionally replace its corresponding Core Tool.

**Blocked by:** 05: Discover and open effective tables.

**Status:** ready-for-agent

- [ ] Each System registers its shipped Tools and tables in one shared registry on load, with stable identities and display names; the shell hosts them without interpreting their game-specific behavior. Modules, including Core, declare which registered resources they provide.
- [ ] BCS Core declares Formation Manager once, so it remains discoverable without a Module selected and is available to every BCS Module without redeclaration. The Tool clearly handles absent selection and formation data.
- [ ] A selected Module's intentional Tool override replaces the corresponding Core Tool for discovery, opening, and bookmarks; a Module can reference an already shipped implementation without a frontend rebuild.
- [ ] Players can bookmark Tools as well as tables; bookmarks follow the effective resource as selection changes.
- [ ] Rule bookmarks remain separate from table and Tool bookmarks and remain in the Rule bookmark panel; Rule bookmarks cannot be assigned quick slots.
- [ ] An unavailable Tool implementation produces an informative message and renders no Tool. No legacy bookmark migration is required.
- [ ] Representative discovery, override, bookmark, and unavailable-implementation behavior is verified through the shell.
