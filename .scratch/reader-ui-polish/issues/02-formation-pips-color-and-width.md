# 02: Make healthy Formation pips green and stretch rows to full width

**What to build:** Replace the theme-colored healthy pip with fixed green while keeping ratio grading/muted lost pips, and stretch pip rows across available width keeping the 20-pip cap.

**Blocked by:** None

**Status:** resolved

- [x] In `frontend/src/tools/formation-manager/components/StepBar.vue` replace the healthy `bg-primary` class with a fixed green utility (for example `bg-emerald-500`/`bg-green-500`), keeping existing red/amber thresholds, zero-step red, and muted lost pips unchanged.
- [x] Make pip rows fill available width: pips flex to distribute width instead of fixed `w-1 shrink-0`, retain `PIP_ROW_CAPACITY = 20` rows and gaps; adjust `UnitStepRow.vue` so unit step rows use available width rather than being capped narrow where layout allows (tiles, side panels, detail rows).
- [x] Add/adjust tests in `StepBar`, `UnitStepRow`, `FormationTile`/detail specs asserting green class above 50%, preserved grading/muted classes, flex/full-width row classes, and row cap behavior.
- [x] Update `docs/reference/frontend/formation-manager.md` if it documents pip colors/width behavior.
- [x] Run `bun run type-check`, `bun run lint`, and Vitest unit suite (formation specs).
