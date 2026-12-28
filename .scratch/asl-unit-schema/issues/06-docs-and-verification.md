# 06: Documentation and final verification

**What to build:** Update the schema, table-data, Tank Tool, and LLM sidecar reference documentation to match the canonical schema and structured To Hit data, then run the complete verification sweep across local data re-import, backend, and frontend checks.

**Blocked by:** 01 (Canonical core unit schema and sidecar foundation), 02 (Sparse features, exceptions, TH colour, and gyrostabilizer), 03 (Hardware and usage schema), 04 (Structured To Hit table data), 05 (To Hit exception guard and correctness report)

**Status:** ready-for-agent

- [ ] ASL unit schema reference documents every canonical field, compact armor/weapon/MG/usage/movement/crew/breakdown shapes, TH-colour override behavior, gyrostabilizer capability, exceptions/subjects, note refs, and the LLM sidecar report contract.
- [ ] Table-data reference documents the YAML/compiler generic Table display contract (`ambush.yaml`, `ift.yaml`), the removed `to-hit.yaml`/tracked TypeScript To Hit table+engine-data module, and the unchanged generic Table rendering contract.
- [ ] Tank Tool reference documents the exception-aware To Hit contract, TH-colour derivation/overrides, gyrostabilizer gating, and Kill Matrix consistency.
- [ ] Local normalizer rerun, local game-data re-import (547 vehicles + 248 ordnance), sidecar report existence, frontend unit/type-check/lint suites, and full backend test suite all pass.
