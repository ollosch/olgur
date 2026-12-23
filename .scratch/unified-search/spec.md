# Unified search — spec

Status: ready-for-agent
Type: spec
Date: 2026-12-23
Source: architecture review 2026-12-21, candidate #15

## Problem Statement

Search policy — visibility filtering, ranking, ordering, result grouping, and result caps — is copied across the global overlay, the Index tab, and the Rule and Index search inputs, so the same query can produce different results on different surfaces. Matching is also narrow: Rules match only number and title, Index entries match only terms, and Tables, the Sequence of Play, and tool names cannot be found from search at all. Players have to know where to look instead of using one search entry point, and future tools have no simple search result shape to contribute names to.

## Solution

Introduce one pure ranked-search module that owns filtering, ranking, sorting, grouping, and result caps across every search surface. It searches Rule numbers and titles only (never Rule body content), Index terms and definitions (with definition snippets), active Table names and slugs, the active Sequence of Play title/name, and current tool-surface names. The overlay, Index tab, and search inputs consume the same module. Future tool-provided indexed data is acknowledged as a later contributor; no speculative contributor registry is built now.

## User Stories

1. As a player, I want typing a Rule number or title in search to find the Rule, with number matches ranked before title matches, so lookup stays fast.
2. As a player, I want Rule body content excluded from search, so long body-text matches do not clutter results.
3. As a player, I want searching an Index term or a word in an Index definition to find the entry and show a snippet of the matching definition, so I can recognize the right entry.
4. As a player, I want search results limited to the active Modules and visible Index entries, so hidden or out-of-scope content never leaks into results.
5. As a player, I want searching for an active Table name or slug to find that Table and open it in the shared tool surface.
6. As a player, I want searching for the active Sequence of Play title or name to find it and open the Sequence of Play surface.
7. As a player, I want current tool-surface names such as Tables and Sequence of Play to be searchable, and selecting a tool result to perform the same action as its toolbar entry.
8. As a player, I want results grouped by kind — Rules, Index entries, Tables, Sequence of Play, and Tools — so I can scan the right section.
9. As a player, I want one ranking and result-cap policy with a shared “show all” expansion, so the overlay and Index tab never disagree about what matches.
10. As a player, I want choosing a Rule result to navigate to the Rule, an Index result to preserve its existing Index-entry outcome, a Table result to open that Table, and a Sequence of Play result to open the Sequence of Play.
11. As a player using the Index tab, I want letter browsing to keep working as today while text search uses the shared search policy.
12. As a player using the Rule or Index search input, I want the same matching and ranking as the global overlay.
13. As a keyboard user, I want existing search open/close, arrow navigation, Enter selection, and Escape dismissal behavior preserved across the overlay and Index tab.
14. As a player, I want queries matching the same term across several active Modules to remain distinguishable and deterministic.
15. As an Editor or System admin, I want editing Entry dialogs and other existing search-like pickers to keep their current result behavior where their scope differs, while using the shared ranking primitives.
16. As a maintainer, I want one pure search module interface used by every search surface, testable without Vue, Pinia, or the DOM.
17. As a maintainer, I want future tool-provided indexed data to be addable later through one seam without rewriting ranking, but I do not want a speculative registry now.
18. As a maintainer, I want the search result shape to be generic enough (kind, identity, label, optional snippet, and navigation target) to accept a future tool contributor.
19. As a maintainer, I want search policy tests in one place instead of copied across overlay and tab tests.
20. As a player with an empty or single-character query, I want the existing behavior preserved: no results until a meaningful query, while exact single-character rule/index matches still follow current ranking rules.

## Implementation Decisions

### Search module

- One pure search module owns scope filtering, ranking, sorting, grouping, and pagination/caps. It accepts a query and the active content projections; it does not read Pinia, router, or DOM state directly.
- The module exposes a typed result shape with a kind, stable identity, display label, optional snippet, and navigation target. The shape is generic enough for a future tool contributor but no contributor registry or tool-indexing interface is created in this spec.
- Search surfaces consume the module: the global overlay, the Index tab, the Rule search input, and the Index-entry search input. They no longer keep local copies of visibility checks, rank thresholds, comparators, or cap calculations.
- One result grouping/order and cap policy is shared by the overlay and Index tab, including a shared “show all” behavior. Surface-specific behavior is limited to presentation and the target action.
- Existing Index-tab letter browsing remains separate from text search.
- Existing icon-only search inputs retain their compact result presentation but use the shared ranking and visibility decisions.

