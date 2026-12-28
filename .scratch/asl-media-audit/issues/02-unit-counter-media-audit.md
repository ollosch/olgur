# 02: ASL vehicle and ordnance counter-image audit

**What to build:** Extend the local ASL media audit script to verify vehicle and ordnance `counter_image` data against the local unit counter images in both directions, including expected back-side companions, and combine results with the rule-image audit.

**Blocked by:** 01: ASL rule-image audit script

**Status:** resolved

- [x] Reads the ASL vehicle and ordnance authoring JSON records and checks each record's `counter_image` front file under the ASL core unit image directory.
- [x] Checks the expected `{stem}_back.png` companion for every record's front image.
- [x] Reports records with no `counter_image` as actionable discrepancies.
- [x] Reverse-maps every unit image file back to records; treats `{stem}_back.png` as an expected companion of its front rather than an orphan when the front/record exists.
- [x] Reports unmatched/orphan unit front and back images separately by category.
- [x] Groups results by module/category with counts and paths in the same human-readable stdout report; no JSON output.
- [x] Combined run exits 1 when any actionable rule or unit discrepancy exists (including missing fronts, missing backs, and records without `counter_image`), 0 otherwise; orphan images alone do not fail the run.
- [x] Verified against current ASL data (all 795 records currently have fronts and backs -> clean unit result) and with a temporary fixture covering a missing front, missing back, record without `counter_image`, and orphan front/back images; real assets remain unchanged.

## Comments

Extended `backend/data/asl/scripts/audit_asl_media.py` with the combined vehicle/ordnance unit-counter audit. Verified against current ASL data: 795 records (547 vehicles, 248 ordnance), 0 missing fronts/backs/counter_image, 0 orphans, exit 0; rule audit unchanged. Temporary fixture confirmed missing front, missing back, record without counter_image, orphan front, and orphan back reporting with exit 1, and informational-only fixture exited 0. Read-only snapshots matched before/after.
