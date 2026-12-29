# 02: Move ignored lint chapters into System configuration

**What to build:** Replace the linter's hardcoded ASL ignored-chapter list with a System configuration field (`lint_ignored_chapters`, default empty), so broken-link lint is system-agnostic and configurable per System.

**Blocked by:** 01 (Shared rule-reference contract)

**Status:** ready-for-agent

- [ ] `backend/app/Data/SystemConfig.php`: add `lintIgnoredChapters` (`lint_ignored_chapters`, `list<string>`, default `[]`) with array normalization (trim, uppercase single chapter letters, drop duplicates/empties) and a typed accessor; include it in `fromArray`/`toArray`.
- [ ] `backend/app/Http/Requests/Concerns/ValidatesSystemConfig.php`: allow `lint_ignored_chapters` in the `config` array key list and validate it as an array of single-letter strings; omitted defaults to `[]`; reject malformed values and unknown keys per existing whole-object semantics.
- [ ] `backend/app/Services/BrokenLinkLinter.php`: remove `IGNORED_CHAPTERS` / ASL chapter policy; accept configured ignored chapters as an explicit parameter (default `[]`) and apply them to parsed references/ranges consistently with the shared contract.
- [ ] `backend/app/Actions/ScanBrokenLinks.php`: pass `$system->config?->lintIgnoredChapters() ?? []` to the linter; keep controller/command/API response shape unchanged.
- [ ] Frontend `SystemConfig` type in `frontend/src/types/domain.ts` adds `lint_ignored_chapters: string[]`; update defaults/fixtures (`EditSystemView.vue`, `helpers/fakeContentSource.ts`, other config test fixtures) and preserve/round-trip the field in `EditSystemView` save payload so edits do not drop configured chapters. If a minimal field/input is added, normalize to uppercase single letters and test it.
- [ ] Update `docs/reference/backend.md` (System Config table/defaults, Broken-Link Lint section) and frontend docs that list SystemConfig fields (`docs/reference/frontend.md`/related) to state ignored chapters are configured per System and default empty.
- [ ] Tests: update `SystemConfig`/`SystemControllerTest` create/update/default/validation cases; update `BrokenLinkLinterTest` to supply configured chapters (default empty reports formerly ignored chapters; configured `F,O,P,Q,R,S,T` suppresses them; non-ASL System behavior); update `SystemLintTest` and `EditSystemView.spec.ts`/fixtures.
- [ ] Verify backend `docker exec olgur-workspace-1 composer test` and frontend `bun run test:unit -- --run`, `bun run type-check`, `bun run lint`.
