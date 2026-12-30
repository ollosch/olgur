# BCS Counter Extraction Reference

> **LLM REFERENCE — terse by design.** This guide documents how to extract a complete BCS counter sheet pair into the raw counter archive used as the authoring source for a Formation roster, compile the lean roster, and import it as `formation` Game data. The raw archive and roster manifest live locally beside the scans under `backend/data/bcs/Counters/` and are gitignored; only this guide, the compiler implementation/tests, and the tracked compiler fixtures under `backend/tests/Fixtures/formations/` are committed. Generic Game data/import mechanics live in [backend.md](backend.md); roster validation and the manager UI live in [frontend/formation-manager.md](frontend/formation-manager.md).

## Workflow

1. **Collect the sheet scans.** One game has a front scan and a back scan for each sheet pair (e.g. `arracourt_front.jpg`, `arracourt_back.jpg`). Register each pair in the archive's `sources` array with a stable `id` (`sheet-1`, `sheet-2`, …), `front`, and `back` file names relative to the archive file's directory. A game with multiple sheet pairs uses multiple `sources` entries and gives every counter the matching `sheetId`.
2. **Crop before reading.** Never load the whole high-resolution scan into a long-lived context repeatedly. Split each scan into rows/quadrants or per-counter crops under `/tmp/opencode/...` (or delegate cropping/reading to subagents), read one row at a time, and transcribe into the working JSON. Keep crops out of the repository.
3. **Orient front vs back.** The back sheet is **mirrored horizontally** relative to the front: in Arracourt, front Allied counters are on the right half while back Allied counters are on the left half, and columns are reversed. Rows stay top-to-bottom (allow a small scan y-offset). Map each front counter to its back by row and reversed column. Some counters are single-sided: their reverse cell is blank, so `back` is `null`.
4. **Ignore non-counter content.** The top row of a sheet may contain informational counters (e.g. Turn, Weather/Game Turn) and formation activation markers. Formation activation markers are not unit/HQ/Combat Trains counters and belong in no archive record. Exclude **all markers**, including Support markers, Objective/March Objective, MSR Blocked, Turn, Weather, fatigue, and top-row informational counters. The archive covers only `unit`, `hq`, and `combat-trains` counters.
5. **Classify every counter** as exactly one of:
   - `unit` — a combat or independent unit with steps, a NATO symbol, and printed values (including static units and single-sided Support-only units). Its `id` matches the roster unit/independent id.
   - `hq` — a Formation HQ. Has a Command Radius, Arty Points burst, formation bar, and a Used-side reverse with activation-roll die pips and truck MA. Its `id` is `<formationId>-hq`. Excluded from roster `units`.
   - `combat-trains` — a Formation Combat Trains counter with an arrow above a two-wheeled wagon symbol; reverse is the Ghost side (red slash over formation name). Its `id` is `<formationId>-combat-trains`. Excluded from roster `units`.
6. **Count and reconcile every piece** on each sheet pair before writing the archive. Verify counts by `kind`, no duplicate ids, every roster unit/independent id present plus every `<formationId>-hq` and `<formationId>-combat-trains`, every counter has `sheetId`, and every record's formation references exist in the manifest. For Arracourt the sheet pair contains 138 archive counters: 108 `unit` (103 formation units + 5 independents), 15 `hq`, and 15 `combat-trains`.
7. **Spot-review** all HQs/Combat Trains and a representative sample of unit fronts/backs against the scans after assembly. Validate the JSON with a script (`jq`/Python) for schema fields, counts, duplicates, and roster mapping; record the output in the ticket report.

## Raw archive shape

`backend/data/bcs/Counters/<game>_counters.json`:

```json
{
  "rosterId": "arracourt",
  "sources": [
    { "id": "sheet-1", "front": "arracourt_front.jpg", "back": "arracourt_back.jpg" }
  ],
  "counters": [
    {
      "id": "773-td-bn",
      "kind": "unit",
      "sheetId": "sheet-1",
      "sideId": "allies",
      "formationId": "79-inf-div",
      "name": "773 TD Bn",
      "front": {},
      "back": null
    }
  ]
}
```

