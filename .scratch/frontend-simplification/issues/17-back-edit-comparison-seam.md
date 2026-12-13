# 17: Read back-edit comparisons through the source seam

**What to build:** Add one comparison operation that returns the Released text and Live draft text for a Rule by stable id, using the reader session, cache/network adapters, and cancellation. `RetrofixEditor` keeps the comparison UI and submits the chosen correction.

**Why:** The reader holds one source, but `useRetrofix` reads around it: it fetches the manifest URL and the Live draft with no session signal, bypasses the cache adapter, and falls back to the displayed Rule — which can be the Released Rule in Release mode. Its own comment says that fallback would make the comparison meaningless.

**Files:** `frontend/src/composables/useRetrofix.ts`, `frontend/src/components/versions/RetrofixEditor.vue`, `frontend/src/stores/content.ts`, cache/source adapters.

**Blocked by:** 15: Stop exporting the reader-session protocol

**Status:** ready-for-agent

**Recommendation:** Worth exploring

- [ ] One comparison operation returns the Released snapshot text and the current Live draft text for a Rule by stable id.
- [ ] Both reads use the active reader session signal and the existing cache/network adapters; no direct manifest URL bypass remains.
- [ ] Abandoning the editor cancels both reads and no late response mutates the editor.
- [ ] The displayed Rule is never used as a wrong-source fallback for the comparison.
- [ ] Divergence and amendment submission are tested without mounting the full editor where practical.
- [ ] The editor still applies the amendment or draft fix explicitly; no automatic back-propagation is introduced.
