# 02: Roster schema and augmented Arracourt data

**What to build:** Extend the formation roster schema and parser with formation colour, intrinsic artillery, and unit AV/support-only/static flags, and augment `backend/data/bcs/arracourt_formations.json` from the Arracourt counter sheet.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Extend frontend roster types/parser: formation `color` and `intrinsicArtillery` (non-negative integer), and unit/independent booleans `hasAv`, `supportOnly`, `static` (missing booleans default to false; invalid colour/intrinsic values rejected). Keep existing id/name/steps validation.
- [ ] Extract from `backend/data/bcs/Counters/arracourt_front.jpg` and `arracourt_back.jpg` and write into `arracourt_formations.json`:
  - formation `color` from the counter bar;
  - formation `intrinsicArtillery` from the printed HQ counter value;
  - per-unit `hasAv`, `supportOnly`, and `static` flags.
- [ ] Follow counter conventions: front = Move side (Deployed if no back); ignore top-row informational formation counters; Support side is marked by bottom-row `Support`; Support-only units have no non-Support side; HQs/Combat Trains are metadata sources, not tracked units. Do not extract combat values.
- [ ] Cross-check every roster unit/formation is covered; update `formationFixtures.ts` and add/update parser tests for the new fields and defaults.
- [ ] Full frontend checks pass; report a concise extraction summary for review.
