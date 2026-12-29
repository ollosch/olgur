# Release Security & Hardening

Status: ready-for-agent
Type: spec
Date: 2026-12-29
Source: Architecture review cards `auth-ordering`, `auth-endpoints`, `email-verification`, `trusted-proxies`, `entitlement-seam`, `proofread-projection`, `lint-scope`, `membership-config`, `write-validation`, `guardrails`, `open-redirect`, `permission-ui-gates`, `api-base-url`; all rows of the report's "Security & release-readiness findings" table; and test gaps to close before release not owned by other report cards/specs. Owner decisions settled for all listed areas.

## Problem Statement

The architecture review identified release blockers and security gaps concentrated at request authorization ordering, auth entry points/sessions, email verification truthfulness, proxy trust, non-member read surfaces, proofread permissions/projections, lint/membership visibility, write validation, URL/header/model guardrails, post-login redirects, frontend permission gates, and API/cookie base URL handling. Several read surfaces expose more metadata than the entitlement model intends, validation can return 422/403 oracles before authorization, and a few frontend/table findings remain in the report.

## Solution

Move policy authorization to each FormRequest's `authorize()` before validation/DB reads while keeping controller `Gate::authorize()` as defense-in-depth; harden guest auth flows and sessions; make email verification truthful and enforce a single `verified` middleware policy; replace wildcard proxy trust with configurable `TRUSTED_PROXIES`; apply one public-availability seam across presentation, version lists, and media; align proofread role, permission map, status map, membership admin API/UI, and docs; scope lint reports to viewable Modules with a single editor lookup; redact personal membership config from admin listings; tighten content/membership validation; harden URL/fillable/media guardrails; validate redirects; make UI gates consume fine-grained permissions; and centralize the frontend API base and CSRF cookie URL. Resolve all non-accepted findings from the report table and test gaps mapped below; content mutation, rule-reference, search/Index, and dialog ownership stays in their dedicated specs.

## User Stories

1. As an authorization reviewer, I want unauthorized writes to return 403 before validation or DB probes, so that payloads cannot oracle policy outcomes.
2. As a user, I want forgot-password not to reveal whether an email exists and auth routes to be rate-limited, so that accounts cannot be enumerated or abused.
3. As a user, I want registration to rotate the session and password reset to invalidate existing sessions, so that stolen sessions die on credential changes.
4. As a user, I want changing email to require my current password and clear verification, and I want the verified-access rule to be explicit and enforced.
5. As an operator, I want forwarded headers trusted only from configured proxies, so that client IP throttles and generated URLs cannot be spoofed.
6. As a non-member, I want to browse only Systems with a released core and their released Modules metadata, while the public media route only serves released-Module assets, so that unpublished/draft metadata and assets do not leak.
7. As a System admin, I want to grant/revoke the proofreader role on a membership in the API and membership manager UI, and I want the permission projection and status map to match proofread policy, so that proofreading works per Module and per `(entity_type, entity_id)`.
8. As a Module editor, I want lint reports limited to Modules I may view, with a single query to resolve my editor scope, so that unpublished content from other Modules does not leak.
9. As a System admin, I want admin membership listings to show roles without other members' personal config, while `/me` endpoints keep my config, so that personal preferences do not leave the owner's interface.
10. As an editor, I want back-edits and draft writes to reject malformed/oversized payloads and invalid membership config selections with 422s, so that database exceptions are not reachable.
11. As an operator, I want cover images restricted to HTTP(S), `super_admin` non-mass-assignable, and media responses nosniff, so that permissive defaults do not widen blast radius.
12. As a user, I want post-login redirects limited to internal paths, and UI controls gated by matching permissions, so that off-site redirects and guaranteed-403 dialogs are impossible.
13. As a user, I want one frontend API base URL policy and a validated CSRF cookie URL, so that HTTP and media URLs cannot diverge or mix content in production.
14. As a maintainer, I want all report table findings and release test gaps assigned to concrete tickets or documented as accepted/owned elsewhere, so that no finding is dropped.

## Implementation Decisions

### Authorization ordering (`auth-ordering`)

