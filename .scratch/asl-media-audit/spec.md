# ASL Media Asset Audit Script

Status: ready-for-agent
Type: spec
Date: 2026-12-27
Source: Grilling session 1 covering rule-image rendering (already complete) and the ASL media audit script.

## Problem Statement

Rule image rendering already works: `{{I:key}}` tokens resolve through the generic per-system image endpoint and locally extracted PNGs exist. However, there is no quick way to verify that the ASL rule image tokens and the local rule image files still agree, or that the ASL vehicle and ordnance records and their local unit counter images still agree. Drift is discovered only when a broken image appears in the UI or when an orphan asset is noticed by hand. Running a manual audit across hundreds of rules and hundreds of vehicle/ordnance records is impractical.

## Solution

Add a small local, untracked Python audit script beside the existing ASL extraction scripts. It scans ASL authoring JSON and the local ASL image storage in both directions, grouped by module and category, and prints a readable report with counts and paths:

- Rule `{{I:key}}` tokens with no corresponding rule PNG, and rule PNGs with no corresponding token use.
- Tokens belonging to known-unavailable ASL source chapters (P/O/Q/S) reported separately by module rather than mixed into actionable missing files.
- Vehicle and ordnance records with a missing front counter image, missing expected `_back.png` companion, or no `counter_image`, and orphan unit images with no matching record.
- A human-readable stdout report with no JSON output; exit status 1 when any actionable discrepancy exists, 0 otherwise.

## User Stories

1. As a maintainer, I want to run one local script against the ASL authoring data and local image storage, so that I can detect media drift without starting the application or querying the database.
2. As a rule proofreader, I want every rule `{{I:key}}` token whose module has no matching rule PNG listed with its module and source context, so that I can find missing illustrations quickly.
3. As a maintainer, I want every rule PNG that no rule token references listed separately as informational, so that I can distinguish expected unreferenced illustrations from broken links.
4. As an editor, I want tokens from P/O/Q/S modules (whose source PDFs are absent) summarised separately by module, so that known unavailable images do not obscure actionable missing files.
5. As a proofreader, I want missing rule-image results grouped by module, so that I can work through one chapter or module at a time.
6. As a maintainer, I want every vehicle record whose `counter_image` front file is missing listed, so that I can restore or re-extract the counter art.
7. As a maintainer, I want every vehicle/ordnance record whose expected `_back.png` companion is missing listed, so that front/back pairing stays complete.
8. As a maintainer, I want every vehicle/ordnance record with no `counter_image` listed, so that gaps in unit counter extraction are visible.
9. As a maintainer, I want every unit counter image file with no matching vehicle or ordnance record listed as an orphan (including orphan back images), so that stale assets are identifiable.
10. As a maintainer, I want the report grouped by module and category with clear counts and paths, so that the output is scannable and actionable.
11. As a maintainer, I want the script to exit non-zero only when actionable discrepancies exist, so that I can use its exit status manually or in local automation.
12. As a maintainer, I want the script to be read-only with respect to authoring JSON, images, manifests, and logs, so that running an audit cannot change source data.
13. As a maintainer, I want the script kept local and untracked beside the extraction scripts, so that no copyrighted assets or local workflow artifacts enter git.
14. As a maintainer, I want rule-image rendering to remain unchanged, because it already works end to end.

## Implementation Decisions

- Rule-image rendering is complete and out of scope; no frontend or backend endpoint changes are required.
- The audit is ASL-only. It reads the ASL authoring JSON files and the local ASL image storage filesystem; it does not query the database or API. Other systems are out of scope because their rules do not yet use manual image tokens.
- The script is a local untracked Python script placed beside the ASL extraction scripts in the ignored ASL authoring-data directory. It contains no copyrighted data and is not committed.
- Rule-image audit:
  - Read every ASL module rules file declared by the ASL manifest and extract `{{I:key}}` token uses per module.
  - Expected rule image filename is `{key}.png` in that module's rule image directory.
  - Report missing files (token exists, file missing) grouped by module, including key and source rule/occurrence context where available.
  - Reverse-map every PNG in the rule image directories back to token keys and report unreferenced images as informational/unreferenced (not errors), grouped by module.
  - Report tokens for known-unavailable source modules (O/P/Q/S, whose PDFs/chapter pages are absent) in a separate per-module summary section rather than the actionable missing list.
- Vehicle/ordnance audit:
  - Read the vehicle and ordnance authoring JSON records.
  - For each record, check `counter_image` front file under the ASL core unit image directory, the expected `{stem}_back.png` companion, and whether `counter_image` is present at all.
  - Reverse-map every file under the unit image directory back to records; treat `_back.png` as an expected companion of its front rather than an orphan when the front/record exists; report unmatched fronts/backs as orphan images.
  - Classify missing fronts, missing backs, and records without `counter_image` as actionable; orphan images are reported separately.
- Output is human-readable stdout grouped by module/category with counts and paths. No JSON output is produced.
- Exit status is 1 when any actionable discrepancy exists (missing referenced rule image, missing unit front/back, record without `counter_image`), and 0 otherwise. Informational/unreferenced and orphan entries are still printed but do not by themselves make the run fail.
- The script never modifies data, images, manifests, or logs.

## Testing Decisions

- This is a local untracked utility, so no tracked application test suite is required.
- Verify the script by running it against the current ASL data and image set: unit audit should be clean (every current vehicle/ordnance record has front and back images), rule audit should group missing/unreferenced images by module, and known-unavailable O/P/Q/S tokens should appear in their separate per-module section.
- Verify exit codes and reporting with a temporary fixture/copy containing at least one missing rule image, one orphan rule image, one missing front, one missing back, one record with no `counter_image`, and one orphan unit image; do not mutate the real assets for testing.
- Verify the script leaves all authoring JSON, images, manifests, and logs unchanged after running.
- Prior art: the existing ASL extraction scripts live locally in the ignored data directory and write local manifests/logs; this script follows the same local-tooling convention without writing outputs.

## Out of Scope

- Changing rule-image rendering, the generic media endpoint, or extraction pipelines.
- Other systems (BCS, ZOC-Bond, and others).
- Extracting missing images, deleting orphan files, or automatically editing authoring JSON.
- JSON output or a tracked CLI/Artisan command.
- Checking database/imported content or manifests instead of authoring JSON + storage.
- Committing any script, manifest, log, or image asset.

## Further Notes

- Current unit counters are complete: 547 vehicles + 248 ordnance = 795 records, with 795 front and 795 back PNGs.
- ASL rule images currently cover 606 active token keys; P/O/Q/S tokens (144 uses / 143 distinct keys) are known unavailable because their source chapters are absent.
- Back-side counters remain local assets (`{slug}_back.png`); the Tank Tool detail view will display them beside the front later (separate work).
