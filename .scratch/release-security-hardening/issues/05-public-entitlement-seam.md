# 05: Close non-member read seams with one public-availability rule

**What to build:** Apply one "publicly available System" rule across presentation, version-list, and media reads; restrict non-members to released Module metadata and release notes to subscribers/admins; add media `X-Content-Type-Options: nosniff`.

**Blocked by:** None

**Status:** resolved

- [x] Add `System::isPubliclyAvailable(): bool` (or equivalent on `backend/app/Models/System.php`) returning true iff the system has a core Module with at least one released `ModuleVersion`; reuse it with/alongside `scopePubliclyAvailable()` so discoverable list, presentation, and media share one rule.
- [x] Update `backend/app/Http/Controllers/SystemPresentationController.php` and `SystemPresentationResource`/`PresentationModuleResource`: if the caller is not a member (`$system->isMember($user)`), require `$system->isPubliclyAvailable()` (abort 404 otherwise) and expose only Modules with a released version (`latestReleasedVersion()` non-null); members keep membership-gated metadata including unreleased Module metadata. Update `SystemPresentationControllerTest` (existing test expecting non-members to see unpublished Modules changes to member-only; add non-member on unavailable system 404 and released-only module list; member sees all metadata).
- [x] Update `ModuleVersionPolicy::viewAny` to accept `(User $user, Module $module)` and allow only system admins or module subscribers; update `ModuleVersionController::index` to authorize with the module and keep returning released versions with release notes/`released_by`. Add tests in `ModuleVersionControllerTest`: non-member/non-subscriber denied 403, plain subscriber allowed, admin allowed, release notes/released_by not exposed to denied callers. Update test fixtures that used arbitrary users to create subscriber/admin contexts.
- [x] Update `backend/app/Http/Controllers/MediaController.php` and `backend/routes/web.php` (route stays outside `auth`): resolve `System` by `system` slug and `Module` by `module` slug within that system; abort 404 if the system/module/file does not exist. For unauthenticated requests (`$request->user() === null`), allow only when the System is publicly available and the owning Module has a released version; authenticated requests may access existing media. Keep existing path/category/filename validation. Add response header `X-Content-Type-Options: nosniff`; avoid public caching for authenticated-only responses if practical. Update `MediaControllerTest` fixtures to seed System/Module/released versions and add tests: released Module public 200 + nosniff, unreleased Module public 404, unavailable system public 404, authenticated unreleased access allowed. This ticket also satisfies the guardrails card media nosniff item.
- [x] Update `docs/reference/backend.md` Authorization Summary, Media Endpoints, Presentation/Version behavior to reflect the public-availability seam, restricted version list/release notes, released-module media access, and nosniff header.
- [x] Add/adjust N+1/query sanity coverage for media resolution (no repeated per-request module lookup) and keep existing discoverable tests green through the shared rule.
- [x] Run `docker exec olgur-workspace-1 composer lint` and `docker exec olgur-workspace-1 composer test`.

## Comments

Implemented and verified: shared System::isPubliclyAvailable() seam across presentation/versions/media, restricted version list, media access + nosniff/caching, docs and tests. Full `composer test` green.
