# BCS

Battalion Combat Series (BCS) vocabulary for the Formation Manager. Olgur-wide terms are defined in the root `GLOSSARY.md`.

## Language

**Formation roster**:
The reference list of a scenario's sides, their Formations, and the units belonging to or available to them, including starting steps and formation traits.
_Avoid_: Order of battle, army list

**Formation state**:
The tracked play situation for a game: which Formations and independent units are in play or waiting, their current steps and markers, Support, artillery points, and Folders.
_Avoid_: Game state, saved state

**Formation**:
A side's command grouping of units that acts under one identity and shares Fatigue, MSR, Prepared Defense, Done, Support, and artillery.
_Avoid_: Brigade, unit

**Support**:
A unit assigned to support a Formation. Any unit with a printed AV (Assault Value) rating is eligible; only an in-play AV unit belonging to that Formation, or an in-play AV non-Static independent unit assigned to it, can Support it; a unit can Support only one Formation at a time.
_Avoid_: Attachment

**Support type**:
The type of Support a unit provides, determined by its Support-side AV colour/outline: Red (red AV), Limited (outline AV; Light AV is treated as Limited in Support), or Stand-Off (black AV). Support markers carry these three types; Breakthrough AV is a separate symbol property, not a Support type.
_Avoid_: Support colour, AV type

**Support-only**:
A unit whose counters have only a Support side and no regular side. While in play and assigned to a Formation it must always be Support and cannot act as a map unit; a waiting (not in play) Support-only unit is not Support.
_Avoid_: Dedicated support, non-combat unit

**Breakthrough AV**:
An AV unit whose symbol carries the Breakthrough Armor designation. It is always qualified to conduct Shock Attacks; this is independent of its AV colour/Support type.
_Avoid_: Assault AV, breakthrough support

**Counter archive**:
The raw extracted record of a game's printed counters, preserving front and back sides and printed values. It is the authoring source for a Formation roster.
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
