# 01: ASL rule-image audit script

**What to build:** A local, untracked Python audit script beside the ASL extraction scripts that compares ASL rule `{{I:key}}` token uses with the local rule image files in both directions and prints a readable report grouped by module.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Script is local and untracked in the ignored ASL authoring-data directory and does not modify any authoring JSON, images, manifests, or logs.
- [x] Reads all ASL module rules files declared by the ASL manifest and extracts `{{I:key}}` token uses per module, including key and source rule/occurrence context.
- [x] Reports rule tokens with no corresponding `{key}.png` grouped by module as actionable missing files.
- [x] Reports rule PNGs with no corresponding token use grouped by module as informational/unreferenced images (not errors).
- [x] Reports tokens for known-unavailable source modules (O/P/Q/S) separately by module, outside the actionable missing list.
- [x] Prints a human-readable stdout report with counts and paths; writes no JSON output.
- [x] Exits 1 when actionable rule-image discrepancies exist, 0 otherwise; orphan/unreferenced images alone do not fail the run.
- [x] Verified against current ASL data and with a temporary fixture containing a missing rule image and an orphan rule image.

## Comments

Implemented `backend/data/asl/scripts/audit_asl_media.py` (local untracked script under ignored `backend/data/`). Verified against current ASL data: 0 missing active rule images (607 uses / 606 distinct keys), 355 unreferenced images grouped by module (core 228, k 36, w 91), 144 unavailable uses / 143 distinct keys reported separately per module (o/p/q/s), exit 0. Temporary fixture with one missing image and one orphan confirmed exit 1, grouped context/paths, and no real asset changes.
