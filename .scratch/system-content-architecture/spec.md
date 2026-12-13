# System-specific tools and Module content

**Status:** partially superseded

The Tool/table registry, override, formation-content, bookmark-slot, and frontend caching directions below have been superseded by the [frontend simplification discussion](../frontend-simplification/spec.md). Superseded issues 05–07 and 11 have been removed. The behavior delivered by issues 01–03 remains required. Issues 04, 12, and 13 remain paused.

## Problem Statement

Olgur mixes shared application behavior with ASL- and BCS-specific tools, data, and presentation. Adding a game Module should not require the shared shell to understand its rules, and adding data for an existing Tool should not require a frontend rebuild. Module selection, tables, Tools, Rule links, and access must work consistently across ASL, BCS, and future ZBS Modules.

## Solution

Keep shared **Olgur core** and ship System-specific implementations with the application. Modules supply their own content and may intentionally override a corresponding table or Tool. Use BCS Formation Manager and Module-supplied formation data as concrete design cases, then validate the approach against ASL and ZBS. Authored Scenarios and Save games are a separate postponed topic.

## User Stories

1. As a player, I want one shared shell for navigating Systems, Modules, Rules, indexes, tables, and Tools.
2. As a player, I want Core content plus at most one selected Module in browsing and search, so I can focus on the game I am playing.
3. As a player, I want accessible cross-Module Rule links to open without changing my selection, and unavailable or broken links to be visibly disabled.
4. As a player, I want separate index entries from active Modules, even when their terms match, and acronym popups to show every matching entry.
5. As a player, I want the selected Module's SOP when present and otherwise the Core SOP.
6. As a player, I want separate table and Tool browsers, with Module overrides replacing corresponding Core resources.
7. As a player, I want a small set of numbered table/Tool bookmark slots that follow the effective resource, and separate unlimited Rule bookmarks.
8. As a BCS player, I want the shared Formation Manager to use formation data supplied by my selected Module.
9. As a content maintainer, I want to import and reimport Module-specific data without a frontend rebuild for another Module using an existing Tool.
10. As a System developer, I want built-in or specialized table and Tool renderers to ship with Olgur without a third-party plugin system.
11. As an Editor or System admin, I want to read and proofread Live content for Modules I can manage; ordinary Subscribers should read Released content only.
12. As a player, I want one fully featured SOP viewer, including topic filtering when the content provides it.

## Agreed Direction

### Access, loading, and Module scope

- The **Core module** is always active. At most one other Module is active; with none selected, browsing, search, index, tables, and Tools are Core-only. Supporting several active non-Core Modules is deferred.
- Selection is a browsing preference, not an entitlement. An ordinary player reads Released content for accessible Modules. An Editor may read Live content for every Module they subscribe to in the same System, but may edit, publish, and proofread only Modules where they are an Editor. System admins retain access to every Module without requiring a Subscription. A Super admin is an emergency operator and needs no special personal-preference storage without a Membership.
- The main reader, tree, Index, and search use one source at a time: Live content in Draft mode or Released content in Release mode. Editorial comparison views, such as the Back-edit dialog, may load both sources.
- A temporary disconnect keeps the current Live/Draft reader and any open editor's unsaved input intact in memory, including after reconnect. The interface shows the offline/unsaved state and allows an explicit retry save once connected; it does not silently switch the displayed source, discard input, claim a save succeeded, or automatically persist or synchronize across reloads. A cold offline entry with no existing Live session may use the released cache.
- System admins and a Module's Editors may proofread that Module; ordinary players cannot. A standalone legacy Proofreader flag must not grant that ability. A general permission-system redesign and removal of existing role data are not approved here.
- On opening a System, load all Module content the user can read in the current mode, including Modules that are not active, before entering the reader. A failed load must not silently masquerade as unavailable content. Loading does not activate a Module.
- A Rule link uses `{{L:[MODULE:]RULE_NUMBER}}`. In a global-number System, Rule numbers are unique System-wide and links are bare. In a local-number System, a bare link targets the source content's Module and a Module prefix targets another Module. Selection does not change a link's target.
- Imports reject duplicate global Rule numbers, and a Module release is rejected if its Rule numbers conflict with another Module's latest release. Existing ambiguous links are disabled rather than resolving to an arbitrary Rule.
- An accessible inactive Module's Rule can be opened, including its children and supported ranges, without activating the Module. Such links look different from active links. Broken or unreadable targets share a visibly disabled state and must not respond to clicks or hover, including hover popups.
- The Index contains Core entries plus the selected Module's entries. Matching paths are not merged: display separate entries, with a Module label when needed. Acronym popups show all matching entries in the active Index, including duplicate terms; opening an inactive Rule does not add its Module's Index to that scope.

### Tools, tables, and bookmarks

