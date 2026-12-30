# 03: To Hit Basic Table

**What to build:** The ASL To Hit Table is available as a Basic Table authored from the authoritative Chapter C PDF. It renders the Chapter C base/range grids, C4/C5/C6 modifier content, notes, rule citations, literal Modifiers, and manual-value Modifiers such as Case A, and it appears in the Table picker and search like other active Tables. It performs no To Hit calculation or assumptions.

**Blocked by:** 01 (Basic Table JSON import and validation), 02 (Basic Table Modifier totals and controls)

**Status:** ready-for-agent

- [ ] A local To Hit Table JSON file is authored from the authoritative Chapter C PDF and passes Basic Table schema validation and ASL import.
- [ ] The Table includes the C3 base TH#/range grids, C4/C5/C6 modifier content, notes, and rule citations; grid cells remain passive reference content.
- [ ] Standalone printed signed-integer modifiers become literal additive Modifiers under declared buckets; multi-valued printed rows such as TH Case A become manual-value additive Modifiers with their printed options retained as guidance.
- [ ] Third-party interactive declarations such as context lookups, pickers, choices, or per-unit logic are not added; unsupported printed interactions are dumbed down to literal, manual, or passive rows.
- [ ] The To Hit Table appears in the Table picker and search alongside other active Tables and opens through the generic Table surface.
- [ ] The Table makes no assumptions about gun, ammo, range, target, exceptions, or final probability and computes no base or modified TH#, probability, aspect weighting, colour requirement, condition, exclusion, or exception.
- [ ] Automated picker/search and rendering tests cover To Hit Table availability and Basic Table modifier presentation.
