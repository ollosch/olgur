# 05: Waiting-arrival units

**What to build:** A formation can hold units that enter play on a later turn without showing them in the formation view yet. The player moves held units into play when they arrive, and can move them back to waiting to correct state. Waiting units retain their steps but are excluded from active formation view, totals, Support, and the Dead Pool.

**Blocked by:** 04 — Unit steps and Support within a formation

**Status:** ready-for-agent

- [ ] Each unit has an `in_play` or `waiting` lifecycle in the state document; waiting units remain held with their stored steps and can move between waiting and in play.
- [ ] The formation detail view includes a waiting/arrivals section listing held units with a move-into-play action; in-play units can be moved back to waiting.
- [ ] Waiting units are omitted from the formation's active unit list, step totals, tile step pips, Support choices, and Dead Pool until moved into play.
- [ ] Moving a unit to waiting clears any Support reference to it; moving it into play makes it visible and available for Support again without resetting steps.
- [ ] Waiting state saves/loads and partial/older state defaults units to in play when the field is absent; tolerant loading still reports unknown unit references.
- [ ] Pure state, store, and surface tests cover waiting/in-play transitions, hidden totals/Support, step preservation, and persistence; full project checks pass.
