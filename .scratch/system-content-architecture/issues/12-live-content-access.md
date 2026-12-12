# 12: Restrict Live content access

**What to build:** Fix the existing discrepancy that lets an ordinary Module Subscriber read Live content directly through the API, even though the reader and intended model restrict Live access.

**Blocked by:** None.

**Status:** needs-info

**Planning:** The expected access rule is agreed, but the user has explicitly paused implementation. Do not start without explicit authorization.

- [ ] An ordinary Subscriber cannot list or read Live Rules, Index entries, or game data, including when the Module has no Released content. A standalone legacy Proofreader flag does not grant Live access.
- [ ] A Module's Editor and System admins can read its Live content; System admins do not need a Subscription. The existing Super admin bypass remains intact.
- [ ] Ordinary Subscribers can read the Module's Released content when a release exists; lack of a release does not expose Live content instead.
- [ ] The backend authorization decisions and the frontend permission projection agree. Hiding a reader control is not treated as an authorization boundary.
- [ ] API and policy regression tests cover ordinary Subscribers, Editors, System admins without Subscriptions, Super admins, missing releases, and Module scoping.

**Evidence:** The current Live Rule, Index entry, and game-data policies allow Subscribers to read, while `PermissionMap` exposes Live access only for Editors and System admins. Proofreading-specific behavior is tracked separately in issue 13. No general permission-system redesign or role-data removal is included.
