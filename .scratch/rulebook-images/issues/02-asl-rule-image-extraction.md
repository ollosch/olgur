# 02: ASL Rule image extraction

**What to build:** A local, untracked extraction pipeline that renders ASL Rule images from `backend/data/asl/PDF/eASLRB.pdf` into per-system storage with a manifest and warning/error log.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Create a local untracked script under `backend/data/asl/` that composites/renders rule-proper illustrations at 300 dpi as transparent RGBA PNGs, tightly cropped to artwork plus printed labels/callouts/overlaid counters, preserving PDF-drawn fills. Extract all chapters present in the PDF: A–H, J, K, F, and W (core/F under module `core`, K under `k`, W under provisional `w`).
- [ ] Keep exact `{{I:key}}` token keys as filenames. For rule-proper illustrations without a token, derive a deterministic filename from the rule number where the illustration occurs plus `_n` when needed (fall back to page-based name + warning when unresolved). Extract unreferenced rule illustrations (including F/W) even if tokens do not exist yet.
- [ ] Exclude cover/intro/index/TOC art, page headers/footers, per-chapter header emblems, decorative chapter furniture; exclude Chapter H per-entry vehicle/ordnance counter thumbnails (ticket 03 owns them) while keeping other Chapter H rule illustrations.
- [ ] Write PNGs under `backend/storage/app/private/images/asl/{module}/rules/`. Write a local manifest (source PDF, page, bbox, key/filename, module) and log warnings/errors for ambiguous, unmatched, or missing images.
- [ ] Log P/O/Q/S token uses as unavailable because those chapters are absent from `eASLRB.pdf`; do not invent their images. Do not commit scripts, manifests, logs, or images.

## Testing

- Script/dry-run report proves every extracted image has a manifest entry and every warning/error is logged; spot-check representative chapters (A.0.12 counters, A.10.9 rout example, F, K, W).
- No tracked repo files should change.

## Out of scope

- Inserting new tokens into rules JSON.
- Unit counter images and Tank Tool (tickets 03/04).
- BCS/ZOC-Bond images (tickets 05/06).
