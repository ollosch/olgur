# Olgur

Olgur is a web application for reading and maintaining tabletop and wargame reference content. A **System** is a ruleset; people hold **Memberships** in systems and **Subscriptions** to modules, and read either **Draft content** or **Released content**.

## Language

New identifiers, UI copy, prose, and tests use the glossary terms below. Existing technical keys (API paths, content-kind strings, manifest/cache keys, model/table names, and TypeScript field names) stay as documented encodings of those terms and are not renamed by terminology passes.

### Access and roles

**Olgur core**:
The shared application that provides common capabilities across **Systems**, including the shell and Sequence of Play viewer.
_Avoid_: Core (ambiguous with **Core module**)

**System**:
A ruleset container, for example ASL or BCS.
_Avoid_: Game, ruleset

**System configuration**:
Shared settings that govern a **System** itself. They are never part of a **Game state**.

**Olgur preferences**:
App or device UI preferences stored for the reader on this device, such as colour scheme and content font size. They are never part of a **Game state**.

**Membership preferences**:
Per-user, per-**System** preferences stored on the **Membership**, such as hidden **Sequence of Play** topics and the nested-list presentation override.
_Avoid_: System configuration, user settings

**Module configuration**:
Shared settings that govern a **Module** itself. They are never part of a **Game state**.

**Module**:
A content container inside a **System**. Exactly one module is the **Core module**; other modules can hold expansions or content for individual games.
_Avoid_: Package, section

**Core module**:
The shared **Module** created with a **System**. Every member is subscribed to it automatically.
_Avoid_: Main module, base module

**Active Module**:
A **Module** included in a player's current browsing and search scope. The **Core module** is always active; a readable **Module** can be inactive.

**Membership**:
A user's link to a **System**. Carries the system-level **System admin** role.
_Avoid_: Access, account

**Subscription**:
A user's link to a **Module**. Required to read that module's content unless the user is a **System admin**.
_Avoid_: Membership

**System admin**:
A **Membership** that may manage the **System**, its members, modules, and content.
_Avoid_: Owner

**Proofreader**:
A member who may review **Released content** for a **System**. A **Membership** qualifies by holding the per-**System** `proofreader` flag granted by a **System admin**, by being a **System admin**, or by being an **Editor** of the target **Module**. Proofreading also requires being able to view the target **Module** and is review-only: it records review marks on **Released content** and grants no **Module** access, edit, or **Draft content** access.
_Avoid_: Reviewer

**Editor**:
A **Subscription** that may create, update, and delete that **Module**'s content. Its holder may also read **Draft content** in other **Modules** of the same **System** to which they subscribe.
_Avoid_: Contributor, writer

**Super admin**:
A global operator privilege that bypasses every authorization policy, reserved for emergency operations.
_Avoid_: Root, owner

### Content

**Rule**:
A numbered node in a hierarchical rule tree inside a **Module**.
_Avoid_: Article, section

**Rule link**:
A reference from **Module** content to a **Rule**, independent of which **Modules** are active.

**Rule image**:
An image embedded in **Rule** content by an `{{I:key}}` token.
_Avoid_: Figure, illustration

**Unit counter image**:
The printed counter artwork representing a vehicle or ordnance record in **Game data**.
_Avoid_: Vehicle image, tank image, counter artwork

**Index entry**:
A term with a definition inside a hierarchical glossary tree in a **Module**.
_Technical encodings_: model `IndexEntry` / table `index_entries` and wire kind `index_entry`; the `index` content kind and released route/manifest/cache key (`/versions/{version}/index`, `content.index`, `versions.index`) versus the Draft collection route `/index-entries`. Existing keys are not renamed.
_Avoid_: Glossary item; calling an **Index entry** "index" alone in prose

**Sequence of Play** (SOP):
A **System**'s ordered pre-game and game phases, supplied by a **Module** as **Game data** and opened from the toolbar in one responsive surface. The selected **Module**'s Sequence of Play takes precedence over the **Core module**'s. Its display title comes from the source content's title; only ASL uses the **Advanced Sequence of Play (ASOP)**.
_Avoid_: Turn sequence

**Game data**:
A **Module**'s content other than **Rules** and **Index entries**, including the Sequence of Play, **Scenarios**, and data for **Tools** and tables.
_Technical encodings_: model `GameDatum` / table `game_data`, released route/manifest/cache key `game-data`, frontend `gameData` maps/adapters, and wire kind `game_datum`. Existing keys are not renamed.
_Avoid_: Game item, asset

**Table**:
A **Module**'s reference table stored as **Game data** and opened as a **System resource**. Every **Table** is a **Basic Table**; tables whose logic does not fit a **Basic Table** become **Tools**.
_Avoid_: Chart, sheet. Exception: the official ASL **Terrain Effects Chart** is a named **Tool**, not a **Table**; "Chart" is part of that proper name.

