# 01: Counter extraction guide and Arracourt counter archive

**What to build:** Write the reusable BCS counter-extraction guide and extract the full Arracourt raw counter archive (units, HQs, Combat Trains; no markers) plus its roster manifest.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Create `docs/reference/bcs-counter-extraction.md` documenting HOW to extract counters for any BCS game: use subagents/crops to avoid context flooding; front/back mirrored layout; ignore top-row informational counters; exclude all markers (including Support markers); classify counters as `unit`, `hq`, or `combat-trains`; count and reconcile all pieces on each sheet pair; blank reverse = `null`.
- [ ] Document all field conventions: printed designations/names/ids mapping; front/back side fields; steps; AV value and AV colour/type (Red = red AV, Limited = outline, Light = white, Stand-Off = black); Support-label side detection and Support-only determination; range omitted = 1; AR; MA value and mode colours (red Tac, white Leg, black Truck); Hard yellow symbol flag; Breakthrough Armor symbol flag; assault arrow; HQ Command Radius/intrinsic artillery/Used-side activation roll/truck MA; Combat Trains regular/ghost sides; `static`; `sheetId` and multi-pair `sources`.
- [ ] Create `backend/data/bcs/Counters/arracourt_counters.json` (local/gitignored) with top-level `rosterId`, `sources` (`sheet-1` front/back scans), and exactly 138 counters: 108 `unit` (including independents), 15 `hq`, 15 `combat-trains`; include `sheetId` and all side fields including `breakthrough: false` where applicable; no markers and no top-row informational counters.
- [ ] Create `backend/data/bcs/Counters/arracourt_roster_manifest.json` with roster id/name, `counterArchive: "arracourt_counters.json"`, and sides/formations (`id`, `name`, `color`) preserving existing roster metadata.
- [ ] Verify data integrity: valid JSON; counts by kind; every existing roster unit/independent id mapped plus `<formationId>-hq` and `<formationId>-combat-trains`; spot-review all HQs/Combat Trains and a representative sample of unit fronts/backs against scans.

## Testing

- Validate the archive/manifest with a script (`jq`/Python) for schema fields, counts, duplicate IDs, and complete roster mapping; record the validation output in the ticket report.
- Data files are gitignored/local-only; do not commit them, and do not make automated tests depend on them.

## Out of scope

- Markers or Support marker counters.
- Extracting the three future BCS games.
- Implementing the roster compiler (ticket 02) or runtime import.
