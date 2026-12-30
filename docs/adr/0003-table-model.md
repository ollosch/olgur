# 0003 — Basic Tables are the only table class; tables beyond that are Tools

**Status:** Accepted  
**Date:** 2026-12-30

## Context

Olgur's table surfaces serve at-table reference. Most ASL tables are looked up and their modifiers are summed by hand. Earlier Tank Tool work built a full interactive To Hit process, including Attack Conditions, case exclusions, unit-exception classification, a validation report, and combined per-shot kill output. In practice the To Hit process is a modifier checklist ending in one addition; the expensive logic lives in edge cases such as special dice, unmodeled unit exceptions, and Chapter H interactions. A result withheld or wrong in those cases has little at-table value. Treating each table as a candidate rules engine creates bespoke code, inconsistent behaviour, and a maintenance burden that does not earn its keep.

The general table surface should do one job well: render reference data plus explicit, reader-selected Modifier arithmetic. There is one Table class, the **Basic Table**. Tables that need logic beyond that model are Tools, not special table classes. Table sources are ordinary local JSON data validated on import; a bespoke YAML authoring pipeline is no longer justified.

## Decision

There is exactly one Table class: the **Basic Table**.

1. **Basic Tables** are stored in the database as **Game data** and rendered by one generic Table surface. Each Basic Table has reference notes, grid and modifier-list blocks, and optional named **Modifier buckets**.
2. **Modifier buckets** are ordered and typed: an additive bucket sums signed integer amounts from 0; a multiplicative bucket multiplies positive rational factors from 1. Bucket totals appear above the Table's blocks. Additive totals include 0; multiplicative totals show only when the product is not 1 and use exact reduced rational notation such as `×2` or `×1/2`. A Clear action resets selected toggles, manual inputs, and totals.
3. **Modifier entries** are literal or manual. Literal additive Modifiers toggle a fixed integer `amount`; literal multiplicative Modifiers toggle a positive rational `factor`. Manual Modifiers accept a reader-supplied signed integer for an additive bucket. Passive entries without contribution fields render as plain reference rows. Display strings are display-only and never parsed for contribution values.
4. **Basic Tables stay declarative.** They have no cross-referencing, column resolution, conditional visibility, auto-selection, triggers, or rules evaluation. Modifier selection and manual values are session-local and reset when the displayed Table changes, the System changes, or the surface unmounts.
5. **Tables whose logic does not fit become Tools.** Tools are separate from Tables and earn their place only where they compress a real manual workflow. The ASL TEC tool and the slim ASL Tank Tool are data browsers with narrow, inspectable calculation seams; they are not rules engines.

The ASL IFT remains a **Basic Table** stored in Game data and rendered by the generic Table surface, preserving its matrix, notes, rule links, and highlighting. Its standalone integer DRM rows are literal additive Modifiers and its standalone ×1/2, ×1/3, ×2, and ×3 FP rows are literal multiplicative Modifiers; compound, conditional, and column-shift rows remain passive reference content. There is no IFT FP column resolution or rules evaluation.

To Hit and To Kill are authored as **Basic Tables** from the authoritative Chapter C PDF and appear in the Table picker alongside other active Tables, with reference grids, notes, rule links, literal Modifier rows, and manual-value Modifier rows where the printed table provides them. The To Hit Table computes no base or modified TH#, probability, aspect weighting, condition, exclusion, or exception. The To Kill Table computes no tank-engine result.

The ASL Tank Tool keeps its independent static To Kill data module (`tools/tank/lib/toKillTables.ts`) as the source for its given-hit To Kill calculator; it does not read the Basic To Kill Table, and no structured tool payload is added to Table content. The Basic To Kill Table and the Tank Tool data are maintained independently from the same Chapter C PDF. The full To Hit process remains removed from the Tank Tool: it keeps vehicle/ordnance lookup and the narrow TK ratio composition, not To Hit conditions, exception adjudication, validation reporting, or combined per-shot kill output.

Table data is local JSON. The YAML table format, compiler, compilation command, production guard, and their tests are removed. Each table is one pretty-printed JSON file containing a `{ slug, name, content }` object under the local, gitignored ASL `tables` folder, with expected slugs `ambush`, `ift`, `to-hit`, and `to-kill`. The import manifest points `tables` at that folder; import loads every direct `*.json` file in sorted filename order, non-recursively, validates every file's complete Basic Table schema, rejects duplicate slugs, reports schema errors clearly, and rolls back the import on failure. JSON import is the validation seam; there is no table editor or Draft Game data mutation schema validation.

## Consequences

- Every new table is a database-backed Basic Table definition. No dedicated per-table component or code path exists; a table that cannot fit the Basic Table model becomes a Tool.
- The generic Table schema and renderer stay declarative: notes, grid/modifier-list blocks, named additive/multiplicative buckets, literal/manual Modifiers, totals, and Clear/reset. They must not grow triggers, cross-references, column resolution, conditional visibility, auto-selection, or rules evaluation.
- The IFT remains a Basic Table and a proofreading target as Game data; its preserved matrix, notes, rule links, and highlighting stay passive while DRM and standalone FP rows contribute only through their declared buckets.
- To Hit and To Kill are Basic Tables in the Table picker. The Tank Tool keeps its own static To Kill data and gives no To Hit process, exception guard, validation report, or per-shot matrix.
- Table source files are local, gitignored direct JSON validated at import; no YAML table format, compiler, compile command, or production guard remains.
- Tools remain narrow data browsers: selection, lookup, and bounded arithmetic over structured data, with every displayed value traceable to data or an explicit calculation step.
