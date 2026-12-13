# 05: Authoring capabilities

**What to build:** Every authoring control asks one capability question and gets a boolean. Permission, read-only, and source mode are combined once, inside the module that owns all three inputs.

**Why:** Roughly nineteen surfaces hand-combine the same three inputs with slightly different answers, and the existing authorization composable covers only one of them.

**Blocked by:** 03: One source truth.

**Status:** needs-triage

- [ ] The content store publishes capability reads for the operations surfaces need: edit content, delete, proofread, amend the latest release, publish, manage a Module, and lint.
- [ ] No production surface combines a permission key with read-only and source mode by hand.
- [ ] The pass-through authorization composable is deleted.
- [ ] Player, editor, system admin, signed-out, offline, and unverified-Draft outcomes are unchanged.
- [ ] Capability tests live with the store; component tests stop re-proving the conjunction.
- [ ] The frontend reference describes capability reads.
- [ ] The result records that ownership stayed in the content store, so ADR-0001's seam order is unchanged.
