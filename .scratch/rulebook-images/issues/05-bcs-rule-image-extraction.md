# 05: BCS rule image extraction

**What to build:** Extract content illustrations from all BCS Rules PDFs into per-system/module storage with a local manifest and log.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Create a local untracked script under `backend/data/bcs/` for the Rules PDFs: `BCS - Rules v2.0.pdf` (module `bcs`), Arracourt (`arracourt`), DF (`danger-forward`), IP (`inflection-point`), IP Chir (`inflection-point-chir`), IP Kalach (`inflection-point-kalach`), LB (`last-blitzkrieg`), PLS (`panzers-last-stand`). Exclude Tables/Loss Charts/Axis/Soviet Books/Playbooks.
- [ ] Render content illustrations (maps, diagrams, charts, counter examples, historical photos) at 300 dpi transparent RGBA PNGs, tightly cropped as printed. Exclude publisher logos, cover art, and player-aid/card furniture.
- [ ] Name illustrations by nearby rule number plus `_n` where multiple share a rule; log unmapped/ambiguous images and fall back to page-based names. Write to `backend/storage/app/private/images/bcs/{module}/rules/` and write a local manifest/log with source PDF/page/bbox/filename. Nothing is committed.

## Testing

- Verify core Rules v2.0 figures and counter examples, DF/PLS images, and historical-photo extraction; every output has a manifest entry; unmapped images appear in the log. Confirm no Tables/playbook/loss-chart files are processed.

## Out of scope

- BCS Tables extraction (explicitly excluded).
- Adding Rule image tokens or UI.
