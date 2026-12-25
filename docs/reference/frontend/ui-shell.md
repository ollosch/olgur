# Frontend — Routing, Shell, And UI Surfaces

> **LLM REFERENCE — terse by design.** Human tutorial: `docs/developer-guide/` (temporary). If the two disagree, the code wins; correct this file.

This file is the read-first map of routes, the root shell, navigation surfaces, modals, search, and rendering. It complements `stores.md`, `types.md`, and `flows.md`.

## Route Map

Router files: `frontend/src/router/index.ts`, `frontend/src/router/auth.ts`

### Guest Routes

- `/login`
- `/register` — only when `REGISTRATION_ENABLED === 'true'`
- `/reset-password-request`
- `/reset-password`

### Auth Routes

- `/verify-email` -> `VerifyEmailView`
- `/` -> `HomeView`
- `/profile` -> `UserProfileView`
- `/settings` -> `AppSettingsView`
- `/systems/:systemId` -> `SystemView`
- `/systems/:systemId/rule/:ruleId` -> `RuleDetailView`
- `/systems/:systemId/details` -> `SystemDetailView`
- `/systems/:systemId/presentation` -> `SystemPresentationView`
- `/systems/:systemId/modules/:moduleId` -> `ModuleDetailView`
- `/systems/:systemId/modules/:moduleId/edit` -> `EditModuleView`
- `/systems/:systemId/edit` -> `EditSystemView`

`SystemDetailView`, `ModuleDetailView`, `EditSystemView`, and `EditModuleView` enter non-reader Systems through `nonReaderEntryStore` (see `stores.md` and `flows.md`). `EditSystemView` and `EditModuleView` render the same shared `MetadataEditForm` (`frontend/src/components/systems/MetadataEditForm.vue`) and differ only by labels, test prefix, entity name, and save operation. `SystemPresentationView` fetches only the presentation and entitlements without entering the System context. `SystemPresentationView` and `ModuleDetailView` share the simulated-join flow (`useSimulatedJoin` plus `SimulatedJoinDialog`).

There is no route for the Sequence of Play or Tables; SOP opens from the System toolbar, global search, or the `s` shortcut, and a Table opens in the shared Table surface after selection from the toolbar Tables picker modal or global search.

### Guard Behavior

The policy is one pure decision, `decideAccess(target, snapshot)` in `frontend/src/router/accessDecision.ts`. `target` is the route name, full path, `requiresAuth` / `requiresGuest` / `requiresSystemAccess`, and `systemId`; `snapshot` is plain data: `offline`, `signedIn`, and `cachedSystemIds`. It returns `allow`, `login` with the redirect path, or `home`. The guard in `frontend/src/router/index.ts` waits for bootstrap and applies the outcome; it holds no whitelist of its own.

- Offline wins over the session: only `home` and a route with `meta.requiresSystemAccess === true` whose `systemId` is cached are allowed. Every other route — guest auth screens, account screens, and uncached systems — redirects to `home`, the cached-systems landing page.
- Signed out, `requiresAuth` allows only `home` when at least one system is cached, or a cached System route. Every other guarded route redirects to `login?redirect=<fullPath>`.
- `requiresGuest` with a signed-in user redirects to `home`.
- Routes with no guard meta are allowed.
- Child routes (`system-rule`) inherit `requiresSystemAccess` from the `system` route and read `to.params.systemId`, so cached systems remain browsable offline.
- The guard waits for `authStore.initialized` before deciding, so deep links opened while the app is still bootstrapping are handled correctly.
- `LoginView` reads the `redirect` query after a successful login and navigates there; falls back to `home`.

## Root UI Shell

App root: `frontend/src/App.vue`

Mounted once for the whole SPA:

- `<router-view />`
- global toaster
- `RulePopupOverlay`
- `GlobalSearchOverlay`

There is no separate public landing shell. The authenticated app is the default shell.

## Navigation And Reading UX

### Left Panel

Shell owner: `frontend/src/components/systems/LeftPanelShell.vue`; content: `frontend/src/components/systems/LeftPanelContent.vue`

