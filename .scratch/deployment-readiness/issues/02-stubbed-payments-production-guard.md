# 02: Make stubbed payments inert in production

**What to build:** Prevent `PAYMENTS_STUBBED=true` from enabling self-service memberships or subscriptions when the application runs in production, while keeping the flag usable in local/testing environments.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] In `backend/app/Support/StubbedPayments.php`, make `enabled()` return `false` when `app()->isProduction()` is true, regardless of `config('payments.stubbed')`; keep the existing boolean config behavior in non-production environments.
- [ ] Update the comment in `backend/config/payments.php` and `docs/reference/backend.md` to document that stubbed payments are non-production only and production must keep `PAYMENTS_STUBBED=false` (deployment ticket 01 also pins/validates the env value).
- [ ] Add a feature/unit test covering: with `payments.stubbed=true` and production environment, `StubbedPayments::enabled()` is false, `MembershipPolicy::create`/`SubscriptionPolicy::create`/`delete` deny self-service join/subscribe/unsubscribe, and admin-managed create still works; in testing/local the flag still enables self-service as existing tests expect. Use `app()->detectEnvironment(...)` or equivalent while restoring the environment afterwards.
- [ ] Add/adjust assertions in `backend/tests/Feature/MembershipControllerTest.php` and `backend/tests/Feature/SubscriptionControllerTest.php` for production self-join/self-subscribe forbidden (403) when the flag is true.
- [ ] Run `docker exec olgur-workspace-1 composer lint` and `docker exec olgur-workspace-1 composer test`.
