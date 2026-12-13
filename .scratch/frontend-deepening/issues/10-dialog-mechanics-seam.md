# 10: Dialog mechanics seam

**What to build:** Closing a dialog — Escape, X, Cancel, or a successful submit — behaves the same in every dialog, and global shortcuts never fire behind a modal.

**Why:** Six dialogs copy the same close, discard, and shortcut contract; shortcut blocking is opt-in at fifteen sites and two dialogs already render without it; the submit-to-error path is copied seven times.

**Blocked by:** 05: Authoring capabilities.

**Status:** needs-triage

- [ ] One dialog interface owns shortcut guarding, discard confirmation, cancel/escape/X handling, submit loading, and close-on-success.
- [ ] All six authoring dialogs use it; their copied close triads are deleted.
- [ ] Global shortcuts are blocked behind every modal, including the two that currently omit the guard.
- [ ] Submit failures still feed field errors back to the form.
- [ ] Release-conflict reload and release-note validation keep their current behaviour.
- [ ] Component tests pin open, close, dirty, and submit outcomes through the shared interface.
