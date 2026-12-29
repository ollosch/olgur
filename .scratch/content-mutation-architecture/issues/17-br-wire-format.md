# 17: Choose one line-break wire format for Rule edits

**What to build:** Make canonical Markdown newlines (`\n`) the one Rule write wire format; leave legacy `<br>` content literal on read and display (owner converts it manually during proofreading), never convert newlines to `<br>` on writes or bulk-migrate stored content, and pin the canonical write round trip with tests.

**Blocked by:** 14, 15, 16

**Status:** ready-for-agent

- [ ] Add one shared outgoing normalizer (e.g. `frontend/src/lib/contentText.ts`) that canonicalizes Rule content on write (`\r\n`/`\r` become `\n`); do not add read-side legacy `<br>` normalization or renderer tolerance.
- [ ] Writes: `frontend/src/lib/contentEditPayloads.ts` normalizes outgoing Rule content (including amend payloads) to canonical `\n` so request bodies never emit `<br>`; remove the reverse `toWireContent` (`\n` → `<br>`) conversion from `stores/content.ts`/seam. `updateRule` and `amendReleasedRule` saved-copy mirrors store canonical `\n`. `EditRuleDialog.vue` displays content directly and removes its per-dialog `.replaceAll('<br>', '\n')` workaround; proofreading edits save naturally as newlines.
- [ ] Read/render behavior: leave legacy stored `<br>` literal in memory and display until manually converted; `renderContent.ts` keeps raw HTML escaped/disabled with `breaks` handling newlines, and `plainRuleContentText` behavior remains sane.
- [ ] Invariants: canonical Rule wire/saved content is `\n`; no write path emits `<br>` or converts newlines to `<br>`; legacy stored `<br>` content is not auto-converted on read and renders literally until the owner converts it; no backend bulk migration/data-preservation code.
- [ ] Tests: add/update round-trip tests across `frontend/src/__tests__/content-manifest.spec.ts`/`content.spec.ts`/`content-comparison.spec.ts` (canonical newline content loads as newlines), `EditRuleDialog.spec.ts` (textarea shows newlines; submitted payload contains `\n` and no `<br>`), `content-mutation-cache.spec.ts`/`contentMutations.spec.ts` (update and amend payloads/saved copies mirror `\n`; CRLF input normalizes to `\n`), `renderContent.spec.ts` (newline content renders line breaks; raw HTML remains escaped/disabled), and any test currently pinning `<br>` wire output/saved copies. Update `useRetrofix` tests if they assert Rule content representation.
- [ ] Update docs: `docs/reference/backend.md` Rule fields (canonical Markdown newline source) and `docs/reference/frontend.md`/`stores.md`/`flows.md` line-break/editor behavior (writes use `\n`, legacy `<br>` left literal until manual conversion, no bulk migration). Do not modify `.scratch/next-features.md`.
- [ ] Verify with frontend `bun run test:unit -- --run`, `bun run type-check`, and `bun run lint`.
