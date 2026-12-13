# 03: Restrict Live content access

**What to build:** An ordinary Subscriber can no longer read Live content directly through the API. Live Rules, Index entries, and game data are readable only by Editors and administrators, while Released content remains readable through the normal Subscription. The frontend permission projection and the authoritative API enforcement agree on Live-content controls.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] An ordinary Subscriber can no longer list or read Live Rules, Index entries, or game data through the API, including for a Module that has no Released content.
- [x] A legacy Proofreader flag by itself grants no Live read; proofreading authorization is deferred and is not redesigned here.
- [x] A non-admin Editor of any Module in a System can read Live content for every Module they subscribe to in that System, including the Core module, but can create, update, delete, and publish only in Modules where they are an Editor.
- [x] A System admin can read Live content for every Module in their System without holding a Subscription; the existing Super admin bypass is unchanged.
- [x] An ordinary Subscriber can still read a Module's Released content when a release exists, and a missing release returns no content rather than falling back to Live content.
- [x] The frontend permission projection and the authoritative API enforcement agree: the reader hides Live-only controls from users who cannot read Live, and the API rejects the same requests. Hiding a control is not treated as the authorization boundary.
- [x] Regression tests cover an Editor's own Module, an Editor's other subscribed Module, an unsubscribed Module, an ordinary Subscriber, a legacy Proofreader, a System admin without a Subscription, a Super admin, and Systems or Modules with no Release.
- [x] No general permission-system redesign is included; only the Live read rules described here change.
- [x] These server access rules apply to server requests only and do not erase, hide, or lock content already cached and readable on a device.

## Comments

Live-read policies and the frontend permission projection share the same Module policy. The full backend suite passed with 835 tests, 100% code and type coverage, clean formatting, and no static-analysis errors.