**Basic Table**:
The only **Table** class. A **Basic Table** is stored as **Game data** and rendered by the generic Table surface. It renders passive reference notes and grid/modifier-list blocks and may declare named **Modifier buckets** whose **Modifiers** are literal toggles or manual reader-supplied values. It has no cross-referencing, column resolution, conditional visibility, auto-selection, or rules evaluation. A table whose logic requires any of those becomes a **Tool**, not a second table class.
_Avoid_: Semi-smart table, smart table, complex table, advanced table

**Modifier bucket**:
A named total declared by a **Basic Table**. An additive bucket sums signed integer **Modifier** amounts from 0; a multiplicative bucket multiplies positive rational factors from 1 and hides the identity 1. Declared buckets show their totals above the Table's blocks, with a Clear action that resets selections and manual inputs.
_Avoid_: Total group, accumulator

**Modifier**:
An entry in a **Basic Table**'s modifier-list block that contributes to a declared **Modifier bucket**. A literal Modifier toggles a fixed additive `amount` or multiplicative `factor`; a manual Modifier accepts a reader-supplied signed integer for an additive bucket. Manual inputs contribute immediately to their bucket total, while passive entries have no contribution fields and remain plain reference rows. Display strings are guidance only and are never parsed for arithmetic. The Table never cross-references entries, resolves columns, conditionally hides entries, auto-selects them, or evaluates rules.
_Avoid_: Bonus, adjustment

**Draft content**:
The **Rules**, **Index entries**, and **Game data** that **Editors** modify directly and that are not published yet. An ordinary **Subscription** does not by itself grant access to it.
_Avoid_: Live content, working copy

**Draft change**:
An append-only record of a draft create, update, or delete, with its before/after values and author.
_Avoid_: Edit, revision

**System resource**:
A table or **Tool** a player can open in a **System**. Different **Modules** can supply the same resource under a slug shared within the **System**.

**Tool**:
A capability for working with a **System** or its **Modules**, such as the Formation Manager or Sequence of Play viewer. A **Tool** may live in **Olgur core** or a **Module**.
_Avoid_: Widget, plugin

**Tank Tool**:
The ASL **Tool** for looking up vehicles and ordnance and calculating a shot's **Given hit** To Kill ratios. It keeps its own static To Kill data independently from the ASL **Basic Table** To Kill table.
_Avoid_: Tank calculator, vehicle browser

**Given hit**:
A To Kill probability conditioned on the shot having hit.
_Avoid_: Conditional kill, kill probability

**Per shot**:
The combined probability that a shot hits and then achieves its To Kill result, equal to the To Hit probability multiplied by the **Given hit** probability.
_Avoid_: Overall kill, total kill

**Module override**:
A **Module**'s replacement for a corresponding **System resource** from its **System** or **Core module** while that **Module** is active; both use the same slug.

**Rule bookmark**:
A player's saved reference to a **Rule**. It does not occupy a **Bookmark slot**.

**Bookmark slot**:
A player's numbered bookmark to a **System resource**, scoped to a **System** rather than a **Module**.

**Quickslot**:
A numbered keyboard binding (`0`–`9`) to a **System resource**, scoped to a **System** and stored in **Membership preferences**.
_Avoid_: Hotkey, macro

**Game state**:
A **System**-scoped collection of **Save sections** that a player can load. A **Scenario** is a **Module**-provided Game state template; a **Save game** is a player-owned Game state.

**Scenario**:
A **Module**-provided **Game state** template that references Module formations and units instead of embedding values.
_Avoid_: Save game

**Save game**:
An independent, player-owned **Game state** for a **System**, which may originate from a **Scenario** and embeds the values it uses.
_Avoid_: Scenario

**Save section**:
A named part of a **Game state**, owned by one feature.

### Publishing and delivery

**Released content**:
The immutable snapshot of draft content published as a module version, which players read.
_Avoid_: Published content, production content

**Snapshot**:
A copy of draft content made at publish time, with fresh identifiers and remapped parents.
_Avoid_: Export, backup

**Back-edit**:
A constrained correction to the latest released snapshot that bumps its revision without creating a new version.
_Avoid_: Retrofix, hotfix

**Release note**:
A per-entity note submitted at publish time describing a semantic change.
_Avoid_: Changelog

**Manifest**:
The per-system release/content response (`GET /api/systems/{system}/manifest`, `SystemManifestController`, `ManifestEntry`) telling the frontend which released version and content URLs each module has. It is not an importer or compiler input: call the importer input an **Import manifest** and qualify compiler or local inputs explicitly (for example a formation roster manifest).
_Avoid_: Index, catalogue; unqualified "Manifest" for importer or compiler inputs

**Import manifest**:
An importer input descriptor (`data/*/index.json`, `App\Data\GameImportManifest`, loaded by `GameImportManifestLoader`) declaring a **System**, its **Modules**, and their Rules, Index entries, and Game data files. Roster and other local compiler inputs are qualified local manifests, not the **Manifest**.
_Avoid_: Manifest
