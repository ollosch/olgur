# 12: Consume the fine-grained permission map in the UI

**What to build:** Gate System card actions, Module deletion, and version release on the matching permission-map keys (`module.create`, `module.delete`, `version.publish` or store capabilities) so the UI never opens controls guaranteed to 403.

**Blocked by:** None

**Status:** resolved

- [x] In `frontend/src/components/systems/SystemCard.vue`, gate `+ New Module` on `system.permissions['module.create']`, per-module Delete on that Module's `permissions['module.delete']` (not coarse `system.manage`), and show the Version action only when the Module has `permissions['version.publish']`; keep System Delete gated on `system.permissions['system.manage']` (the backend System policy key) and preserve member/non-member behavior.
- [x] In `frontend/src/components/systems/ReleaseVersionDialog.vue`, make `canRelease` include the Module's `version.publish` capability (read via permission map/store capability, not only review loading/notes) and prevent submit/open actions when false; align any other version/amend controls that read `system.manage` instead of the matching key.
- [x] Add/centralize store capability reads if useful in `frontend/src/stores/system.ts`/`content.ts` (e.g. module permission lookup helpers) and consume those in the components so each action has one capability read.
- [x] Update/add frontend tests (`SystemCard.spec.ts`, `ReleaseVersionDialog.spec.ts`, `ruleEditingGating.spec.ts` as affected): reader/plain member sees no create/delete/version actions; user with `module.create` can open Create Module; module editor sees Delete only where `module.delete` true; version action and release submit disabled when `version.publish` false; admin sees expected actions.
- [x] Update `docs/reference/frontend/ui-shell.md` / `stores.md` / `flows.md` where they describe system card actions or release gating.
- [x] From `frontend/` run `bun run test:unit -- --run`, `bun run type-check`, and `bun run lint`.

## Comments

Implemented and verified: SystemCard and ReleaseVersionDialog now consume module.create/module.delete/version.publish capability reads with store helpers, docs/tests updated. Frontend suites green.
