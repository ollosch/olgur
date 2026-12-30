# Reader UI Polish: Selection, Formation Pips, Badges, Grid Tables, Rule Nav

Status: ready-for-agent
Type: spec
Date: 2026-12-30
Source: Owner grilling session on 2026-12-30 (features F02, F04, F07, F09, F11).

## Problem Statement

Several small reader/UI rough edges remain: text selection uses the browser default instead of theme colors; Formation Manager pips use the theme's system color instead of green and leave empty row width; colored draft/released dots appear after module names; GridBlock tables lack row/column hover highlighting and sticky headers; and rule navigation uses text Back/Forward buttons that never mute when no forward history exists while breadcrumbs are small and hard to click.

## Solution

Apply targeted UI fixes: inverted theme selection colors, fixed green for healthy Formation pips with full-width pip rows (keeping ratio grading and the 20-pip cap), remove module version status dots, add GridBlock hover highlights plus sticky top/side headers, and polish rule history navigation with icon buttons, disabled forward at history end, and larger breadcrumbs (keeping browser-history Back/Forward semantics).

## Implementation Decisions

### Text selection (F02)

- Add one global `::selection` rule using `background: var(--primary)` and `color: var(--primary-foreground)` so selection uses inverted theme colors (green background, dark text) and follows theme hue automatically. No per-component selection overrides.

### Formation Manager pips (F04)

- Keep the existing red/amber ratio grading and lost/muted distinction; only the healthy "green" class changes from theme `bg-primary` ("system color") to a fixed green utility so above-50% pips are actually green regardless of theme hue.
- Keep the 20-pips-per-row cap. Stretch pip rows to fill available width by letting pips flex (`flex-1`/min-width) instead of fixed `w-1` left alignment; ensure unit step rows also use available width rather than a narrow cap where layout allows.

### Module version dots (F07)

- Remove the colored draft/released dot after module names from module-name surfaces (left tree headers, rule/TOC rows, module detail). Keep textual version details only in ModuleDetailView if useful; delete the badge component if nothing uses it.

### Grid tables (F11)

- Generic `GridBlock` (all grid Tables, including the IFT): hovering a cell highlights its entire row and column with a subtle style distinct from click-to-toggle highlight (`bg-primary/10`); hover clears on leave.
- Sticky headers: top header row sticks vertically and the left (side) header column sticks horizontally, including the corner cell layering/background, inside a scroll container that scrolls both axes correctly. Applies to generic GridBlock tables.

### Rule navigation (F09)

- Keep Back/Forward as browser-history navigation (`router.back()` / `router.forward()`).
- Replace text labels with icon-only buttons (ArrowLeft/ArrowRight) with accessible labels/tooltips.
- Mute/disable the Forward button when there is no forward history entry (track/derive forward availability reliably; for example from Vue Router history state or a small navigation tracker).
- Make the center breadcrumb navigation slightly larger and easier to click (larger text and hit padding on clickable segments); keep current segment non-clickable.

## Testing Decisions

- Component tests for StepBar/UnitStepRow/FormationTile: fixed green above 50%, existing red/amber/muted grading preserved, full-width/flex pip classes and 20 cap; existing formation tests stay green.
- Tests for removal of VersionStatusBadge usage and module-name surfaces.
- GridBlock tests: hover row/column classes reactive on enter/leave, click highlight still works, sticky header classes/structure present.
- RuleDetailView tests: icon buttons with accessible names, Forward disabled/muted at history end and enabled with forward entry, breadcrumb click navigation and larger/clickable classes.
- `docs/reference/frontend/formation-manager.md`, `ui-shell.md`, and related tables docs updated if needed. Run frontend type-check/lint/Vitest.

## Out of Scope

- Changing Back/Forward to previous/next rule traversal.
- New Formation Manager logic or changing step semantics.
- Redesigning GridBlock interactions beyond hover/sticky.
- Shared live Formation Manager sessions (dropped for now).

## Further Notes

- Owner retracted the previous/next-rule idea for F09: keep history navigation, just mute Forward at end, use icons, and enlarge breadcrumbs.
