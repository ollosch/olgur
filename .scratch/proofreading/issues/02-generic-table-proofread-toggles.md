# 02: Generic Table proofread toggles

**What to build:** Add per-record proofreading toggles for Released generic Table `GameDatum` records on the Table surface, using the shared Released-only proofreading behavior and permission/completion rules. SOP and Formation Manager records stay out of scope and expose no proofread controls or treatment.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Show the proofread toggle in the Released Table surface for the currently selected Table `GameDatum` record, updating when the selected Table changes.
- [ ] Hide the Table toggle in Draft view and when the caller lacks `content.proofread` or Module visibility.
- [ ] Ensure the toggle operates on the Table `GameDatum` record identity and uses the shared checkmark/count/color/click behavior from ticket 01.
- [ ] Ensure SOP and Formation Manager surfaces expose no proofread toggle or mark, and backend proofread target/status handling rejects or omits SOP and Formation `GameDatum` records.
- [ ] Add store/component tests for proofread toggle presence, add/remove, counts, colors, Released-only visibility, permission gating on the Table surface, and absence on SOP/Formation surfaces; update reference docs.

## Comments
