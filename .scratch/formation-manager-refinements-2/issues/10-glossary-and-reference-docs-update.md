# 10: Glossary and reference docs update

**What to build:** Synchronize glossary and reference documentation with the implemented Support types, counter archive/compiler, state v3, and UI/responsive behavior.

**Blocked by:** 01, 02, 03, 04, 05, 06, 07, 08, 09

**Status:** ready-for-agent

- [ ] Verify/complete `docs/glossary/bcs.md` entries for Support, Support-only, Support type, Breakthrough AV, and Counter archive.
- [ ] Update `docs/reference/frontend.md` and `docs/reference/frontend/*` for roster `supportType`, state v3, card/detail/header/folder layout, edit mode, container-query responsive behavior, Dead Pool click, and Add Formations multi-add.
- [ ] Update `docs/reference/backend.md` with the `formations:compile` command, raw archive/manifest workflow, and corrected Formation roster schema (colour, intrinsic artillery, AV/support-only/static flags, Support type).
- [ ] Link `docs/reference/bcs-counter-extraction.md` from backend docs and the docs map so future agents can find the extraction process; ensure the guide matches the implemented schema/manifest/command.

## Testing

- Run repository docs/link checks available in the project (including the broken-links check) and verify no stale references to state v2 or the old roster schema remain.
- Confirm only documentation files are modified by this ticket.

## Out of scope

- Implementing feature code or extraction data changes; editing historical completed round-1 spec/tickets.