- The raw archive is authoring-only: it is not imported by Laravel, is not read by the frontend, and has no runtime parser. Only the compiled lean roster is imported.
- It covers `unit`, `hq`, and `combat-trains` counters (no markers) with envelope fields `id`/`kind`/`sheetId`/`sideId`/`formationId`/`name` and front/back side objects holding printed combat values, raw `av.type` (including `light`), and per-side `breakthrough`.
- `id` matches the roster unit id for `unit` counters, `<formationId>-hq` for HQs, and `<formationId>-combat-trains` for Combat Trains.
- `formationId` is `null` for independents.
- `front`/`back` are side objects; a blank/single-sided reverse is `null`.
- Keep counters in a deterministic order (the roster/scan order) so the compiler preserves `units` order within a Formation.

## Side object

The compiler reads only the compilation-relevant fields from side objects (unit `steps`, `av`, `supportLabeled`, `static`, and HQ front `intrinsicArtillery`); the remaining raw-only fields below are preserved for future features and are not validated at compile time.

Each `front`/`back` side object holds:

| Field | Convention |
|---|---|
| `designation` | Printed unit/formation designation (e.g. `773`, `1/137`, `I/15`, `200 '88'`, `11Pz`, `CCA/4`). |
| `parentFormation` | Vertical right-hand formation ID printed on the counter (e.g. `79 Inf`, `35 Inf`, `11Pz`); `null` if none (independents, some Combat Trains). |
| `unitSize` | Printed size mark near the symbol: `I`, `II`, `III`, `II(-)`, `II(+)`, `x`, `xx`, `xx(-)`; `null` if not printed. |
| `symbol` | Branch/NATO symbol token (`armor`, `armored-infantry`, `infantry`, `recon`, `engineer`, `td`, `assault-gun`, `artillery`, `security`, `pioneer`, `flak`, `static`, `hq`, `combat-trains`, `combat-trains-ghost`). |
| `hard` | `true` when the unit symbol box background is yellow; `false` for white/Not Hard. Non-unit counters false. |
| `steps` | Printed steps-available box value on unit sides; `null` for HQ/Combat Trains. |
| `av` | `{ "value": number, "type": "red" \| "limited" \| "light" \| "standOff" }` or `null` when no AV number is printed. |
| `actionRating` | Printed Action Rating (superscript on AV units or AR on infantry); `null` when not printed (e.g. Support faces). |
| `range` | Explicit printed Range; when the range subscript is omitted, use `1`. For non-AV sides use `1`. |
| `movement` | `{ "value": number, "mode": "tac" \| "leg" \| "truck" }` or `null` (Support faces, HQ front, Combat Trains). |
| `assaultCapable` | `true` when the printed Assault Arrow (small white arrow immediately left of the bottom values) is present; false on Support faces. |
| `breakthrough` | `true` only when the Breakthrough Armor symbol flag is printed. All Arracourt records are `false`; kept raw-only until a runtime feature needs it. |
| `supportLabeled` | `true` when the large white `Support` text is printed across the bottom. |
| `static` | `true` when the static symbol is printed (Arracourt: `959 Sec Static Bn`). |
| `commandRadius` | HQ Command Radius number (top-left on HQ front and Used side); `null` for non-HQ. |
| `intrinsicArtillery` | HQ Arty Points burst value (missing printed value = `0`); `null` for non-HQ. |
| `activationRoll` | Used-side HQ activation-roll die-pip count (1–6); `null` on the unused HQ front and for non-HQ. |

## Counter conventions

### Values and AV colour

BCS unit fronts print a value strip along the bottom. For AV units the left-hand large number is the **Armor Value (AV)**; its fill/outline determines the Support type:

