# 04: To Kill Basic Table and Tank Tool independence

**What to build:** The ASL To Kill Table is available as a Basic Table authored from the authoritative Chapter C PDF, showing the TK listings, Case D charts, unarmored values, notes, rule citations, and applicable Modifiers through the generic Table surface and picker. The Tank Tool remains unchanged and independently uses its existing static To Kill data, proving it does not depend on the Basic To Kill Table.

**Blocked by:** 01 (Basic Table JSON import and validation), 02 (Basic Table Modifier totals and controls)

**Status:** ready-for-agent

- [ ] A local To Kill Table JSON file is authored from the authoritative Chapter C PDF and passes Basic Table schema validation and ASL import.
- [ ] The Table includes the Chapter C AP/APCR/APDS/HEAT listings, Case D charts, unarmored values, notes, and rule citations; chart cells remain passive reference content.
- [ ] Printed standalone signed-integer modifiers become literal or manual additive Modifiers where values vary; no structured tool-data payload or Tank Tool coupling is added to Table content.
- [ ] The To Kill Table appears in the Table picker and search alongside other active Tables and opens through the generic Table surface.
- [ ] The Tank Tool's existing static To Kill data module is retained; no “TK Table unavailable” state, Table integration test, or data migration is added.
- [ ] Automated tests confirm the Tank Tool calculator continues to work with no active TK Table and still uses its static To Kill data.
- [ ] Automated picker/search and rendering tests cover To Kill Table availability and Basic Table modifier presentation.