- Every resource FormRequest performs its policy check in `authorize()` using `$this->user()->can(...)`/`Gate::allows(...)` on route models before `rules()`/`after()` run; controllers keep `Gate::authorize()` as defense-in-depth.
- Applies to System, Module, Rule, IndexEntry, GameDatum, Membership, Subscription, ModuleVersion/Amend, DraftChange reclassify/delete, Proofread store/delete, ToolState update, and resource delete requests. Self-owned `UpdateProfileRequest`/`UpdateMembershipConfigRequest` authorize the authenticated owner. Proofread requests deny ineligible callers before entity resolution; StoreMembership/StoreSubscription authorize admin or stubbed self-service identity without first running `exists:users` validation.
- Unauthorized callers with malformed payloads receive 403, not 422; no DB-touching validation query runs before authorization.

### Auth entry points and sessions (`auth-endpoints`)

- `POST /api/forgot-password` returns the same generic 200 response for known and unknown valid emails; only malformed/missing email returns 422. Existing notification behavior for known users remains.
- Add throttling to forgot-password, reset-password, and register (and keep login attempt limiting), including an email/IP-keyed mail throttle for forgot/reset to prevent mail bombing. Tests assert 429 after the limit.
- Registration regenerates the session after login. Password reset updates password + remember token and invalidates all active sessions for that user (delete their rows in the `sessions` table / configured session store).
- Fix the frontend registration gate to read `VITE_REGISTRATION_ENABLED` (not non-`VITE_` `REGISTRATION_ENABLED`) in `router/auth.ts` and `stores/auth.ts`; update `frontend/.env`, `frontend/.env.example`, env typing, and docs/tests. Default remains false.

### Email verification truthfulness (`email-verification`)

- `PATCH /api/me` changing email requires `current_password` (validates current password), clears `email_verified_at`, and resends the verification notification to the new address. Name-only/same-email updates keep verification.
- Explicit enforcement policy: `User` remains `MustVerifyEmail`; all system/content/management API routes require the `verified` middleware; account routes (`/api/me`, `/api/me/memberships`, `/api/me/subscriptions`, `PATCH /api/me/memberships/{system}`) and verification endpoints (`auth:sanctum` signed verify and resend) remain available to unverified accounts. Unverified users get 403 on protected routes until verification; document this policy in `docs/reference/backend.md` and update profile UI with current-password field/messaging.

### Trusted proxies (`trusted-proxies`)

- Replace `trustProxies(at: '*', ...)` in `backend/bootstrap/app.php` with an explicit list from `TRUSTED_PROXIES` via config (comma-separated IP/CIDR values; empty means trust no proxy; reject/ignore `*`). Feed headers for `FORWARDED_FOR/HOST/PORT/PROTO/PREFIX` only for trusted proxies.
- Production env contract in deployment spec forwards `TRUSTED_PROXIES` with empty default; owner supplies concrete Traefik IP/CIDR later. Add tests that spoofed `X-Forwarded-For` cannot bypass login throttle when no proxy is trusted or from an untrusted peer, and is honored only from a configured trusted proxy; document URL/scheme behavior.

### Public entitlement seam (`entitlement-seam`)

- One public-availability rule: a System is publicly available iff its core Module has a released version (`System::isPubliclyAvailable()` alongside `scopePubliclyAvailable()`), used by discoverable list, presentation, and media.
- `GET /api/systems/{id}/presentation`: non-members may load only publicly available Systems (otherwise 404) and receive only released Modules' metadata; authenticated members keep membership-gated metadata for all Modules (including unreleased metadata as today). Existing test that allows non-members to see every Module status is updated to the new policy.
- `GET /api/systems/{id}/modules/{module}/versions`: denied (403) unless system admin or module subscriber; release notes and `released_by` remain in the restricted resource. Keep version content routes on existing subscriber/admin policy.
- Public media route remains unauthenticated at routing level, but `MediaController` resolves System/Module by slugs and: unauthenticated requests succeed only when the System is publicly available and the owning Module has a released version; authenticated requests may access existing media as today; missing System/Module/file returns 404. Media responses set `X-Content-Type-Options: nosniff` (also satisfies the guardrails media item). Public released responses may stay publicly cacheable; authenticated-only responses should not be public cached.
- Document the availability rule and endpoints in `docs/reference/backend.md`.

### Proofread role and projection (`proofread-projection`)

