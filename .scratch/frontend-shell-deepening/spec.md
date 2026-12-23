# Frontend shell and device-copy deepening — spec

Status: ready-for-agent
Type: spec
Date: 2026-12-23
Source: architecture review 2026-12-21, candidates #7, #8, #9

## Problem Statement

The frontend has three shallow areas that spread one responsibility across several call sites. The device-copy store keeps legacy repair branches for caches the storage adapter already discards, and duplicates its per-kind collection pipeline for Released and Draft content. The left panel is mounted twice with mirrored props and emits, computes docking and resize twice, proxies expanded-module state, and copies focus/arrow-key navigation across tabs with divergent disabled-entry rules. Non-reader views repeat order-sensitive reader-session cancellation and metadata loading, duplicate a large edit form for System and Module metadata, and copy the simulated-join flow. Each area makes changes require synchronized edits across call sites and makes tests verify duplicated mechanics.

## Solution

Deepen the frontend shell and device-copy modules without changing reader-facing behavior: one per-kind device-copy collector behind required cache metadata and discard-incomplete-copy rules; one shell/panel owner for panel mounting, docking, expansion, and shared panel focus navigation; and one non-reader entry module plus one shared System/Module metadata edit form. ADR-0001's content-store seam order is unchanged; no deferred seam is extracted from the reader-facing content store.

## User Stories

1. As a player opening a System, I want Released and Draft device copies to hydrate through one per-kind collection path, so completeness and freshness rules cannot diverge between sources.
2. As a returning player with an incomplete pre-production device copy, I want the app to discard that copy instead of repairing legacy fields, so stale metadata never drives content.
3. As an offline or signed-out reader, I want cached Systems to remain readable exactly as today after the refactor.
4. As a player switching between Draft and Released content, I want per-kind caching, key naming, and manifest freshness checks to behave as today.
5. As a player on desktop, tablet, or narrow screens, I want one left-panel surface whose docked, overlay, pinned, and resizable behavior follows the existing viewport and pin rules.
6. As a player, I want expanded module state and remembered panel sizing to survive interactions as today.
7. As a keyboard user, I want Bookmarks, History, Tree, and Index tabs to focus on open and wrap arrow-key navigation consistently.
8. As a keyboard user, I want disabled Bookmarks and History entries to follow one shared rule instead of diverging per tab.
9. As a player, I want the Draft badge in Bookmarks and History to be the same shared marker.
10. As a player opening a System detail, Module detail, edit, or presentation screen while a reader session is active, I want the conflicting session cancelled and System metadata loaded in the same order every time.
11. As a System admin or Editor, I want System and Module metadata edit screens to share one form contract for validation, errors, image preview, and back navigation.
12. As a player, I want the simulated-join flow to behave the same from System presentation and Module detail screens.
13. As a reader, I want reader-session entry to remain owned by the reader entry module, with non-reader entry staying separate.
14. As a maintainer, I want the left panel rendered once by one shell owner, with no mirrored prop/emit chain or duplicated resize/dock predicates.
15. As a maintainer, I want one panel focus/navigation module and one non-reader entry module, each passing the deletion test.
16. As a maintainer, I want ADR-0001's seam order respected: no device-copy or composition seam is moved out of the content store by this work.

## Implementation Decisions

### Device-copy pipeline

- Cached System metadata fields used for completeness, releases, and draft Modules become required; compatibility fields and "absent on older builds" branches are removed.
- Incomplete or unsupported device copies are discarded rather than repaired, matching the storage adapter's existing discard behavior. No migration or data-preservation code is added.
- One internal per-kind collector handles Rules, Index entries, and Game data for both Released and Draft sync, replacing the duplicated fetch-and-record loops.
- Existing freshness detection for version changes, Back-edit revisions, saved-copy fallback, failure banners, and offline/signed-out readability is preserved.
- This stays inside the device-copy store's implementation. ADR-0001's deferred device-copy seam in the reader-facing content store is not extracted and its trigger is not considered fired.

### Shell and left panel

- One shell owner renders the left panel for both docked and overlay modes; the panel module is mounted once.
- The left-panel store owns expanded-module state, toggling, docking/pinning predicates, and remembered panel behavior; the header and System view read stores and content projections directly instead of forwarding mirrored props and emits.
- Resize handling is instantiated once by the shell/panel owner rather than once in each surface.
- One small panel-focus module discovers eligible entries, focuses the first entry on activation, and wraps up/down navigation; Bookmarks, History, Tree, and Index use it. Disabled entries are excluded uniformly.
- Bookmarks and History share one Draft badge marker.
- Existing provisional panel sizes, dock breakpoint, pin persistence, and focus-target behavior are preserved; this is not a panel redesign.

### Non-reader entry and metadata editing

- One non-reader entry module performs the order-sensitive sequence: cancel a conflicting reader session, enter the System context, then load metadata, memberships, subscriptions, and manifest as needed. System/Module detail and edit views call it instead of repeating the sequence.
- One shared System/Module metadata edit form owns form state, validation, error mapping, image preview, and back navigation; the two edit screens differ only by the save operation and fields.
- The simulated-join flow is shared between System presentation and Module detail.
- The reader entry module remains the reader's single entry point; non-reader screens do not duplicate or absorb reader composition behavior.

### General

- Every extracted module must pass the deletion test: deleting it must force the original caller to re-own the behavior.
- No visual redesign, new feature, or data-preservation change is included.
- Existing reference documentation for the frontend stores, flows, and shell is updated where interfaces change.

## Testing Decisions

- Good tests verify external behavior through existing store and view interfaces rather than internal helpers. Prior art is the existing Vitest store and view suites, the fake content-source adapter, and existing panel/dialog/responsive tests.
- Device-copy tests cover released and draft hydration, required metadata, incomplete-copy discard, freshness/back-edit checks, and offline/signed-out reads through the cache store interface.
- Shell tests cover single panel rendering, docked versus overlay behavior, expand/toggle state, resize ownership, focus target, and consistent disabled-entry handling through the left-panel store and view tests.
- Non-reader view tests cover session cancellation ordering, metadata loading, shared edit-form behavior, back navigation, and shared simulated join.
- Tests that only exercised removed duplicate code move with the behavior or are deleted; no tests branch on implementation details of a test double.
- Required checks: frontend unit/component tests, type-check, and lint remain green; backend is untouched apart from documentation.

## Out of Scope

- Reworking panel behavior, panel coexistence, provisional breakpoints, or visual layout.
- Extracting the deferred device-copy or composition seams from the reader-facing content store; ADR-0001 stays in force.
- Offline write queues, new features, proofreading work, or payment-flow changes.
- Data migration or preservation of legacy device caches.
- Backend changes, unified search, and touch popups.

## Further Notes

- Domain terms follow `GLOSSARY.md`: System, Module, Rule, Index entry, Game data, Draft content, Released content, Module override, Olgur preferences, Membership preferences.
- Architectural terms follow the codebase-design skill: module, interface, implementation, depth, seam, adapter, leverage, locality.
- The user may rework panels later; this spec deliberately freezes the current observable panel behavior while giving the shell one owner.
