# 02: ASL vehicle and ordnance counter-image audit

**What to build:** Extend the local ASL media audit script to verify vehicle and ordnance `counter_image` data against the local unit counter images in both directions, including expected back-side companions, and combine results with the rule-image audit.

**Blocked by:** 01: ASL rule-image audit script

**Status:** ready-for-agent

- [ ] Reads the ASL vehicle and ordnance authoring JSON records and checks each record's `counter_image` front file under the ASL core unit image directory.
- [ ] Checks the expected `{stem}_back.png` companion for every record's front image.
- [ ] Reports records with no `counter_image` as actionable discrepancies.
- [ ] Reverse-maps every unit image file back to records; treats `{stem}_back.png` as an expected companion of its front rather than an orphan when the front/record exists.
- [ ] Reports unmatched/orphan unit front and back images separately by category.
- [ ] Groups results by module/category with counts and paths in the same human-readable stdout report; no JSON output.
- [ ] Combined run exits 1 when any actionable rule or unit discrepancy exists (including missing fronts, missing backs, and records without `counter_image`), 0 otherwise; orphan images alone do not fail the run.
- [ ] Verified against current ASL data (all 795 records currently have fronts and backs -> clean unit result) and with a temporary fixture covering a missing front, missing back, record without `counter_image`, and orphan front/back images; real assets remain unchanged.
