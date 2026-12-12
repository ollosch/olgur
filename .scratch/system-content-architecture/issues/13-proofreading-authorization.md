# 13: Align proofreading with admin and editor access

**What to build:** Only System admins and a Module's Editors can proofread that Module; ordinary players cannot. Proofreading must apply to the Live content actually being reviewed.

**Blocked by:** None. Related: 12: Restrict Live content access.

**Status:** needs-info

**Planning:** The user has explicitly paused implementation. Do not start without explicit authorization.

- [ ] System admins and a Module's Editors can mark that Module's Live content as proofread; ordinary Subscribers cannot. The existing Super admin bypass remains intact.
- [ ] A standalone legacy Proofreader membership flag does not grant proofreading or Live access on its own. Preserve the existing flag and stored role data unless the user separately authorizes their removal.
- [ ] Reader controls, permission projections, and backend authorization agree. Viewing a Released version must never accidentally mark a different Live record as proofread.
- [ ] Tests cover Module scoping, Editors, System admins, ordinary Subscribers, a legacy Proofreader-only user, and the Live-versus-Released display case.
- [ ] A general permission-system redesign is out of scope.
