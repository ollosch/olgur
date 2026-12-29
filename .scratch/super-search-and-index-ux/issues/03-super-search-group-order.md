# 03: Explicit Super Search result order (tools/tables before Index and Rules)

**What to build:** Order Super Search groups explicitly as Tables, Sequence of Play, Tools, tool-published groups, Index entries, Rules; published groups appear with tool results before Index entries.

**Blocked by:** 02 (Provider registry and shared assembly)

**Status:** ready-for-agent

- [ ] Define the explicit group order in `frontend/src/lib/search.ts`/provider metadata: `Tables` (`table`), `Sequence of Play` (`sop`), `Tools` (`tool`), tool-published groups (`tool-entry`, provider input order, collision-safe `published:<providerId>` keys and provider labels), `Index entries` (`index`), `Rules` (`rule`). Empty groups omitted; existing caps/show-all/expansion behavior per group unchanged.
- [ ] Ensure grouping implementation no longer orders `rule,index,table,sop,tool` or appends published groups after built-ins; published groups are inserted after the built-in Tools group and before Index entries. Labels remain `Tables`, `Sequence of Play`, `Tools`, provider label, `Index entries`, `Rules`.
- [ ] Update tests: `frontend/src/__tests__/search.spec.ts` (group order with/without published groups, published before Index/Rules, collision-safe keys and show-all), `globalSearchOverlay.spec.ts` fixed kind order expectation and TEC group placement, and any Index tab/search assertions affected by shared grouping. Keep IndexTab's single Index group behavior unchanged.
- [ ] Update docs `docs/reference/frontend/ui-shell.md`, `docs/reference/frontend.md`, and `docs/reference/frontend/asl-terrain-chart.md` (and any other doc stating old group order or "published groups follow built-ins") to the new order.
- [ ] Verify frontend `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`.