- `SystemView` mounts one `LeftPanelShell`, which renders one `LeftPanelContent` instance for both docked and overlay modes. Docked mode renders the docked column (`left-panel`); overlay mode renders a left `Sheet` (`left-panel-overlay`) while open. The shell teleports the same `LeftPanelContent` instance into the active surface target (or keeps it in a hidden holder while the overlay is closed), so pinning or crossing the breakpoint never remounts it and local tab state (such as Index search text) survives surface changes.
- `LeftPanelContent` reads the left-panel and content stores directly: expanded Modules via `panelStore.toggleModule()`, the selected Rule and Rule selection through `useRuleSelection` (`frontend/src/composables/useRuleSelection.ts`, shared with `SystemView` and `SystemHeader`), and pin/close controls from `panelStore.pinned` / `togglePin()` / `close()`; Rule selection navigates to the Rule then calls `closeOverlay()`. Tabs: rules tree, index, bookmarks, history. All four tabs use `usePanelFocus` (`frontend/src/composables/usePanelFocus.ts`), which owns eligible-entry discovery, focus-on-open/focus-target focus, wrapped ↑/↓ navigation, and the one disabled-entry rule (native `disabled` or `aria-disabled="true"`). Opening the Index focuses its search input; opening Bookmarks or History focuses the first available entry; opening the Tree focuses the first eligible tree node; Tree nodes use the same ↑/↓ wrap while Tree's pending Rule focus (`pendingFocusRuleId`, `'__first__'`, centering scroll) wins over the first-node focus and ←/→/Enter behavior stays in the tree components. Bookmarks and history each show one ordered list; Draft entries use the shared `DraftBadge` marker. An entry from the other mode switches the view before opening. Unavailable targets are disabled but can still be removed. In a signed-out or offline reader earlier bookmarks are read-only (no remove action), and entries from the other source or missing cached content stay visible but disabled; no bookmark change is queued.
- Width is resized by one `useLeftPanelResize` instance owned by `LeftPanelShell` (`panel-left-width`, persisted in localStorage). The docked panel and the overlay share the same remembered width but clamp it to separate bounds (docked leaves Rule space, including when both panels are pinned; the overlay may use most of the viewport). Narrow docked headers wrap or truncate so the pin/close controls stay reachable.
- The top-bar left-panel button toggles the panel open/closed at every width through the store and highlights while it is open. Open state (`panelStore.open`) is session-local; a pinned panel (`appSettings.sidebarPinned`) starts open on mount/reload, while closing it does not clear the pin preference.
- While open, the panel docks and pushes the Rule area aside above the provisional `md` breakpoint (768px) or when pinned; below it, an unpinned panel opens as an overlay over the Rule area. The left-panel store's `docked`/`surface` predicates drive both surfaces, so changing the viewport or pin moves the open panel between docked and overlay without losing its open state.
- The overlay has its own close and pin controls; pinning converts it to the docked panel. Docked surfaces show no pin control, and closing a pinned panel with the top-bar toggle also unpins it, so reopening returns to the hovering overlay on narrow screens (and still reopens docked on wide screens). Selecting a Rule or bookmark closes only the overlay, leaving a docked panel open. "Show in tree" opens the tree, expands the Rule's ancestors, focuses and vertically centers it, and briefly highlights the Rule node for 2 seconds. The left-panel store, header button, shell, and `i`/`b`/`h`/`t` shortcuts share one breakpoint predicate. Pressing a panel shortcut for the tab that is already open and visible closes the panel instead; pressing a different tab shortcut switches to and opens that tab.
- For `global_rule_numbers` systems (e.g. ASL), the rules tree renders as one flat list (`flatRootRules`) with no per-module headers; otherwise each Module's roots come from `rootRulesFor(moduleId)` under per-module headers. Both read the one `buildRuleTree()` root projection.
- The Tree remembers its scroll position in the left-panel store across closing and reopening the panel and across the docked/overlay surfaces; it restores only when the Tree is visible, so a focus-and-center request ("Show in tree" or `t`) still wins.

### Center Content

- No child route: top-level TOC. Rules are grouped by module, except for `global_rule_numbers` systems (e.g. ASL) where it renders one flat list. Both shapes render through one `RuleTocRow` (number + `RuleContent` title); the badge is a row option, so Release-status badges appear on flat (`global_rule_numbers`) TOC rows and left-panel module headers, while per-module TOC rows and the in-rule child TOC have none. Root Rules come from the store's `rootRulesFor`/`flatRootRules` projection, not props. Active Tables are not listed in the reader/TOC area; they are opened from the toolbar Tables picker.
- `/rule/:ruleId`: `RuleDetailView`.
- There is no full-page SOP/table/game-data route or deep link; the Sequence of Play and Tables open only in the shared responsive tool surface from the toolbar.
- The reader shows the device copy immediately when one exists. While it is being refreshed, a saved-copy/stale banner says it is checking for updates; a failed refresh adds a retryable cache-error banner while the existing content stays open. A missing/incomplete readable Module reports a load failure rather than an unavailable Rule link.

### Top Toolbar

Component: `frontend/src/components/systems/SystemHeader.vue`

