# 02: Align backend reference with subscription, self-service, slug, and proofreader behavior

**What to build:** Correct the stale behavior claims in `docs/reference/backend.md` so the backend reference matches current controllers/policies and the security workstream's proofreader decision.

**Blocked by:** Proofreader wording is blocked by the security `proofread-projection` spec landing; subscription/self-service/slug edits can start immediately.

**Status:** resolved

- [x] Align `SubscribeToModule` documentation with the final content-mutation contract: admin-created subscriptions may pass `editor` through `StoreSubscriptionRequest`/`SubscriptionController::store` → `SubscribeToModule::execute($subscriber, $module, $editor)` (self-service strips it); admin subscription update can also change `editor`; core auto-subscription remains. Coordinate wording with `content-mutation-architecture` ticket 11.
- [x] Fix the self-service claims in the Membership/Subscription/Granting sections and Authorization Summary to match `backend/app/Http/Controllers/MembershipController.php`, `SubscriptionController.php`, and `SubscriptionPolicy`/`MembershipPolicy`: admins grant normally, while `StubbedPayments::enabled()` allows authenticated self-join/self-subscribe/self-unsubscribe and never self-granted admin/editor. Preserve the postponed self-service UI note in `.scratch/next-features.md` unchanged.
- [x] Record/verify the slug contract wording (System slug global unique, Module slug unique per System, Game data slug unique per Module + type, System-resource shared slug/Module override) against `backend/app/Http/Requests/StoreSystemRequest.php`, `StoreModuleRequest.php`, `ValidatesGameDatum.php`, and migrations.
- [x] After the security `proofread-projection` spec lands, update `docs/reference/backend.md` Membership fields, Proofread authorization summary/API auth text, and `content.view_draft` note (and `GLOSSARY.md` if its role wording changes) to match the final code and glossary exactly; do not describe the legacy `proofreader` flag as a separate canonical role or contradict the security spec/glossary.
- [x] Verify claims against the cited PHP files and grep for remaining stale "cannot self-subscribe", `$editor`-on-SubscribeToModule, or separate-proofreader-role wording. No PHP changes expected; run `docker exec olgur-workspace-1 composer test` only if backend files change.

## Comments

Implemented and verified against controllers, policies, requests, actions, and migrations: SubscribeToModule `$editor` contract, stubbed self-service join/subscribe/unsubscribe and non-escalation, slug contract wording, and proofread role/flag/permission wording aligned with GLOSSARY.md and the landed proofread-projection work. Docs-only; no backend changes.
