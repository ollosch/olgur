# 06: ZOC-Bond rule and Tables image extraction

**What to build:** Extract content illustrations from all four ZOC-Bond Rules PDFs and all discrete image content from all four ZOC-Bond Tables PDFs.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Create a local untracked script under `backend/data/zoc-bond/` for the four Rules PDFs (Ardennes 44 — provisional module `ardennes-44`, Holland 44 `holland-44`, Normandy 44 `normandy-44`, North Africa 41 `north_africa_41`). Render content illustrations including historical photos/maps/diagrams/counter charts at 300 dpi transparent RGBA PNGs; exclude logos, cover art, and player-aid/card furniture. Name by nearby rule number + `_n` where possible; log unmapped images. Write to `images/zbs/{module}/rules/`.
- [ ] For the four Tables PDFs, identify and extract all discrete image content — raster photos, counters, icons, card-frame images, diagram images, and vector terrain-hex symbols (Ardennes/Holland/North Africa Terrain Effects Charts; Normandy Tables has no raster images) — into `images/zbs/{module}/tables/`. Exclude table/chart grids, rules text, titles/footers, and logos. Name terrain hex symbols by terrain slug where identifiable and other images deterministically from table label/page/sequence; log unmapped/no-image cases.
- [ ] Write local manifest(s) and warning/error log(s) recording source PDF/page/bbox/filename for every image. Do not commit scripts, manifests, logs, or images.

## Testing

- Verify all four rules PDFs and tables PDFs are processed; terrain-hex symbols extracted from Ardennes/Holland/North Africa; Normandy Tables logged as having no images; every output has a manifest entry and unmapped images are logged.

## Out of scope

- Playbooks and BCS Tables.
- Adding Rule image tokens or UI.