- Store-driven with no props or emits: the header reads `leftPanelStore`, `contentStore`, `gameDataPanel`, system/auth/membership stores directly, derives the open Rule from the route + `contentStore.rulesById` for the Draft/Release switch, and toggles the left panel through `leftPanelStore.toggleOpen()`.
- Module selector ("currently played") lives in the System ▾ menu whenever a non-core module exists; with no selection the view is Core-only. Persists via `membershipStore.selectModule()`. Signed-out/offline readers see the restored selection as a label but cannot change it.
- Super-Search — opens the global search overlay (`shortcutStore.overlayOpen`).
- Sequence of Play — hidden unless `contentStore.activeSop` resolves one (selected Module's SOP first, then Core). Pressing `s` toggles the same surface when no input is focused (and can close its own full-screen modal); it is ignored when no SOP is active. Opens the real responsive surface (`SopSurface`) on the active SOP record; opening it focuses the SOP search input (an initially open pinned panel does not steal focus on mount). Strictly above 1500px (so 1500.5px qualifies) it docks as a right panel that pushes the Rule area aside; at exactly 1500px or narrower an unpinned surface is a full-screen modal. Pinning docks it at any width and unpinning returns it to the small-screen full-screen modal while open. The panel/modal title is the game-data record `name` (imported from the SOP JSON `title`); the reader stays mounted and keeps its selection and scroll position. Entry paragraphs use a hanging indent: wrapped continuation lines are indented 1rem while the first line stays flush.
- Tables — hidden unless `contentStore.activeTables` is non-empty. Opens `TablePickerDialog`, a modal listing every active Table with a search input filtering case-insensitively by name or slug and an empty-state message. Its open state lives in `gameDataPanel.tablePickerOpen` (opened by the toolbar button or the global-search Tables tool result, closed from the dialog, and reset when the header unmounts or the System changes). Selecting a Table closes the picker, stores its id in `gameDataPanel.openTableId`, and opens it in the shared tool surface (replacing an open SOP or Formation Manager); opening SOP replaces an open Table.
- Formation Manager — hidden unless `contentStore.activeFormationRoster` resolves a valid formation roster (selected Module first, Core fallback; malformed content hides it). Toggles `gameDataPanel.formationManagerOpen` through the shared tool surface; opening it closes SOP/Tables and opening SOP/Tables closes it. No global-search entry in this cut.
- System ▾ — active module (when >1 non-core), exit system, manage members, broken links, proofread, profile, settings, logout. Signed-out/offline readers see only read-only actions and the restored active-module label; the module choices and server-backed items are hidden. While offline, the menu also shows Retry connection next to Exit System, which probes connectivity, re-bootstraps the account/session when needed, refreshes the current System metadata/permissions, and restores online state when the server responds.
- Right side: Draft/Release tabs, only when `contentStore.canSwitchView`. The tabs reflect `effectiveViewMode` (the displayed source), not the requested source. The header awaits `switchViewMode`'s outcome and replaces the route with the translated Rule id only when the switch committed, or opens the system TOC when the open Rule has no counterpart in the target source. It never re-resolves the Rule after the switch, and the label does not flip before the target maps are ready. The Proofread and Broken Links menu items ask content-store capability reads (`canProofreadSystem`, `canLint`); every authoring control in the reader asks a capability read rather than combining a permission with read-only state and the displayed source itself.

### Full-Screen Modals And Panels

The Sequence of Play, Tables, and Formation Manager share one responsive tool surface shell (`ToolSurface.vue`). Only one tool is open at a time: opening any one closes the others, so two panel/modal surfaces never render side-by-side. All use the same right-panel/modal breakpoint, pin preference, remembered width, resize handle, and modal shortcut guard; `data-test` attributes are prefixed by tool (`sop-*`, `table-*`, or `formation-manager-*`) and the shared elements carry `data-tool-surface`. The Tables picker is a separate modal (`TablePickerDialog.vue`), not a tool surface, with `table-picker-dialog`, `table-picker-search`, `table-picker-list`, `table-picker-item` (`data-table-slug`), and `table-picker-empty` hooks.

- `SopSurface.vue` — wraps `ToolSurface tool="sop"` and renders `SequenceOfPlay` with the active SOP record's `content` cast to `SopDocument` and its owning `module_id`. Open state lives in `SystemView` and is session-local; a pinned panel (`appSettings.sopPanelPinned`) starts open on mount/reload, while closing it does not clear the pin preference. At 1500px or narrower an unpinned surface is a full-screen modal with accessible `DialogTitle`/`DialogDescription` and blocks global shortcuts; pinning docks it as a right panel at any width, and unpinning returns it to the modal while open. Above 1500px it always docks, with or without a pin. The panel header shows the SOP record `name` and keeps pin/close controls reachable at the narrowest docked width; the search/topics toolbar sits directly below it as a fixed row, and only the SOP content below that toolbar scrolls. The docked panel is resizable (`panel-right-width`, drag the left edge; right-anchored) with viewport-clamped bounds, and a drag starts from the width actually displayed. Resizing across the threshold moves an open surface between surfaces without losing its open state.
- `SequenceOfPlay.vue` accepts an optional reactive `SopViewerState`; `SopSurface` supplies `gameDataPanelStore.getSopState(sop.id)`, so search, expanded phases/pre-game, expanded topic groups in the settings popover, and the scroll offset survive close/reopen in the same session but reset on reload. Viewer state is keyed per SOP id.
- `SequenceOfPlay.vue` consumes serializable `SopPreferenceState` (`hiddenTopics`) plus optional `savedPreferences`, `updatePreferences`, and `savePreferences` adapters; it does not import or write the membership store. `SystemView` wires the adapters from the active session/device `readerContext`, falling back to membership `ignored_tags`; the last saved account state is supplied separately for Reset, and the adapters are only supplied while signed in, online, and membership-backed. Every topic toggle or Reset updates the device context immediately (so it survives closing/reopening offline), while Save calls `membershipStore.updateMembership(systemId, { ignored_tags })` and reports the result with a toast. `SopSurface` forwards the props to the viewer so future hooks can replace the adapters.
- The viewer's topic/settings popover (`SopSettingsPopover.vue`) opens from a toolbar button beside search and is hidden when the SOP has no topics. Escape or a click outside dismisses it, and Escape closes the popover before a surrounding modal. It shows one two-state visible/hidden checkbox per topic (no third state); group rows toggle all child topics and show `indeterminate` when partially hidden, while groups without subtopics are directly checkable leaf topics. Group subtopics are shown through an expand/collapse arrow stored in the per-SOP session `expandedGroups` (local fallback without supplied viewer state). Save sends the exact serializable preference state through the adapter; Reset restores the last saved preference state locally without saving, and both controls are disabled while signed out/offline or when no saved account preference is available. Topic refs render as rule links in the popover when present, while topics without refs remain filterable. Filtering applies to conditional text/groups, rule links, link-group refs, and list items, and removes empty lines/steps/parts/phases. Rule links and link groups render through the Module-aware rule link seam with label/separator defaults and hidden-reference punctuation omitted. Lists always render inline in brace/bracket/parenthesis/none delimiter styles from code constants with semicolons only between visible items; phase expansion keys derive from source position rather than content slugs.
- `FormationManagerSurface.vue` — wraps `ToolSurface tool="formation-manager"` with the roster record's `name` as title and the roster/module/system ids as context. It ensures the module-scoped in-memory `formationManager` state, triggers the saved-state load when the panel opens (active module scope), renders a status bar with Saved/Unsaved/Saving/Error status, a Clear Done button (disabled while no formation is Done, confirmed through a dialog before clearing every Done flag), an explicit Save button (disabled with visible explanatory messaging when offline, signed out, loading, or saving), an error alert, and a dismissible skipped-entry load warning, then renders roster sides in split panes with roster-provided side names (`FormationSidePanel`), shows a per-side artillery pool section with keyboard-free non-negative +/- controls, pool value, and side total, lists in-play formations as `FormationTile` tiles (step totals/pips plus Fatigue/Prepared Defense/artillery/MSR/Done/Support indicators; Done tiles dimmed), opens `AddFormationDialog` to pick unselected roster formations by button, and swaps the opposite side pane to `FormationDetail` for the selected formation. Detail shows the marker controls keyboard-free (`ValuePickerDialog` + stepper for Fatigue, Prepared Defense, Done, and segmented three-state MSR buttons), artillery assignment controls (stepper +/- assigns one point from the side pool to the formation up to 5 and unassigns one back to the pool, disabled at zero pool/cap or zero formation count, plus the pool count), and the formation count button opens `ArtilleryMoveDialog` listing other in-play formations on that side to move one point directly (destinations at 5 disabled; removing a formation returns its points to the pool), keeping the side total conserved with no arbitrary artillery setter, formation step totals/pips, and in-play intrinsic units as `UnitStepRow` rows with +/- step controls bounded 0..roster steps (disabled at bounds), per-unit loss/Dead state, step pips, and a keyboard-free move-to-waiting button. A visually distinct Waiting / Arrivals section lists held waiting units with their stored steps and a keyboard-free move-into-play button; waiting units stay in state but are omitted from the active unit list, formation step totals, tile/detail pips, Support rows, and Support choices, and moving a unit to waiting clears any Support reference to it without resetting steps (moving it back restores visibility and Support eligibility at the same steps). Each side panel also shows `FormationIndependentSection` beneath its formation tiles with Unassigned and Assigned groups, per-unit in-play/waiting status, keyboard-free +/- step controls bounded to roster steps, move-into-play/move-to-waiting actions, assignment status, and an `IndependentAssignmentDialog` picker listing Unassigned plus each in-play formation on that side (direct reassignment moves the unit and clears its old Support); waiting independents cannot be assigned, and removing a formation unassigns its independents while preserving steps. A Support section plus `SupportPickerDialog` (keyboard-free unit buttons, toggle-off, Clear support, Done) selects in-play intrinsic Support units and in-play independent units assigned to that formation, grouped as Formation units and Independent units; Support rows render either source's live steps through the same `UnitStepRow` and update the shared intrinsic or independent unit state. Support options already used by another formation on the same side are disabled and marked Used elsewhere; removed formations, reassignment, unassignment, and waiting clear their Support references. Detail also has Remove from play; closing detail restores the opposite side list. All controls are buttons/steppers/pickers with no typed input. Working selection, added formations, marker edits, artillery pool/assignment/move edits, unit step edits, unit waiting/in-play moves, independent status/steps/assignment edits, and Support edits survive close/reopen within the session without reloading saved state and are cleared on System exit; those edits and Clear Done mark state unsaved and Save writes the version-1 document to the server slot online-only with no local copy, queue, or auto-retry.
- `TableSurface.vue` — wraps `ToolSurface tool="table"` and renders `GameTable` keyed by the active table record id with its `content` cast to `TableDocument`, owning `module_id`, and `tableSlug`. Its header displays the game-data record `name`; closing clears `gameDataPanel.openTableId`. It has no search/settings or session state, but shares the tool surface's dock/modal, pin, resize, and modal guard behavior. Because `GameTable` unmounts when the surface is closed and remounts on a different table id, all picker selections/contexts are ephemeral and reset on close/reopen/switch. `GameTable.vue` renders the table title, generic `TableContextControls.vue` when `content.contexts` is present (choice enums as selects, `number` contexts as numeric inputs, bounded choice contexts such as `range-band` as a numeric hex-range input mapped through inclusive `min`/`max` choice bounds and showing the resolved band), a generic `TableHelperSummary.vue` when the table slug is `to-hit` (calling the calculator in `lib/toHitHelper.ts` over the shared `lib/twoD6.ts` distribution), ordered `modifier_list` blocks (`ModifierListBlock.vue`: column labels in authored order, entry values/labels, inline note markers from `entry.refs` via `TableNoteRefs.vue`, inline `TablePickerControl.vue` for picker-capable entries, a per-block signed selected total, and a table-level notes list) and `grid` blocks (`GridBlock.vue`: sparse multi-row headers with row labels and `span` groups rendered as `colspan`, with empty filler header cells keeping later cells aligned to their column ids, stable column/row IDs, positional typed cells (scalar, `{ value, style?, refs? }`, or multi-part `{ parts: [{ key, value, style?, refs? }] }`), row-level note refs/styles, inline note markers in headers/cells/parts, click-to-toggle row/column highlighting on row labels, all header cells/fillers covering the active column, and body cells, inline picker toggles on picker-capable rows, a shared `BlockPickerTotal.vue` signed selected total, and a `data-grid-scroll` `overflow-x-auto` container for responsive horizontal scrolling). Picker controls support `fixed`, `choice` (option selector), `quantity` (integer count × `per_unit`), and `context_lookup` (modifier `values[activeChoice]` or grid-row integer cell in the column whose id equals the active choice), show signed integer contributions (`+n`/`-n`/`0`), and update totals/probability when a context input changes; entries/rows without picker metadata remain display-only. The To Hit helper summary displays Basic TH# from C3 (selected target-type row, `th-color` part key, active `range-band` column), C4 total from C4 grid-row picker selections by active range band, Modified TH# (Basic + C4), C5/C6 DRM total from selected modifier entries, and raw `P(2d6 + DRM ≤ Modified TH#)` as a percentage; combinations with no C3 part (e.g. Area with black) show `—` for Basic/Modified TH# and probability. It does no dice rolling, result lookup, rules-legality, availability, or special-hit handling. All text runs through `RuleContent` with the table Module id, so rule tokens open the existing rule popups; note markers and text render through the table-level notes list and presentation classes map to `tableStyles.ts` only. Styles are presentation-only and never carry semantics. IFT renders through these generic components as a matrix grid plus separate `IFT FP MODIFIERS` and `IFT DRM` modifier lists (display-only, no picker controls); Ambush renders as a modifier list; To Hit renders one document with C3/C4 grids and C5/C6 modifier lists with its interactive picker/helper. There are no per-table components.

## Search, Popups, And Content Rendering

### Content Tokens And Markdown

Renderer: `frontend/src/lib/renderContent.ts` is the low-level Markdown/token primitive. Rule-link content goes through one seam: `frontend/src/composables/useRuleContentRenderer.ts` (function form) and `frontend/src/components/RuleContent.vue` (template form).

The seam pairs every Rule link's resolver state — read through `contentStore.ruleReferenceState` — with the content's owning Module id, and returns sanitized HTML together with that Module id as the `data-rule-context` the delegation layer reads. `RuleContent` binds both on its root element, so callers do not pair a resolver with a different Module or supply only half of the pair; delegation callers do not read the attribute themselves. Omitting the Module still renders plain Markdown for labels and titles; a Rule link in unowned content resolves without a Module context instead of defaulting to `active`.

Text is strict Markdown (`markdown-it` with `html: false`). Raw HTML tags are escaped and shown as literal text; markdown-it validates link schemes, and the result is still sanitized by DOMPurify as defence-in-depth. `renderContent` defaults to inline mode (titles, labels); pass `{ block: true }` for rule content, index definitions/notes, and other block text.

Supported inline content tokens:

- `{{L:1.2}}` -> rule link by number
- `{{L:1.2#Custom label}}` -> labeled rule link
- `{{L:1.2-1.4}}` -> rule range link
- `{{L:core:3.4}}` -> rule link to rule `3.4` in the core module; its default display text uses the core module's actual slug (for example `bcs:3.4`)
- `{{A:TERM}}` -> acronym popup term
- `{{I:image-key}}` -> rule image from `/api/rules/images/{filename}`
- `<ex>...</ex>` -> example block markup
- `[color:red]...</color]` -> whitelisted color span (invalid names stay plain text)

Block directives use fenced `::: ...` containers and must be rendered in block mode:

- `::: list marker=diamond` / `::: list marker=check` -> list with the corresponding CSS marker; `marker` defaults to `diamond`.
- Unknown directives or marker names are left as literal text so typos remain visible.

### Rule Popup System

Files:

- `frontend/src/composables/useRuleLinkTargets.ts` (the Rule-link delegation interface)
- `frontend/src/composables/useRuleDelegation.ts`
- `frontend/src/stores/interaction.ts`
- `frontend/src/components/RulePopupOverlay.vue`
- `frontend/src/composables/useRuleContentRenderer.ts` / `frontend/src/components/RuleContent.vue` (renders links and binds their Module context)

Link resolution has one interface: `useRuleLinkTargets()` exposes `readTarget(node)` — the nearest rendered `a[data-rule-number]`/`a[data-rule-range]` anchor (non-anchor elements such as a search result row's Rule-number span are not links), its `data-rule-module` or enclosing `data-rule-context`, and its `data-rule-disabled` state — and `resolveTarget(target)`, which calls `contentStore.resolveRuleReference` for one Rule or `contentStore.resolveRuleRange` once for both endpoints. It also supplies `unavailableMessage(target)` for the state-specific unavailable-target explanation (`unavailable`, `error`, `ambiguous`, or unresolved). The reader, the popup, and search all use it; delegation callers do not read the context attribute themselves, parse a range, or re-derive a target.

`useRuleDelegation(options)` is the one navigation registration: it receives the reader's `navigateRule`/`navigateRange` outcome, registers the same outcome with the interaction store for popup links, and disposes that registration when the reader unmounts. `SystemView` calls it once. `RulePopupOverlay` navigates links it resolves with `interaction.navigateRule`/`navigateRange`; `GlobalSearchOverlay` keeps its own route push and overlay close but uses the shared interface for every link click.

Current behavior:

- Uses one document-level pointer-aware event delegation seam (mouseover, pointerdown, click, keydown) rather than per-link listeners; no per-link Vue handlers are added.
- Rendered links carry `data-rule-state`: `active`, `inactive` (readable but unselected module; still clickable and visually distinct), `unavailable` (broken), `error` (module content failed to load), or `ambiguous` (multiple Rules claim a global number). Disabled, unavailable, error, ambiguous, and unresolved links never navigate; hovering them for the 150ms delay or tapping them with touch/pen opens the popup with a state-specific unavailable-target message (for example `Rule unavailable.` or `Target unavailable.`). This includes links inside Index entries and inside popup content. Disabled link clicks outside the popup are captured to block navigation and any containing control while showing the unavailable message; inside the popup, the overlay handles its own links in place without repositioning the popup to the child link.
- Mouse hover opens an enabled rule-number or range link popup after the existing 150ms delay; a desktop mouse click continues to navigate directly. Pointer capability is judged from the pointer event type, not a hover-only media query, so hybrid touchscreen devices keep both mouse and touch behavior.
- A touch/pen tap on an enabled rule-number or range link opens its popup immediately on first tap and suppresses direct navigation; the popup's Open/Open range action navigates through the shared interaction outcome. Synthesized mouseover/click events after touch are ignored for Rule links, ranges, and acronym triggers, including their containing click handlers, so a tap cannot open, navigate, or activate a row twice.
- Touch/pen tap or hover on acronym terms shows every matching top-level entry (`parent_id === null`) in the active Index, including duplicate terms, when acronym popups are enabled; nested entries are excluded. A term with no matching top-level entry, including one that only has nested entries, opens the popup with “No Index entry found for `<term>`”. Definitions render through the safe content renderer with their source Module context; matching entries are labelled by Module when needed. With acronym popups disabled, acronym tokens remain completely inert (no popup or message) while Rule popups still work. A touch/pen tap on an acronym inside a clickable container opens its popup without triggering the container's click handler.
- Tapping or clicking outside the popup dismisses it, as does Escape; pointer/mouse interaction inside the popup keeps it open, and the existing hover-out hide timing remains. Popup positioning, including viewport clamping and above/below placement, is shared by mouse and touch opening.
- Unavailable/missing-target explanations use the typed `message` popup content state rendered by the existing `RulePopupOverlay` in the same positioned surface as Rule, range, and acronym popups; no toast or duplicate overlay is introduced. Existing Rule/range/acronym popup content and navigation outcomes are unchanged.
- Popup state is shared singleton state.

### Global Search

Component: `frontend/src/components/GlobalSearchOverlay.vue`
Shared policy module: `frontend/src/lib/search.ts`

The pure `lib/search.ts` module owns query normalization, active-Module and visible-Index-entry filtering, ranking, sorting, grouping, the shared result cap (10), and show-all/pagination policy; it has no Vue, Pinia, router, or DOM imports. Rules match number and title only (never Rule body content), with number matches before title matches and top-level before nested then number tie-break. Index entries match terms and definitions, with term matches before definition matches and definition-only matches carrying a short definition snippet; Index ordering stays root-before-nested, then match quality, then alphabetical. Active Tables match name and slug; the active SOP matches its display/content title, name, and `SOP`/`Sequence of Play` aliases; current toolbar tool entries match their tool-surface names. Table, SOP, and Tool matches use the shared match-quality ranks with alphabetical label tie-breaking (best rank across searchable fields). Results use a generic shape (`kind`, stable `id`, `label`, optional `snippet`, navigation `target`) grouped in fixed kind order — Rules, Index entries, Tables, Sequence of Play, Tools — with empty groups omitted.

`GlobalSearchOverlay`, `IndexTab` text search (debounced), `RuleSearchInput`, and `IndexEntrySearchInput` consume the shared module; the pickers keep their narrower scopes, exclusions, and compact dropdowns. The overlay feeds active Tables (`contentStore.activeTables`), the active SOP projection (`contentStore.activeSop`), and current toolbar tool entries (only when the toolbar entry exists). `IndexTab` text search presents the shared Index group with the shared cap/show-all; its letter browsing remains separate and paged at 50 root entries through the shared pagination helper. Expansions reset when the query changes.

Searches the active scope only — Core-only when no Module is selected, otherwise Core plus the selected Module:

- rules (number and title only)
- visible index entries (term and definition)
- active Tables (name and slug; selected-Module overrides apply)
- the active SOP (title/name and `SOP`/`Sequence of Play` aliases; selected-Module-first with Core fallback)
- current toolbar tool names (Tables when active Tables exist; Sequence of Play/SOP when an active SOP exists)

Inactive Modules, Game data without a search surface (vehicles, ordnance, formation rosters), Table bodies/notes, and future tool data are excluded.

Selection behavior:

- Rule result -> navigate to `system-rule`
- Index result -> keeps the existing `IndexEntryResult` outcome (including its `see-also` term query behavior); definition matches display the snippet in place of the full definition
- Table result -> opens that Table in the shared tool surface (`openTable`, using the active selected-Module override when one exists) and closes the overlay
- SOP result -> opens the Sequence of Play surface and clears any open Table (`openSop`), then closes the overlay
- Tool result -> performs the same action as its toolbar entry (Tables opens `TablePickerDialog` through shared `gameDataPanel.tablePickerOpen`; Sequence of Play toggles SOP) and closes the overlay
- Enter still selects the first Rule result; result rows remain keyboard-selectable
- A Rule or range link inside a result resolves through `useRuleLinkTargets`; search keeps its own route push and overlay close, and only rendered anchors are treated as links (a result row's Rule-number span still selects the row).

### Proofreading

`ProofreadDialog.vue` and `stores/proofread.ts` list only Rules and Index entries; SOP/game-data records expose no proofread entry, toggle, or navigation. Backend proofread support for game data exists without a frontend surface.

## Forms And Validation

- Forms use `vee-validate` without client-side schemas.
- Validation is server-driven.
- Dialog mechanics live in `frontend/src/composables/useDialogMechanics.ts`, which composes `useModalShortcutGuard` and `useUnsavedChangesGuard`. It owns the guarded `@update:open` handler (Escape and the X), the guarded Cancel handler, the discard confirmation (`confirmOpen` for the single `DiscardChangesDialog`), submit loading (`submitting`), and close-on-success (`runSubmit`). A failed or rejected submit leaves the dialog open so `setErrors(...)` can render field errors.
- The authoring dialogs `EditRuleDialog`, `EditIndexEntryDialog`, `ReleaseVersionDialog`, `CreateModuleDialog`, `CreateSystemDialog`, and `RetrofixDialog` all use that interface. `RetrofixDialog` uses only the open/close/dirty mechanics; its editor owns saving and closes the dialog after a successful save.
- `MetadataEditForm` (`frontend/src/components/systems/MetadataEditForm.vue`, values/config types in `metadataForm.ts`) is the shared System/Module metadata edit screen form: it owns vee-validate field state, server validation error mapping (including `config.cover_image`), success/error toasts from caller-supplied messages, the cover-image field and preview, and the header Back/Cancel plus post-save navigation to `system-details` (history-back with a `system-details` fallback). Views supply loading/not-found/permission state, a `MetadataFormConfig` (title, description, test prefix, entity name, and screen messages), initial values, and the save operation; each view keeps its loading/not-found/permission checks, `nonReaderEntry.enter(systemId, { reload: true })` load/fill, and payload rules (System sends the full config, Module merges its existing config and keeps `slug`/`sort_order`).
- The simulated-join flow lives in `useSimulatedJoin` (`frontend/src/composables/useSimulatedJoin.ts`) and `SimulatedJoinDialog` (`frontend/src/components/systems/SimulatedJoinDialog.vue`): the composable owns open/joining state, `membershipStore.joinSystem`, close-on-success, and the shared success/error toasts; the dialog owns the simulated-payment copy, Cancel/Confirm actions, and `useModalShortcutGuard`. Each entry point passes its own `data-test` hooks and system name; Module detail supplies `onJoined: load`, while System presentation relies on `joinSystem` refreshing membership state.
- Every modal blocks global shortcuts, except that `s` may still close the SOP's own full-screen modal. Dialog components call the modal guard while open; `SimulatedJoinDialog` guards its own open state and `ModuleDetailView` guards its subscription action dialog (`actionOpen`); `GlobalSearchOverlay` blocks through `shortcutStore.overlayOpen`; and the open `DiscardChangesDialog` counts as its own modal.
- Pattern used throughout:
  - submit through a store action inside `runSubmit(...)`
  - if `store.errors` exists, feed it back into the form with `setErrors(...)` and return `false`
  - return `true` only when the write committed and the dialog may close
  - let non-validation failures bubble to the global error handler

## Theme And Persistent UI Settings

- The app is dark-only.
- Theme color is a single-hue OKLCH palette generated from `appSettings.themeHue`.
- `AppSettingsView` currently exposes two user settings:
  - acronym popups on or off
  - theme hue or preset

## Key Files

- Routing: `frontend/src/router/index.ts`, `frontend/src/router/auth.ts`, `frontend/src/router/accessDecision.ts`
- Root shell: `frontend/src/App.vue`
- UI shell and guards: `frontend/src/components/systems/SystemHeader.vue`, `frontend/src/composables/useModalShortcutGuard.ts`, `frontend/src/composables/useDialogMechanics.ts`
- Shared metadata edit form and simulated join: `frontend/src/components/systems/MetadataEditForm.vue`, `frontend/src/components/systems/metadataForm.ts`, `frontend/src/components/systems/SimulatedJoinDialog.vue`, `frontend/src/composables/useSimulatedJoin.ts`
- Left panel: `frontend/src/components/systems/LeftPanelShell.vue`, `frontend/src/components/systems/LeftPanelContent.vue`, `frontend/src/composables/usePanelFocus.ts`, `frontend/src/composables/useRuleSelection.ts`, `frontend/src/components/systems/DraftBadge.vue`
- Search and popup behavior: `frontend/src/lib/search.ts`, `frontend/src/components/GlobalSearchOverlay.vue`, `frontend/src/components/systems/IndexTab.vue`, `frontend/src/components/systems/RuleSearchInput.vue`, `frontend/src/components/systems/IndexEntrySearchInput.vue`, `frontend/src/composables/useRuleLinkTargets.ts`, `frontend/src/composables/useRuleDelegation.ts`, `frontend/src/components/RulePopupOverlay.vue`, `frontend/src/stores/interaction.ts`, `frontend/src/lib/renderContent.ts`
- Game data surfaces: `frontend/src/components/game-data/ToolSurface.vue`, `frontend/src/components/game-data/SopSurface.vue`, `frontend/src/components/game-data/SequenceOfPlay.vue`, `frontend/src/components/game-data/SopSettingsPopover.vue`, `frontend/src/components/game-data/SopNodes.vue`, `frontend/src/components/game-data/SopStepItem.vue`, `frontend/src/components/game-data/TablePickerDialog.vue`, `frontend/src/components/game-data/TableSurface.vue`, `frontend/src/components/game-data/GameTable.vue`, `frontend/src/components/game-data/ModifierListBlock.vue`, `frontend/src/components/game-data/GridBlock.vue`, `frontend/src/components/game-data/TableContextControls.vue`, `frontend/src/components/game-data/TablePickerControl.vue`, `frontend/src/components/game-data/TableHelperSummary.vue`, `frontend/src/components/game-data/TableNoteRefs.vue`, `frontend/src/components/game-data/BlockPickerTotal.vue`, `frontend/src/components/formations/FormationManagerSurface.vue`, `frontend/src/components/formations/FormationSidePanel.vue`, `frontend/src/components/formations/FormationIndependentSection.vue`, `frontend/src/components/formations/IndependentAssignmentDialog.vue`, `frontend/src/components/formations/FormationTile.vue`, `frontend/src/components/formations/FormationDetail.vue`, `frontend/src/components/formations/AddFormationDialog.vue`, `frontend/src/components/formations/ValuePickerDialog.vue`, `frontend/src/components/formations/SupportPickerDialog.vue`, `frontend/src/components/formations/ArtilleryMoveDialog.vue`, `frontend/src/components/formations/UnitStepRow.vue`, `frontend/src/components/formations/StepBar.vue`, `frontend/src/lib/sopContent.ts`, `frontend/src/lib/formationRoster.ts`, `frontend/src/lib/formationState.ts`, `frontend/src/lib/tableStyles.ts`, `frontend/src/lib/tablePicker.ts`, `frontend/src/lib/toHitHelper.ts`, `frontend/src/lib/twoD6.ts`, `frontend/src/types/sop.ts`, `frontend/src/types/formation.ts`, `frontend/src/types/table.ts`, `frontend/src/stores/gameDataPanel.ts`, `frontend/src/stores/formationManager.ts`
- Rule and Index editing: `frontend/src/components/systems/EditRuleDialog.vue`, `frontend/src/components/systems/EditIndexEntryDialog.vue`, shared parent picker `frontend/src/components/systems/ParentPicker.vue` (with `frontend/src/composables/useParentSelection.ts`); delete and lint: `frontend/src/components/systems/DeleteRuleDialog.vue`, `frontend/src/components/systems/BrokenLinksDialog.vue`, `frontend/src/composables/useBrokenLinks.ts`
- Settings and theming: `frontend/src/stores/appSettings.ts`, `frontend/src/views/AppSettingsView.vue`
