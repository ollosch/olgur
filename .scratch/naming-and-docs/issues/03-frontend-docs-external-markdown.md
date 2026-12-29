# 03: Fix frontend flow contract and record external Markdown policy

**What to build:** Correct the stale `canSwitchView` contract in the frontend flow map and record the closed external Markdown links/images decision.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Update `docs/reference/frontend/flows.md` so `canSwitchView` is documented as true when Draft is readable from server `content.view_draft` or from a Draft copy saved on the device (matching `frontend/src/stores/content.ts::canSwitchView` and `docs/reference/frontend/stores.md`), and the nearby Draft/Release control description matches locally available sources.
- [x] Sweep `flows.md`, `stores.md`, `types.md`, and `ui-shell.md` for any other stale claims about source switching, cached Draft availability, or `content.view_draft`; update only contradictions with current code, not unrelated feature prose.
- [x] In `docs/reference/frontend/ui-shell.md` (Content Tokens And Markdown), record the closed owner decision: authored external Markdown links and images are accepted as-is with no action (no host restriction, proxy, rel/link-attribute change, or renderer code change); `{{I:…}}` remains an in-app Rule image token deriving `/api/images/...` from the owning System/Module, not an external Markdown image.
- [x] Do not change `frontend/src/lib/renderContent.ts` or any application code.
- [x] Verify with grep that `flows.md` no longer says `content.view_draft` is the only condition for `canSwitchView`, and that the external Markdown policy is stated in `ui-shell.md`. No test run needed for docs only.

## Comments

Implemented and verified: flows.md/types.md/ui-shell.md now document canSwitchView from server content.view_draft or a device-saved Draft copy and local source availability; ui-shell.md records the closed external Markdown links/images policy. Docs-only; renderContent.ts untouched.
