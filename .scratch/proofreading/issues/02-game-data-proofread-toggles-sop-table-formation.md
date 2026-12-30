# 02: Game data proofread toggles on SOP, Table, and Formation surfaces

**What to build:** Add per-record proofreading toggles for Released SOP, Table, and Formation Manager `GameDatum` records, using the shared Released-only proofreading behavior and permission/completion rules.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Show the proofread toggle in the Released SOP surface for the SOP `GameDatum` record.
- [ ] Show the proofread toggle in the Released Table surface for the currently selected Table `GameDatum` record, updating when the selected Table changes.
- [ ] Show the proofread toggle in the Released Formation Manager surface for the Formation roster `GameDatum` record.
- [ ] Hide these Game data toggles in Draft view and when the caller lacks `content.proofread` or Module visibility.
- [ ] Ensure toggles operate on the `game_datum` record identity and use the shared checkmark/count/color/click behavior from ticket 01.
- [ ] Add store/component tests for proofread toggle presence, add/remove, counts, colors, Released-only visibility, and permission gating on these three surfaces; update reference docs.

## Comments