- `memberships.proofreader` remains the per-System proofreader flag. Any System admin can grant/revoke `proofreader` (and `admin`) on a membership via the API (`PATCH /api/systems/{system}/memberships/{membership}` accepts `admin` and/or `proofreader`), the admin membership resource includes `proofreader`, frontend types include it, and the membership manager UI offers Make/Remove Proofreader backed by a member-management store action.
- Proofread permission: System admins and Module editors can proofread by default; members with the explicit `proofreader` flag can proofread; all require ability to view the target entity's Module (module subscriber or system admin). `ProofreadPolicy` exposes a per-Module decision used by create/delete, and `PermissionMap::module()` sets `content.proofread` from that same per-Module decision (not system-wide `viewAny`).
- `ProofreadController::index` filters the status map to entities in Modules the caller can view (all for admins; subscribed Modules for others) and groups by composite `(entity_type, entity_id)` key (`"{entity_type}:{entity_id}"`), with `me` matched on both type and id. Bulk-resolve entities per type rather than per-row queries. Frontend proofread store/types/consumers update to composite keys (`countFor(entityType, entityId)`, `hasMarked(entityType, entityId)`, `ProofreadToggle`, `ProofreadDialog`, tests).
- Update `GLOSSARY.md` Proofreader wording and `docs/reference/backend.md` membership/proofread policy, permission map, status contract, and endpoints (and frontend store/types docs) to remove the contradiction between the membership flag, Module editor proofreading, and the glossary.

### Lint visibility (`lint-scope`)

- `SystemPolicy::lint` authorizes admins or any user with an editor subscription in the system using a single query (`System::hasEditorSubscription()` or equivalent), removing the load-all-Modules N+1.
- `ScanBrokenLinks`/`SystemLintController` filter lint output to Modules the editor may view via the shared content-authorization decision (admins/super_admins see all; other editors see Modules they subscribe to / may view Draft). Hidden Modules' content must not appear in the response; preferably restrict scan content to viewable Modules while still resolving references safely. Add tests for editor of Module A vs admin seeing all, plus query-count assertion for the single editor lookup.

### Admin membership config redaction (`membership-config`)

- Split admin membership projection from the self projection: new `AdminMembershipResource` (role fields + user identity, `admin`, `proofreader`, no `config`) returned by `MembershipController` (index/store/update); `MembershipResource` with `config` remains for `/api/me/memberships` and `PATCH /api/me/memberships/{system}`. Update frontend types (`MembershipWithUser`/admin membership), membership manager store/tests and docs.

### Write validation (`write-validation`)

- `AmendModuleVersionRequest` validates `content` values by entity kind before `ApplyModuleVersionBackEdit`: `rule` => only `content` string; `index_entry` => only `definition`/`notes` strings (at least one); `game_datum` => only `content` array; reject unknown keys, non-strings, wrong arrays with 422.
- Max lengths aligned to DB columns: `max:255` for string columns (`rules.number`, `rules.title`, `index_entries.term`, `game_data.slug`, `game_data.name`, system/module names/slugs, `module_versions.version_string`); `max:65535` for `text` columns (`rules.content`, `index_entries.definition`, `index_entries.notes`, `module_versions.notes`, release note text); JSON array bounds: `relations.rule_refs`/`relations.see_also` max 500 items, each string max 255 (or documented practical bound); membership config arrays (`bookmarks`, `sop.hidden_topics`, `terrain_chart.bookmarks`) max 500 items with existing per-item bounds.
- `UpdateMembershipConfigRequest` validates `selected_module_id` as a Module in the route System that the authenticated user is subscribed to (422 otherwise), alongside existing shape rules.
- `cover_image` rules in `ValidatesSystemConfig`/`ValidatesModuleConfig` use `Rule::url()->protocols(['http', 'https'])` (or `url:http,https`), rejecting `data:`, `file:`, `view-source:`, `javascript:`; accept `http` and `https` only.
- `User` `#[Fillable]` removes `super_admin`; keep explicit seeding in `UserFactory::superAdmin()` via `forceFill`/equivalent so tests still create super admins. Add mass-assignment test.
- SOP/formation singleton concurrency is owned by the `content-mutation-architecture` spec ticket 08 (Module row lock + recheck; no DB unique constraint per owner decision); this spec keeps only the ordinary validation rules.
- Media `nosniff` header delivered with entitlement media ticket 05. Decoder guard (`Q3`), reversed ranges, and rule-reference parity belong to the `rule-references-and-lint` spec.

### Frontend findings and guardrails

