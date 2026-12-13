# 17: Read back-edit comparisons through the source seam

**What to build:** Add one comparison operation that returns the Released text and Live draft text for a Rule by stable id, using the reader session, cache/network adapters, and cancellation. `RetrofixEditor` keeps the comparison UI and submits the chosen correction.

**Why:** The reader holds one source, but `useRetrofix` reads around it: it fetches the manifest URL and the Live draft with no session signal, bypasses the cache adapter, and falls back to the displayed Rule — which can be the Released Rule in Release mode. Its own comment says that fallback would make the comparison meaningless.

**Files:** `frontend/src/composables/useRetrofix.ts`, `frontend/src/components/versions/RetrofixEditor.vue`, `frontend/src/stores/content.ts`, cache/source adapters.

**Blocked by:** 15: Stop exporting the reader-session protocol

**Status:** resolved

**Recommendation:** Worth exploring

- [x] One comparison operation returns the Released snapshot text and the current Live draft text for a Rule by stable id.
- [x] Both reads use the active reader session signal and the existing cache/network adapters; no direct manifest URL bypass remains.
- [x] Abandoning the editor cancels both reads and no late response mutates the editor.
- [x] The displayed Rule is never used as a wrong-source fallback for the comparison.
- [x] Divergence and amendment submission are tested without mounting the full editor where practical.
- [x] The editor still applies the amendment or draft fix explicitly; no automatic back-propagation is introduced.


## Comments

Back-edit comparison is now one content-store operation: `fetchRuleComparison(systemId, moduleId, ruleId, { signal? })` returns `{ released: { snapshotId, content }, draft: { rule, content } | null, expectedRevision } | null`. It runs inside the reader session (combined with an optional caller signal) and uses the cache/network adapters: Released is read from the cached copy only at the manifest's current `version_id`, otherwise through the permitted manifest URL; Live is read cache-first then through the permitted Live endpoint. Both are matched by stable Rule id, `<br>` is normalized, the Released snapshot `id` is retained for the amend `entity_id`, and `expectedRevision` comes from the manifest. A missing/unreadable Released snapshot yields no comparison; the displayed Rule is never used as a wrong-source fallback.

`useRetrofix` now only calls that operation for `loadReleasedContent()`, keeps the divergence/loading/error UI state, captures the snapshot id and Live draft Rule, and exposes `cancel()` plus `hasDraft`. `cancel()` aborts both reads and a generation guard drops any late response; the editor calls it on unmount. `applyAmendment` and `applyDraftFix` remain explicit submissions, with no automatic back-propagation. The editor keeps its single/dual layout and port-to-draft option; when no Live draft is readable it explains that only the Released version will be amended. The `manifestRulesUrl` prop and its dialog pass-through are removed.

New `content-comparison.spec.ts` covers matching-cache Released, version-mismatch network fall-through, Live cache/network, missing/unreadable Released, no displayed-Rule fallback, snapshot id/revision capture, external cancellation, and session supersession. `useRetrofix.spec.ts` was rewritten around the comparison seam for divergence, loading/failure, cancel/supersession, and explicit amendment/draft submissions. Frontend tests (840), type checking, oxlint, eslint, and formatting pass.
