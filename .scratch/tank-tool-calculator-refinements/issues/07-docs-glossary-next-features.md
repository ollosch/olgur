# 07: Update Tank Tool/shared docs, glossary, and next-features list

**What to build:** Update reference documentation, remove the `Any aspect` glossary term, and record HE vs vehicles, ATT vs vehicles, and LATW specs in `.scratch/next-features.md`.

**Blocked by:** 01, 02, 03, 04, 05, 06

**Status:** ready-for-agent

- [ ] Update `docs/reference/frontend/asl-tank-tool.md` for: quick actions staying in Reference; right-aligned Calculator toggle; independent column scrolling/stacked behaviour; removed summary/Attack/Ammo/Allow-unavailable-ammo/spinners/In-target's-hex; Range default 6; `sameHex`/`targetImmobilized` removal; trailing numeric Leadership DRM; `AFPh`/`BFF`/`Motion Fire` toggles and MP chips; Firer/Target row layouts and moved modifiers; Hull Down/TEM wording; Final To Hit formula/info-icon breakdown/TH info columns with no Final TH#; removed Any aspect and result chips/conservative internal engine note; trimmed details aside; disjoint ordered threshold rows/colors/0% rows; Legend & assumptions at bottom; updated test list/hooks.
- [ ] Update affected shared docs (`docs/reference/frontend.md`, `docs/reference/frontend/ui-shell.md`, `docs/reference/frontend/stores.md`, and any other references to changed Tank Tool state/labels) so no stale `Any aspect`, `Final TH#`, `ammoOverride`, `sameHex`, `targetImmobilized`, or old condition layout remains.
- [ ] Remove the `Any aspect` entry from `GLOSSARY.md`; no ADR added.
- [ ] Add to `.scratch/next-features.md` under Next Features: Tank Tool HE vs vehicles (HE To Kill procedure); Tank Tool ATT (Area Target Type) vs vehicles (C.1.5.5 IFT resolution/choice); Tank Tool LATW rules spec (own To Hit tables/backblast).
- [ ] Confirm documentation/glossary consistency and run frontend `test:unit -- --run`, `type-check`, and `lint`.