- **Open redirect (`open-redirect`):** `redirectAfterLogin` accepts only a string starting with a single `/` (not `//`, not schemes, not backslash-based) and falls back to `{name:'home'}`; unit test off-site/invalid inputs.
- **Permission UI gates (`permission-ui-gates`):** SystemCard uses `system.permissions['module.create']` for New Module and per-module `permissions['module.delete']` for Delete Module (system delete remains `system.manage`); Version action only shown for Modules with `version.publish`; `ReleaseVersionDialog.canRelease` requires `version.publish` (via permission map or store capability). Tests cover reader/admin/editor visibility.
- **API base URL (`api-base-url`):** one module (`frontend/src/lib/apiConfig.ts` or similar) exports the normalized `API_BASE_URL` and validated `CSRF_COOKIE_URL`, used by `http.ts`, `renderContent.ts` media URLs, `stores/auth.ts`, and `useOnline.ts`. `VITE_COOKIE_URL` is required and validated as absolute `http`/`https` URL (with protocol consistency/no mixed-content in production); missing/invalid config fails clearly. Type env vars in `frontend/env.d.ts` and update `docs/reference/frontend.md`.
- **Owned elsewhere / closed decisions:** reversed Rule ranges, PHP/TS reference parity, plain-text numeric entity guard, and ignored chapter config live in `rule-references-and-lint`; Index edit/Rule delete dialog errors, the shared edit-dialog lifecycle, and `<br>`/newline wire format live in `content-mutation-architecture`; Index visibility/acronym/letter ordering, Rule picker `core:`/range exclusion, and single Super Search navigation live in `super-search-and-index-ux` (Rule picker exclusion remains deferred in `next-features.md`). External Markdown links/images are an accepted no-action decision: authors may use external Markdown links; `{{I:…}}` already builds in-app media URLs only.

## Report Coverage Map

### Assigned cards

| Card | Ticket |
|---|---|
| `auth-ordering` | 01 |
| `auth-endpoints` | 02 |
| `email-verification` | 03 |
| `trusted-proxies` | 04 |
| `entitlement-seam` | 05 |
| `proofread-projection` | 06 |
| `lint-scope` | 07 |
| `membership-config` | 08 |
| `write-validation` | 09 |
| `guardrails` | 05 (nosniff), 10 (URL/fillable) |
| `open-redirect` | 11 |
| `permission-ui-gates` | 12 |
| `api-base-url` | 13 |

### "Security & release-readiness findings" table rows

| Row finding | Where covered |
|---|---|
| High production compose only APP_KEY; defaults; entrypoint | Deployment spec tickets 01-03 (plus `TRUSTED_PROXIES` contract cross-ref 04) |
| Medium FormRequest validation before Gate / 422-403 oracle | 01 |
| Medium forgot-password reveals emails; no throttle forgot/reset/register | 02 |
| Medium `trustProxies(at: '*')` spoofing | 04 |
| Medium non-member presentation/version routes expose all modules/release metadata | 05 |
| Medium public media serves unreleased/private assets; no nosniff | 05 (access + nosniff; also guardrails list) |
| Medium amend content untyped; Rule/Index/GameDatum text/slug no max length → 500 | 09 |
| Medium proofread map system-wide; status/lint expose other modules; admin membership listing serializes config | 06, 07, 08 |
| Low email change keeps verification; no verified middleware; registration session not regenerated; reset keeps sessions | 03, 02 |
| Low non-http cover image schemes; `super_admin` mass-assignable | 10 |
| Low SOP/formation concurrency race (no DB constraint) | Owned by `content-mutation-architecture` ticket 08 |
| Low device IndexedDB/shared-device copy remains readable after revocation | Accepted by owner (no action; documented in `docs/adr/0002-shared-device-copy.md` / frontend docs) |
| Low registration UI gate reads non-VITE env var | 02 |
| Config `PAYMENTS_STUBBED=true` in production lets users self-join/self-subscribe | Deployment ticket 02 (plus entrypoint/env contract in 01) |
| Accepted shared device copy persists across accounts/guests | Accepted by owner, no action |
| Medium reversed Rule ranges active/navigable & invalid-range route | Owned by `rule-references-and-lint` ticket 03 |
| Medium Index edit and Rule delete dialogs swallow read-only/form errors | Owned by `content-mutation-architecture` ticket 16 |
| Low post-login redirect unvalidated; permission gates ignore module.create/module.delete/version.publish; API base fallback differs; cookie URL unguarded | 11, 12, 13 |
| Low Markdown external links/images/no noopener | Accepted no action (owner decision); decoder guard owned by `rule-references-and-lint` ticket 04 |
| Low Index visibility/acronym/letter ordering; Rule picker ignores `core:`/ranges; global search double navigation; `<br>` wire format | Owned by `super-search-and-index-ux` tickets 04-05 (Rule picker deferred) and `content-mutation-architecture` ticket 17 |

