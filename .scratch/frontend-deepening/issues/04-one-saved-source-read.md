# 04: One saved-source read

**What to build:** Reading a saved content source and comparing a released Rule with its draft use one precedence, so a back-edit can never disagree with the reader about what the saved copy says.

**Why:** The source-aware loader was extracted, then the comparison path copied its cached-to-network order, version matching, and line-break normalization instead of calling it.

**Blocked by:** 03: One source truth.

**Status:** resolved

## Approach

`content.ts` gets one private read, `readSourceKind<T>(systemId, moduleId, source, adapter, { signal, isStale })`, that owns the saved-copy-versus-network precedence for one source and content kind. It returns a typed result:

- `{ ok: true, items }` — the saved copy or a permitted network read;
- `{ ok: false, reason: 'unavailable' }` — the source has no content for the Module (no manifest entry);
- `{ ok: false, reason: 'missing' }` — no saved copy and this reader may not download one;
- `{ ok: false, reason: 'failed' }` — a permitted read failed;
- `{ ok: false, reason: 'stale' }` — the run was superseded or cancelled.

The ladder inside the read, unchanged from `loadContentKind`:

1. **Draft:** the cached Draft copy (readable without current server permission), then a permitted `content.view_draft` endpoint read; no copy and no permission is `missing`. It never reads Released.
2. **Released for a device-only Module:** the cached Released copy only when its `version_id` matches the manifest, otherwise `missing`; never the network.
3. **Released for a read-only reader:** the cached Released copy, otherwise `missing`; never the network.
4. **Released for an online reader:** no manifest content is `unavailable`; a version-matched cached copy wins; otherwise the manifest URL while `content.view_released` is granted. A failed or malformed body is `failed`.

Each caller keeps its own guard and staleness predicate: the loader additionally stops when the reader changes source (and when a Draft read loses readability), while the comparison adds the caller's cancellation signal. The loader maps the result to write/clear-failure/record-failure; the comparison maps it to a snapshot and a draft-or-null.

Version matching moves to one `isCurrentRelease(cached, moduleId)` predicate used by the device-only and permitted-Release steps. Line-break conversion moves to one `toDisplayContent` / `toWireContent` pair used by the Rule normalizer, `updateRule`, the comparison, and the amendment write.

Duplication found in the code:

- `ContentKind` was declared in both `content.ts` and `cacheStore.ts`; `cacheStore` also declared `CONTENT_KINDS` and `draftEndpoint`, which rebuilt the same Draft collection URLs the adapter table declared via `draftUrl`. The adapter table did **not** already own these once: it owned the reader read, while the cache sync path duplicated the kind list and URL pattern. Consolidated in `frontend/src/lib/contentKinds.ts`: adapters keep a `draftUrl` that delegates to the shared builder, and `syncDraftSystem` uses the same builder.
- The comparison copied the Released-then-Draft cache/network order, the `cached.versionId === entry.version_id` match, the read-only/permission checks, and `<br>` → newline conversion. It now calls `readSourceKind` for both sources, so its device-only, read-only, and permission decisions are the reader's.
- `content.split('<br>').join('\n')` appeared in the Rules normalizer, `updateRule`, and twice in the comparison; the inverse appeared in `amendReleasedRule`. Both directions are now one helper each.

The read stays private to `content.ts` (the content-kinds seam is already extracted as a loader plus adapters; this is the shared implementation behind it, not a new seam). Deleting `readSourceKind` forces both callers to re-own the precedence, version match, and source-failure mapping.

- [x] One read returns saved or network items, or a typed failure, for a given source and content kind.
- [x] The loader and the Rule comparison both call that read.
- [x] Version matching and line-break normalization are written once.
- [x] Draft content kinds and Draft URL construction are declared once.
- [x] Per-kind adapters still own their URLs, normalizers, and target maps.
- [x] Comparison tests assert comparison outcomes; the read ladder is pinned once.
- [x] No change to what the reader displays.

## Comments

- `readSourceKind` is the one saved-source read behind both `loadContentKind` and `fetchRuleComparison`. It keeps the caller's signal and staleness predicate so the loader still stops on a source change and the comparison still aborts on the editor's signal; a `stale` result records no load failure.
- The reader's displayed behaviour is unchanged: all loader branches (cached Draft, permitted Draft, device-only Released, read-only Released, permitted Released) keep their order, permission checks, version match, and failure reporting. The full suite passes unchanged except for the comparison hardening below.
- The comparison now uses the reader's decisions instead of its own copy: it never fetches a device-only Module's manifest URL (a mismatched device copy returns `null`), and it does not compare a saved Released copy when the account lacks `content.view_released`. Both cases were unreachable through the current editor gates, but they were exactly the source-policy copies this ticket removes. Three comparison specs pin them; the rest still assert comparison outcomes.
- `lib/contentKinds.ts` declares `CONTENT_KINDS`, `ContentKind`, and `draftCollectionUrl` once. The reader's adapters keep `draftUrl` (delegating), `manifestUrl`, normalizers, and target maps; `cacheStore` no longer redeclares the kind union or Draft route.
- Line breaks: `toDisplayContent` (`<br>` → newline) is used by `normalizeRules`, `updateRule`, and both comparison text fields; `toWireContent` is the inverse used by `amendReleasedRule`.
- Deletion test: removing `readSourceKind` forces `loadContentKind` and `fetchRuleComparison` to each re-own the cache order, permission branches, and `isCurrentRelease`, so the read earns its keep.
- Docs updated: `docs/reference/frontend/stores.md` and `docs/reference/frontend/flows.md`.
- Checks: `bunx vitest --run` (846 passed), `bun run type-check`, `bun run lint`.