- **Olgur core** is the shared application, distinct from a System's **Core module**. It provides shared navigation, discovery, search, opening, and hosting without interpreting System-specific behavior or data.
- Tools and tables are distinct player-facing browsers, but share one System registry and a System-scoped resource slug. System implementations ship with Olgur; independently installed plugins are not required.
- A resource's slug identifies the logical Tool or table, independently of its renderer. The resource supplies its renderer; built-in generic and shipped dedicated renderers are supported. Dedicated table registrations have hardcoded slugs; generic table slugs come from database JSON. The exact registration and delivery interfaces remain open.
- Every Module, including Core, declares the resources it provides. A selected Module's same-slug resource replaces its Core counterpart; unrelated active resources remain available. Content authors should avoid accidental slug conflicts; no separate override marker is specified. Adding a Module that uses a shipped implementation must not require a frontend rebuild.
- Players have separate, unlimited Rule bookmarks without shortcuts. Tool/table bookmarks occupy ten preliminary numbered slots, `0`–`9`, per user and System. Each stores the resource slug, has a button in the System browser's button bar, and opens the effective resource; an unavailable slot remains assigned but disabled. A Tool may also provide its own bookmarking capability.
- Defaults are `f` for search, `t` for the table browser, `o` for the Tool browser, and `0`–`9` for the corresponding slots. The old tree, index, bookmarks, and history shortcuts are not defaults. Slot shortcuts work even while another Tool or table is open, except while typing, when a control or Tool claims the key, or when an unsaved-changes safeguard must intervene.
- The selected Module's SOP takes precedence over Core; when neither exists, show a clear empty state. SOP is a built-in surface and need not register as a Tool.

### Module content

- BCS Core declares the shared Formation Manager. The selected game Module supplies formation information; without a game Module the Tool asks the player to select one. The formation-data format remains open. Authored Scenarios and their possible relationship to formation definitions are a [separate postponed topic](../scenarios-and-save-games/spec.md), not a prerequisite for this work.
- System-specific data, including formations, is imported, released, and delivered as Module content without a new hard-coded backend type for every data shape. Adding another Module that uses the shipped Tool must not require a frontend rebuild. Its exact format, validation, import, and release contract remain open; do not invent production content.
- A Module-dependent Tool must not silently carry the previous Module's data into another Module or discard unsaved work. The detailed save/discard flow is deferred with Save games.

### Sequence of Play

- Olgur core owns one fully featured SOP viewer for nested content, topic filtering, bolding, and popup lists. ASL supplies ASOP content and filtering as data; other Systems can use the viewer without topics.
- Preserve nested and combined ASOP filtering semantics using the real legacy JS and the authoritative ASOP PDF. Sentence fragments can contain nested tagged parts; the exact representation remains open.

## Testing Decisions

- Test externally observable behavior at the highest practical existing seams, rather than mirroring implementation details. Confirm proposed seams with the user during planning.
- Cover permission boundaries for Live versus Released content and proofreading, including ordinary Subscribers, Editors reading other subscribed Modules, unsubscribed Modules, System admins, and Super admins.
- Exercise Core-only and Core-plus-one scope, inactive Rule links and ranges, disabled links, duplicate index entries and acronym hits, and SOP fallback.
- Exercise discovery, overrides, resource-slug slots, shortcut guards, and unavailable resources through real navigation.
- Exercise Module-specific formation content through import, release, access, and existing offline delivery, without inventing production data.
- Test the shared SOP viewer with and without topic filtering. Compare ASOP nested and combined filtering against representative legacy-JS cases and the supplied PDF.

## Out of Scope

- Multiple active non-Core Modules; a general permission-system redesign; independently installed third-party plugins; a formation-data editor; alternate ASL rule formatting.
- Authored Scenarios and Save games are postponed as a [separate topic](../scenarios-and-save-games/spec.md), including detailed save, file, online, offline, conflict, retention, and legacy-compatibility design. The earlier directions in issues 08–10 and 14 are preserved there for later discussion, not approved for implementation.
- The frontend redesign, Matrix theme, independent content font sizing, personal index entries, and caching redesign are separate work. See the next-features list.
- The exact ASOP, resource, and Module-content schemas remain to be decided.

## Further Notes

- Use ASL and BCS as the concrete design cases; Holland '44 is the next intended ZBS case. Current Holland data has import and index issues that need investigation before use.
- The authoritative ASOP PDF supplied by the user is `backend/data/asl/PDFs/asop.pdf`. The other PDFs in that directory contain tables, some of which the user may want to integrate later.
- The current branch's frontend redesign is not desired; do not assume it is the target design or undo it without discussing the replacement.
- The Core-plus-one direction supersedes the older frontend-menu-restructure plan for future work. Existing reference docs may still describe current code until that work is implemented.
- Open decisions include resource registration and delivery, Module-content validation and import, and what previously cached content may do after access is lost. Resolve these against real cases rather than assuming a generic framework.
- Issues 12 and 13 record existing Live-access and proofreading mismatches; neither is fixed by this planning revision.
- The earlier unfinished cross-Module Rule-link changes were discarded at the user's request; issue 01 was implemented anew.