### "Test gaps to close before release" items

| Test gap | Where covered / owner |
|---|---|
| Unauthorized validation returns 403 before any DB read | 01 |
| Throttles forgot/reset/register; unknown email non-enumerating | 02 |
| Profile email change clears verification/requires password; verified middleware | 03 |
| `X-Forwarded-For` spoof cannot bypass login throttle under trusted-proxy config | 04 |
| Cross-system mismatch on membership/subscription update/destroy; version list denied to non-members/subscribers | 14, 05 |
| Proofreader-without-subscription projection; proofread status scope/grouping by `(entity_type, entity_id)` | 06 |
| Amend non-string content; oversize/column-length payloads | 09 |
| SOP/formation concurrency | Owned by `content-mutation-architecture` ticket 08 |
| Media response from unreleased Module; nosniff header | 05 |
| Index delete with parent/child sharing a term (re-parent false collision) | Owned by `content-mutation-architecture` ticket 07 |
| PHP/TS rule-reference parity vectors; reversed/orphan ranges; same-module range rejection | Owned by `rule-references-and-lint` tickets 01 and 03 |
| Concurrent publish/draft-write and back-edit/publish locking; deterministic latest release | Owned by `content-mutation-architecture` tickets 03 and 06 |
| Open-redirect validation; plain-text invalid entity; read-only dialog error display; single navigation for search link clicks; Rule picker core:/range exclusion | 11; plain-text owned by `rule-references-and-lint` ticket 04; dialog errors owned by `content-mutation-architecture` ticket 16; single nav/Index owned by `super-search-and-index-ux` tickets 04-05 (Rule picker deferred) |
| Overlay navigation with document delegation mounted; `<br>`/newline round-trip on Rule update | Owned by `super-search-and-index-ux` ticket 04 and `content-mutation-architecture` ticket 17 |

### N+1/security test gaps that fit these tickets

- Query-count/N+1 assertions for the single-query editor lookup in lint authorization (07), bulk viewing-module scope in proofread status (06), media release resolution (05), and admin listing projection without personal config (08).
- Security tests for 403-before-validation, non-enumeration/throttles, session invalidation, verified middleware, header spoofing, public entitlement/media boundaries, nosniff, membership role authorization, validation bounds, redirect, UI gates, and API/cookie URL validation are attached to the corresponding tickets above.

## Testing Decisions

- PHP tickets run `docker exec olgur-workspace-1 composer lint` and `docker exec olgur-workspace-1 composer test` (full suite, 100% coverage/type coverage/PHPStan/Rector/Pint enforced by repo). Add feature/unit tests in existing suites or new focused files as listed per ticket.
- Frontend tickets run `bun run test:unit -- --run`, `bun run type-check`, and `bun run lint` from `frontend/` (or via project tooling as configured). Mixed tickets run both PHP and frontend commands.
- Test gaps covered elsewhere by other report cards/specs are still listed in the coverage map so they are not lost; this spec's tickets include every gap in its own scope.
- No PHP/TS parity vector or plain-text decoder work in this spec; decoder guard is explicitly assigned to the rule-references spec.

## Out of Scope

- Accepted shared-device copy behavior (`docs/adr/0002-shared-device-copy.md`): no revocation/clearing change.
- Real payment provider integration; production disables stubbed payments (deployment spec).
- Rule-reference parser parity vectors, plain-text numeric entity decoder guard (rule-references spec, including Q3 guard decoder), and concurrency locking/index re-parent cards owned elsewhere.
- Application data migrations/preservation; pre-production database/cache/IndexedDB data may be discarded per repo policy.

## Further Notes

- Production deployment env contract work lives in `.scratch/deployment-readiness/`; `TRUSTED_PROXIES` is forwarded there and enforced by ticket 04 here.
- Owner will test the production stack on the server next week; this spec does not require production secrets.
