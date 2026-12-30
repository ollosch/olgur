# 03: Tank Tool vehicle and ordnance proofread toggles

**What to build:** Add proofread toggles for each Released Vehicle and Ordnance `GameDatum` record in the Tank Tool reference detail view, sharing the rest of the proofreading behavior.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Resolve each Tank Tool Vehicle and Ordnance unit to its stable `GameDatum` content entity id and show the proofread toggle in the unit detail view.
- [ ] Show toggles only in Released view for released Vehicles and Ordnance when the caller has `content.proofread` and Module visibility; hide in Draft.
- [ ] Use the shared toggle appearance, integer count, add/remove click, threshold colors, and accessible label from ticket 01.
- [ ] Add Tank Tool component/store tests covering Vehicle and Ordnance toggle identity, permission/released gating, add/remove, counts, and colors; update reference docs.

## Comments
