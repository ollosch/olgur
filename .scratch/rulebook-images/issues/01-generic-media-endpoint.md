# 01: Generic per-system image endpoint and rule-image URL migration

**What to build:** Replace the ASL-only `/api/rules/images/{filename}` route/controller with one public per-system/module media endpoint and migrate Rule image token rendering to it.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Add public `GET /api/images/{system}/{module}/{category}/{filename}` serving local disk `images/{system}/{module}/{category}/{filename}`. Validate `category` in `rules|units|tables`, validate filename with the existing PNG filename rule (`.png`, allowed characters), return 404 on invalid/missing, and serve `image/png` with the existing public immutable cache headers.
- [ ] Remove `/api/rules/images/{filename}` and `RuleImageController` (no files exist at the old path; no migration needed). Update backend feature tests to cover valid/missing/invalid category/filename, path traversal, and cache headers with 100% coverage.
- [ ] Update `renderContent` / `useRuleContentRenderer` / `RuleContent.vue` so `{{I:key}}` builds `/api/images/{system}/{module}/rules/{key}.png` from the owning content's System and Module slugs instead of a hardcoded ASL path. Update callers/tests; keep unowned content rendering safe when context is absent.
- [ ] Verify no stale `/rules/images/` references remain in active frontend/backend code/tests; update `docs/reference/backend.md` references per ticket 07.

## Testing

- Backend Pest feature tests for the generic endpoint.
- Frontend Vitest tests for Rule image URLs in owned/unowned content and existing content rendering.

## Out of scope

- Extracted images and extraction scripts.
- Tank Tool unit counter display (ticket 04).