- **Red AV** — solid red fill with white outline → `av.type: "red"` → roster `supportType: "red"`.
- **Limited AV** — hollow/outline number (black outline, counter background visible inside) → `av.type: "limited"` → roster `supportType: "limited"`.
- **Light AV** — solid white fill → raw `av.type: "light"`; the compiler normalizes it to roster `supportType: "limited"` (BCS 1.5e).
- **Stand-Off AV** — solid black fill with white outline → `av.type: "standOff"` → roster `supportType: "standOff"`.

The AV's **Range** is the small subscript immediately to its right; if no subscript is printed, Range is `1`. **Action Rating** is the superscript above/beside it. The large right-hand number is **Movement Allowance (MA)** with its mode colour: red = `tac`, white = `leg`, black = `truck`. Do not confuse the white Range digit on a Support side with a Light AV number: a Support face prints AV (and Range if >1) but no AR/MA.

Infantry/other non-AV units print AR plus a yellow-backed MA (Leg/Truck/Tactical by colour) and no AV number. Static units use the static loop symbol and a circle value.

### Hard and Breakthrough symbols

- **Hard:** yellow background inside the unit symbol box (`hard: true`); white symbol background = Not Hard (`false`).
- **Breakthrough Armor:** a special symbol property on AV units, independent of AV colour/Support type. It is recorded as a per-side `breakthrough` boolean. Arracourt has none (`false`); it remains raw-only.

### Support faces and Support-only units

A **Support** face is identified by the large white `Support` text across the bottom. It shows only the Support AV (and Range if printed); AR/MA are absent, `assaultCapable: false`, and `supportLabeled: true`.

- A unit with a Support-labelled face and **no regular (non-Support-labelled) face** is **Support-only**: this covers single-sided units (blank reverse) and units whose faces are Support-labelled on both sides. Its roster record has `supportOnly: true`.
- A two-sided unit with one regular face and one Support-labelled face is **not** Support-only (`supportOnly: false`).
- The side object's AV type drives roster `supportType`: prefer the Support-labelled side's AV type, else the front AV type, else the back AV type. Normalize `light` → `limited`. Every `hasAv: true` roster unit/independent must end with a valid `supportType` (`red`, `limited`, `standOff`); non-AV units have no `supportType`.

### HQs

HQ **front** = unused side: big **Command Radius** top-left, size mark, branch symbol, orange **Arty Points** burst value = Formation `intrinsicArtillery`, formation ID and colour bar. The **back** = Used side: white band with activation-roll die pips (`activationRoll` = pip count), Command Radius, Arty Points (same value), formation ID/colour bar, and truck **MA** (large black number → `movement: { value, mode: "truck" }`). HQs have no steps and are excluded from roster `units`; only the HQ front `intrinsicArtillery` is compiled into the Formation's fixed `intrinsicArtillery` (missing value = `0`).

### Combat Trains

