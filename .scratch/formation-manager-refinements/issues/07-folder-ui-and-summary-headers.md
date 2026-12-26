# 07: Folder UI and summary headers

**What to build:** Expose folders in the Formation Manager side panels: create/rename/delete/assign, collapsible groups, Unfiled group, and folder headers summarising formations, units, AV steps, and non-AV steps like the side header.

**Blocked by:** 05 — Formation state v2 with embedded roster and folders; 06 — Formation card and detail layout refinements

**Status:** ready-for-agent

- [ ] Side panels display collapsible folder groups of in-play formation tiles per side, with an Unfiled group for formations without a folder. Collapsed/open state is device-local, not saved.
- [ ] Support create, rename, delete (delete moves formations to Unfiled), and assigning a formation to a folder/Unfiled through buttons/pickers/dialogs (text input allowed only for folder names; no drag requirement).
- [ ] Folder headers and the Unfiled header show formation count, unit count, and AV and non-AV step totals (current/starting) in the compact side-header style; totals include assigned independents per ticket 03.
- [ ] Empty folders persist and display; folder operations persist through save/load. Independent and Dead Pool sections remain unchanged.
- [ ] Add surface/component tests for folder CRUD, assignment, collapse, summary counts, and persistence; full frontend checks pass.
