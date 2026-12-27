# 01: ASL rule-image audit script

**What to build:** A local, untracked Python audit script beside the ASL extraction scripts that compares ASL rule `{{I:key}}` token uses with the local rule image files in both directions and prints a readable report grouped by module.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Script is local and untracked in the ignored ASL authoring-data directory and does not modify any authoring JSON, images, manifests, or logs.
- [ ] Reads all ASL module rules files declared by the ASL manifest and extracts `{{I:key}}` token uses per module, including key and source rule/occurrence context.
- [ ] Reports rule tokens with no corresponding `{key}.png` grouped by module as actionable missing files.
- [ ] Reports rule PNGs with no corresponding token use grouped by module as informational/unreferenced images (not errors).
- [ ] Reports tokens for known-unavailable source modules (O/P/Q/S) separately by module, outside the actionable missing list.
- [ ] Prints a human-readable stdout report with counts and paths; writes no JSON output.
- [ ] Exits 1 when actionable rule-image discrepancies exist, 0 otherwise; orphan/unreferenced images alone do not fail the run.
- [ ] Verified against current ASL data and with a temporary fixture containing a missing rule image and an orphan rule image.
