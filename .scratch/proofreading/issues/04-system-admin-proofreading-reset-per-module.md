# 04: System-admin manual proofreading reset per Module

**What to build:** Let a System admin manually reset all proofread marks for one Module from the Module management UI, with confirmation, leaving other Modules untouched.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Add a per-Module reset endpoint that clears all proofread marks for that Module’s content entities (Rules, root Index entries, Table/Vehicle/Ordnance Game data records) and leaves other Modules’ marks intact; return success with no content.
- [ ] Authorize reset to System admins only, with global super-admin bypass; deny Module editors, plain members, and non-members.
- [ ] Add a System-admin-only reset proofreading action on the Module management/edit surface with a confirmation dialog naming the Module; explain that it clears review marks for the Module.
- [ ] Ensure no automatic reset occurs on Draft edit, Back-edit, revision, or release, and that reset is the only way marks clear.
- [ ] Add backend authorization/reset scope tests and frontend store/component tests for visibility, confirmation, success, failure, and mark refresh; update reference docs.

## Comments