Combat Trains show a horizontal arrow above a two-wheeled wagon symbol and the Formation ID/colour bar. Front is regular (`symbol: "combat-trains"`); back is the Ghost side with a red slash over the formation name (`symbol: "combat-trains-ghost"). They have no steps/values/AV/CR/artillery/activation roll and are excluded from roster `units`.

### Static units

A Static unit prints the static loop/circle symbol; record `static: true` on that side. The roster `static` flag is true if either side is Static, and static independents cannot be assigned to a Formation.

### Multiple sheet pairs

If a game ships more than one front/back scan pair, add each pair to `sources` and set each counter's `sheetId` to the matching `sources[].id`. The archive schema, manifest, compiler, and this workflow are game-agnostic; Arracourt uses one pair (`sheet-1`).

## Roster manifest

`backend/data/bcs/Counters/<game>_roster_manifest.json` holds authoring metadata that is not inferred from scans:

```json
{
  "id": "arracourt",
  "name": "Arracourt",
  "counterArchive": "arracourt_counters.json",
  "sides": [
    {
      "id": "allies",
      "name": "Allies",
      "formations": [
        { "id": "2-cav-grp", "name": "2 Cav Grp", "color": "#c67653" }
      ]
    }
  ]
}
```

Formation colours (`#rrggbb` hex) and display names are authoring metadata and must be preserved from the existing roster. `counterArchive` resolves relative to the manifest file's directory. The compiler validates the manifest envelope: non-empty roster `id`/`name`, non-empty `counterArchive` and `sides`, unique non-empty side and formation ids, non-empty formation names, and valid formation colours; each side's `formations` must be an array (it may be empty).

## Compiling the roster

Run the reusable compiler:

```bash
docker exec olgur-workspace-1 php artisan formations:compile
```

Defaults: manifest `data/bcs/Counters/arracourt_roster_manifest.json`, output `data/bcs/arracourt_formations.json`; argument and `--output` paths are relative to the backend root unless absolute. Pass another manifest path as the argument and `--output=` to target another game/file. The compiler reads the manifest and its `counterArchive`, writes canonical pretty-printed JSON with a trailing newline as a list of roster records, joins counters by `formationId`, builds Formation `units` from `kind: "unit"` counters in archive order, builds side `independents` from `formationId: null` unit counters in archive order, preserves manifest order for sides/formations, excludes HQs and Combat Trains from tracked units, and derives `steps` (front, validating matching back steps when present), `hasAv`, `supportOnly`, `static`, `supportType`, and Formation `intrinsicArtillery` (from the Formation HQ front; missing = `0`). Roster unit keys are `id`, `name`, `steps`, `hasAv`, `supportOnly`, `static`, plus `supportType` only for AV units; the command prints `Compiled <name> (<n> units, <m> formations) to <outputPath>.` on success. `formations:compile` refuses to run when the application environment is `production`: it prints an error and exits non-zero before reading the manifest or counter archive or writing output; there is no override flag. It fails loudly (throws `DomainException`; command exits non-zero with the message) on missing/unparseable/invalid manifest or archive data, `rosterId`/manifest id mismatch, duplicate source/counter/side/formation IDs or duplicate HQ per formation, unknown/mismatched side/formation references, missing Formation HQ counters, missing required envelope/counter fields (`front`/`back` and their required unit/HQ fields), invalid colour/steps/AV values or unknown AV types, Support-labelled sides without AV, malformed flags, or front/back step mismatches.

## Runtime Roster Import

- Only the compiled lean roster is imported as `formation` Game data. For BCS, `backend/data/bcs/<game>_formations.json` (e.g. Arracourt) is referenced by the BCS `index.json` `formations` key.
- Every module definition may declare a `formations` file (also nestable under a module `data` object); it imports a list of roster records through the generic `formation` Game data path. Each record needs `id`/`name` and becomes slug `formation-<id>`.
- Each roster contains ordered `sides` with `id`, `name`, `formations`, and `independents`.
- Each formation carries `id`, `name`, counter-bar `color` (`#rrggbb`), fixed `intrinsicArtillery` (non-negative integer), and `units`.
- Each unit and independent carries `id`, `name`, `steps`, `hasAv`, `supportOnly`, `static`, and — for AV units only — `supportType` (`red` | `limited` | `standOff`; non-AV units omit it).
- HQs, Combat Trains, printed combat values, and Breakthrough flags are not part of the runtime roster.
- The backend stores the roster opaquely; the frontend owns roster validation (`frontend/src/tools/formation-manager/lib/formationRoster.ts`).
- `import:game` and `GameImporter::execute()` refuse to run in production, reporting an error and failing before loading the import manifest or writing to the database; there is no override flag.
- BCS systems use module-local rule numbering (`global_rule_numbers: false`).

## Key Files

- Extraction/compiler: `backend/app/Services/FormationRosterCompiler.php`, `backend/app/Console/Commands/CompileFormations.php`
- Tests/fixtures: `backend/tests/Feature/FormationRosterCompilerTest.php`, tracked fixtures under `backend/tests/Fixtures/formations/` (not the gitignored BCS data)
- Runtime roster/manager: `backend/app/Services/Import/ModuleDataImporter.php`, `backend/app/Models/GameDatum.php`, `frontend/src/tools/formation-manager/lib/formationRoster.ts`, `frontend/src/tools/formation-manager/lib/formationState.ts`
