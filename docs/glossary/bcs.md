# BCS

Battalion Combat Series (BCS) vocabulary for the Formation Manager. Olgur-wide terms are defined in the root `GLOSSARY.md`.

## Language

**Formation roster**:
The lean reference list of a scenario's sides, their Formations, and the units belonging to or available to them, including starting steps, formation colour/intrinsic artillery, and unit AV/Support-only/Static/Support-type flags. It is compiled from the raw Counter archive by `formations:compile` and is the only counter-derived roster consumed at runtime.
_Avoid_: Order of battle, army list

**Formation state**:
The tracked play situation for a game: which Formations and independent units are in play or waiting, their current steps and markers, Support, artillery points, and Folders.
_Avoid_: Game state, saved state

**Formation**:
A side's command grouping of units that acts under one identity and shares Fatigue, MSR, Prepared Defense, Done, Support, and artillery.
_Avoid_: Brigade, unit

**Support**:
A BCS Support assignment. Any unit with a printed AV (Assault Value) rating is eligible (BCS 1.5); for a Formation, eligibility is limited to its in-play AV intrinsic units plus same-side in-play AV non-Static independent units assigned to it, and a unit can Support only one Formation at a time. In-play Support-only units must stay in Support (BCS 1.5.b, 1.5.c); waiting units, including waiting Support-only units, are not Support. Units currently in Support appear only in the Support section of the Formation detail and remain included in Formation unit and step totals.
_Avoid_: Attachment

**Support type**:
The BCS Support marker type a unit provides: Red, Limited, or Stand-Off, in that canonical order. It is derived from the printed AV colour/outline: Red (red AV), Limited (outlined AV; Light AV is treated and marked as Limited, BCS 1.5.e), or Stand-Off (black AV). The raw Counter archive's `av.type` preserves `light`, while the Formation roster `supportType` is `red`, `limited`, or `standOff`. Support markers carry these three types; Breakthrough AV is a separate symbol property, not a Support type.
_Avoid_: Support colour, AV type

**Support-only**:
A unit whose counters have only a Support-labelled side and no regular (non-Support-labelled) side. While in play and assigned to a Formation it auto-enters Support and is locked there: it cannot be toggled out or cleared, cannot act as a map unit, and as an independent cannot be explicitly unassigned while in play (reassigning it moves Support with it). A waiting (not in play) Support-only unit is not Support.
_Avoid_: Dedicated support, non-combat unit

**Breakthrough AV**:
An AV unit whose symbol carries the Breakthrough Armor designation. It is always qualified to conduct Shock Attacks; this is independent of its AV colour/Support type. It is recorded only as a per-side `breakthrough` boolean in the raw Counter archive and is not part of the runtime Formation roster until a runtime feature needs it (all Arracourt counters are `false`).
_Avoid_: Assault AV, breakthrough support

**Counter archive**:
The local, gitignored raw extracted record of a game's printed counters (`backend/data/bcs/Counters/<game>_counters.json`), preserving scanned front/back side objects and printed values. It covers only `unit`, `hq`, and `combat-trains` counters (no markers), including raw `av.type` (where `light` is preserved) and per-side `breakthrough` flags. Alongside a per-game roster manifest it is the authoring source for a Formation roster; HQs, Combat Trains, combat values, and Breakthrough stay in the archive only.
_Avoid_: Roster, counter data file

**Intrinsic artillery**:
The fixed artillery value printed on a Formation's HQ counter, belonging to the Formation itself and not assigned or moved between Formations.
_Avoid_: Organic artillery, artillery strength

**Arty Point pool**:
A side's stock of unassigned generic artillery points (Arty Points) that can be assigned to its in-play Formations; a Formation's usable artillery is its intrinsic artillery plus its assigned points.
_Avoid_: Ammo pool, artillery reserve

**Formation colour**:
The colour printed on a Formation's counter bar, used to identify the Formation on the tabletop and in the Formation Manager.
_Avoid_: Side colour, faction colour

**Folder**:
A player-created named group of in-play Formations on one side, used only to organise the Formation list. Folders are flat, each in-play Formation belongs to at most one Folder or is Unfiled, and Folders have no rules effect.
_Avoid_: Group, tab

**MSR** (Main Supply Route):
A Formation marker recording its supply route status: Complete, Blocked Level 1, or Blocked Level 2.
_Avoid_: Supply state, road status

**Prepared Defense**:
A Formation marker recording that the Formation has prepared its defense, tracked as on or off.
_Avoid_: Dug in, fortified

**Fatigue**:
A Formation marker recording the Formation's fatigue level: Fresh, or Fat-0 through Fat-4.
_Avoid_: Readiness, exhaustion
