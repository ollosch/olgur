# 06: Rule-link render seam

**What to build:** Rendering content that contains Rule links needs only the content and the Module that owns it. A link is always styled and scoped correctly, because the caller can no longer omit half of the contract.

**Why:** Correct rendering currently needs a resolver option and a matching container attribute supplied by hand; a caller that supplies neither still renders a link, but with the wrong state and scope.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] One interface takes content plus the owning Module id and returns sanitized HTML.
- [ ] The interface emits the context the delegation layer reads; callers cannot supply a mismatched resolver.
- [ ] Link state — active, inactive, unavailable, error, ambiguous — is resolved inside that interface.
- [ ] Bookmark, history, and proofread surfaces render Rule links with the correct Module context.
- [ ] Plain Markdown rendering without a Module context still works for labels and titles.
- [ ] Strict Markdown and sanitizer guarantees are unchanged.
- [ ] Renderer tests go through the new interface.