### Searchable sources

- **Rules:** number and title only. Rule content body is never indexed or matched. Existing number-before-title ranking is preserved, with nested versus top-level ordering preserved.
- **Index entries:** term and definition. Only visible entries in the active Index are eligible. Definition matches produce a short snippet; term matches rank before definition matches; root-versus-nested ordering follows existing Index comparison rules.
- **Tables:** active Tables by name and slug, resolved across active Modules with the selected Module override. Selecting a Table opens it in the shared tool surface. Table body content and notes are not searched in this spec.
- **Sequence of Play:** the active SOP title/name, plus the current toolbar label/alias, opens the Sequence of Play surface.
- **Tools:** names of current tool surfaces exposed by the toolbar (Tables and Sequence of Play), and any future tool that registers a searchable name; selecting a tool result performs the same action as its toolbar entry. Future tool data indexing is deferred.
- Search is scoped to active Modules only; inactive Modules and Game data kinds without a search surface (for example ordnance and vehicles) are excluded.

### Ranking and paging

- Rule ranking follows existing number then title ranking. Index ranking follows exact-term/prefix/contains with root-before-nested and alphabetical tie-breaking. Table, Sequence of Play, and Tool names use the same match-quality ranks and alphabetical tie-breaking.
- Results are grouped by kind in a fixed order (Rules, Index entries, Tables, Sequence of Play, Tools), with empty groups omitted.
- One pagination/cap policy determines the default number of visible results per group and the “show all” count; no surface reimplements result slicing.
- The search module does not mutate content or navigate; it returns results and targets for callers to execute through the existing navigation outcomes.

### Future extension

- The result shape and module boundary leave room for a future tool to contribute searchable entries or data when a real Tool exists.
- No tool-indexing registry, opt-in schema, or vehicle/ordnance indexing is built now.
- The existing Rule-reference and Index-entry rendering modules remain the only content-resolution seams; search results navigate through the existing shared outcomes.

## Testing Decisions

- Good tests verify ranking, visibility, grouping, snippets, and paging as pure search-module behavior. Component/view tests verify that the overlay, Index tab, and search inputs call the shared module and perform the right navigation without reimplementing policy.
- Prior art includes the existing global search overlay tests, ranking utility tests, and Index tab/view tests.
- Explicit regression tests cover: Rule body text never matches; Index definitions do match with a snippet; hidden or inactive Index entries never appear; Table names/slugs appear; active Sequence of Play and toolbar/tool names appear; selected-Module overrides resolve; shared result caps and “show all” behave consistently; future result shape remains generic without adding a registry.
- Tests for duplicated view-level ranking/filtering move into search-module tests; view tests keep only integration behavior.
- Required checks: frontend unit/component tests, type-check, and lint remain green; existing global search shortcut and Index tab behavior remain verified.

## Out of Scope

- Searching Rule body content (`rule.content`) — explicitly excluded.
- Searching Table contents, notes, or helper data beyond Table names and slugs.
- Tool-provided data indexing, a contributor registry, or searching ordnance/vehicles.
- Personal index entries and cross-System search.
- Redesigning the search overlay, Index tab visual layout, or global search shortcut behavior.
- Changing the Index letter-browsing UI or navigation outcomes.
- Backend content changes, touch popups, and shell/device-copy deepening.

## Further Notes

- Domain vocabulary follows `GLOSSARY.md`: Rule, Index entry, Table, Sequence of Play (SOP), Tool, System resource, Module, Active Module.
- Architectural vocabulary follows the codebase-design skill: module, interface, implementation, depth, seam, adapter, leverage, locality.
- The user confirmed that tool data indexing will return with a future tool (for example, the ASL vehicle browser); this spec keeps the result shape simple and defers the registry.
