# ASL Unit Data Schema Normalization

Status: ready-for-agent
Type: spec
Date: 2026-12-27
Source: Follow-up discussion during ASL Tank Tool implementation about normalizing `backend/data/asl/asl_vehicles.json` and `asl_ordnance.json` and removing frontend parsing heuristics.

## Problem Statement

The ASL vehicle and ordnance authoring records mix presentation markup and semantic game data: weapon strings (`75L`), HTML overline/underline/superscript spans, compact ammo/depletion strings (`A5<sup>2</sup>`, `HE7<sup>F3+</sup>/8<sup>4+</sup>`), raw `ta` adjustment tokens (`-F/+SR`), and `"0"` placeholders for absent optional equipment. The frontend compensates with brittle regex/HTML parsers in `frontend/src/lib/asl/units.ts` and `toKill.ts`. Normalizing the source JSON lets the frontend consume typed fields directly and lets the UI hide absent hardware cleanly.

## Solution

Convert the local ASL unit authoring JSON to a normalized schema (backups exist; pre-production so no compatibility layer), re-import it locally, and simplify the frontend ASL unit parsers/types to consume the normalized fields. Document the schema and the ammo/depletion date-token grammar so future work does not rediscover it.

Key schema decisions already settled:
- Weapons separate caliber/barrel/kind/ammo/features from raw display strings; gun types normalize to T/ST/NT with separate stabilized/requires-buttoned-up flags; `no_ap`/`no_he` replace overline/underline spans.
- Ammo is a structured list; availability/depletion dates belong to the individual ammunition entry, with start and end dates (there ARE end dates). Date-dependent depletion numbers are structured per ammo.
- Ammo/depletion superscript grammar (including `F`, `P`, `S` tokens) is documented from authoritative ASL rules/source data; unknown tokens stay explicit and unparsed rather than guessed.
- Armor is represented once with a status (`armored` / `unarmored` / `partial`) and explicit cells / unarmored aspects per D.1.2.2: `u` unarmored, `/u` only front and side Target Facings armored (rear hull + rear turret unarmored), `/uT` only the rear turret/upper-superstructure aspect unarmored. `ta` fixes inferior/superior turret AFs per D.1.6.3/D.1.6.4.
- Vehicle dates are start/end dates; target sizes map `-2..+2` to named categories (`-2` Very Small, `-1` Small, `0` Average, `+1` Large, `+2` Very Large); nonstandard values are flagged/handled explicitly.
- Absent optional hardware (`b`, `x`, `ife`, `rof`, `sa`, ammo, notes) is `null`/empty and hidden in the UI; meaningful game values such as `af: 0` and `size: 0` remain explicit values, never hidden zeros.

## Out of Scope

- Changing Tank Tool To Hit/Kill Matrix rules or math.
- Backend game-data schema validation or database migrations.
- Committing gitignored authoring data files; converted local JSON is re-imported into the local dev database.
