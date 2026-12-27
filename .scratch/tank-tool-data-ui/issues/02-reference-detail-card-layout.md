# 02: Reference detail header, metadata, and notes/exceptions layout

**What to build:** Redesign the Tank Tool Reference detail card structure: show front and back counters side by side in a compact header with name and nation/type badges, remove the duplicated Identity group, move Counters/Dates/BPV/RF/RF notes below Movement into a collapsed metadata section, and present specific notes, structured exceptions, and linked multi-applicable note chips cleanly.

**Blocked by:** 01: Clean normalized unit schema with structured notes and exceptions

**Status:** ready-for-agent

- [ ] Detail header shows the front counter and expected back counter side by side; missing/failed images hide cleanly and error state resets when unit or filename changes.
- [ ] Header shows name plus compact nation and type badges once; the duplicated Identity group is gone.
- [ ] Counters, Dates, BPV, RF, and RF notes appear below Movement in a collapsed-by-default metadata section; absent fields remain hidden.
- [ ] Specific unit note prose renders in a titled section via the safe RuleContent renderer with the owning module context.
- [ ] Structured exceptions render beside affected fields where placement is available and in a titled Exceptions section; general exceptions remain visible; no `†` glyphs appear.
- [ ] Multi-applicable note references render as readable linked chips/popups (for example Note B, Note S) opening the shared Rules content, not bare superscript letters.
- [ ] Existing reference selection, back button, responsive container-query split behavior, touch targets, and ARIA/test hooks remain intact.
- [ ] Reference component tests cover the new header/counters/error reset, collapsed metadata, notes/exceptions rendering, linked note chips, and safe RuleContent behavior.
