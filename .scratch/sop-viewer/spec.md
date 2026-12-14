# Sequence of Play viewer and format — spec

Status: ready-for-agent
Type: spec
Date: 2026-12-14
Source: design grilling from the legacy ASOP HTML/JS, the authoritative ASOP PDF, and the current viewer/placeholder code

## Problem Statement

Opening the Sequence of Play today shows a placeholder rather than the real content. The legacy ASOP viewer and its data were built around a flat tag list that cannot represent the legacy filter semantics: the old ASOP has nested tagged spans (AND) and combined topic lists (OR), and hiding a topic must not leave orphaned punctuation or empty containers behind.

The ASL ASOP source is also split across two authorities: the current PDF contains the authoritative text, while the much older HTML/JS source contains the topic taxonomy and filtering labels. The existing example JSON is incomplete and loses both the AND/OR structure and parts of the current PDF text. The viewer must be generic enough for other Systems and for SOPs without topics, while the ASL content can still expose ASL concepts such as the Advanced Sequence of Play title, attacker/defender/both badges, and the sniper marker.

Users also need their topic selection and SOP presentation choices to be remembered, but the viewer must not own membership persistence directly. Scenarios and Tools will later need to provide and save the same SOP state through init/save-style hooks.

## Solution

Build one generic Sequence of Play format and one shared viewer for every System.

The ASL ASOP is regenerated from the authoritative PDF with the legacy topic tags attached. Each sentence is one displayed line. Conditional content is represented as a small tree of text, tagged spans, shared-term rule references, and nested lists, so a hidden span removes its own punctuation and a hidden nested list removes its braces and trigger. Nested lists render either inline as in the rulebook or as a compact popup trigger, controlled by a content-level default and a per-member override.

The toolbar opens the real viewer in the existing responsive surface: a full-screen modal on narrow screens, or a docked right panel when the viewport is wide or the panel is pinned. The obsolete full-page SOP route is removed. Topic filtering becomes a two-state checkbox UI; topic selection and the nested-list presentation override are membership preferences saved explicitly with Save, while Reset only clears hidden topics locally.

## User Stories

1. As a reader, I want the toolbar Sequence of Play button to open the actual Sequence of Play, so that I do not see a placeholder.
2. As a reader, I want the SOP toolbar button hidden when the active Modules provide no SOP, so that I am not offered an empty action.
3. As a reader, I want the selected Module's SOP to win over the Core SOP, so that Module-specific sequence content takes precedence.
4. As a reader, I want Core SOP to remain available when the selected Module has no SOP, so that the System still has a usable sequence.
5. As a narrow-screen reader, I want the SOP in a full-screen modal, so that the content is readable without a cramped docked panel.
6. As a wide-screen reader, I want the SOP docked as a right panel, so that I can read rules and sequence side by side.
7. As a reader, I want to pin the SOP panel, so that opening it still docks it on a narrow screen.
8. As a reader, I want the docked SOP panel to resize, so that I can balance it against the rule reader.
9. As a reader, I want the panel header to show the SOP's display title, so that ASL can say “Advanced Sequence of Play” while other Systems use their own title.
10. As a reader, I want every phase and the pre-game section collapsible, so that I can focus on the current phase.
11. As a reader, I want phases and the pre-game section collapsed by default, so that the SOP opens compactly.
12. As a reader, I want the viewer to remember which sections I expanded while I close and reopen the SOP, so that returning to it does not lose my place.
13. As a reader, I want the remembered section state scoped per SOP and only for the current session, so that no stale collapse state leaks across reloads.
14. As a reader, I want a search box inside the SOP, so that I can find a step quickly.
15. As a reader, I want search to auto-expand matching phases, so that results are visible without extra clicks.
16. As a reader, I want search to operate only on content that is visible under my current topic selection, so that hidden topics do not produce confusing results.
17. As a reader, I want search to include text inside nested lists, so that a rule reference inside a collapsed popup list is still findable.
18. As a reader, I want each original ASOP sentence displayed on its own line, so that the sequence is scannable.
19. As a reader, I want a sentence line to show its remaining visible fragments when only part of the sentence's tagged content is hidden, so that filtering stays precise.
20. As a reader, I want a line, step, part, or phase to disappear when no visible content remains, so that empty containers do not clutter the SOP.
21. As a reader, I want hidden conditional spans to remove their own punctuation, so that I never see orphaned parentheses, commas, or periods.
22. As a reader, I want hidden nested lists to remove their braces, trigger, and adjacent spacing, so that rulebook punctuation stays correct.
23. As a reader, I want inline nested lists to render exactly like the rulebook when that mode is selected, so that the SOP reads as the authoritative document.
24. As a reader, I want popup nested lists to render as a compact trigger, so that long exception lists do not dominate the SOP.
25. As a reader, I want a popup nested list to appear on hover or click like a rule popup, so that the interaction matches the rest of the app.
26. As a reader, I want a nested-list trigger hidden when all of its items are filtered out, so that it never opens an empty popup.
27. As a reader, I want a popup nested list to list only visibly allowed items, so that topic filtering applies inside the popup.
28. As a reader, I want rule links inside SOP sentences and nested list items to open the existing rule popups, so that I can navigate to the full rule quickly.
29. As a reader, I want a shared term such as “LC” to remain visible when either of its rule references is visible, so that independently filtered rule links do not duplicate or lose the term.
30. As a reader, I want each shared-term rule link filtered by its own topic condition, so that selecting one relevant topic still shows the useful reference.
31. As an ASL reader, I want attacker/defender/both badges on steps, so that I can see who acts without reading the sentence.
32. As an ASL reader, I want the sniper marker and footnote filtered by the relevant topics, so that ASL-specific presentation behaves like the rest of the content.
33. As a reader, I want the SOP introduction and notes shown, so that the authoritative meaning and precedence text is not lost.
34. As a reader of another System, I want to use the same viewer for a different SOP title and content, so that Olgur core is not ASL-specific.
35. As a reader, I want a SOP without topics to render without a topic filter, so that Systems without filtering still work.
36. As a reader, I want a SOP without nested lists to render normally, so that the format is optional in practice.
37. As a reader, I want to toggle a topic visible or hidden with one checkbox, so that filtering is simpler than the legacy three-state control.
38. As a reader, I want a group checkbox to hide or show all of its topics, so that broad filtering is fast.
39. As a reader, I want a partially selected group to show a partial state, so that I can tell some subtopics are hidden.
40. As a reader, I want leaf topics such as “Design your own” and “Pre-game sequence” to be directly checkable, so that groups without subtopics are still filterable.
41. As a reader, I want Reset to restore all topics to visible without immediately saving, so that I can inspect the default before committing.
42. As a reader, I want Save to persist my hidden topics and nested-list presentation choice, so that my SOP preference is remembered.
43. As a member, I want my SOP topic selection persisted per user and System, so that it does not affect other members.
44. As a member, I want my nested-list presentation choice to override the System's default, so that I can choose popup mode while the content default stays rulebook-like.
45. As a member, I want both SOP settings to save through one explicit action, so that persistence is predictable.
46. As a member, I want the Save button to report success, so that I know my preference was stored.
47. As a future scenario user, I want the SOP preference state to be serializable and separable from membership persistence, so that scenarios can later supply and save it through Tool hooks.
48. As a reader, I want all SOP text to come from the authoritative PDF, so that the sequence matches the current rulebook.
49. As an ASL reader, I want the legacy topic taxonomy preserved, so that the filter labels remain familiar and complete.
50. As an ASL reader, I want new or reworded PDF passages marked TODO for manual review, so that uncertain tags are visible rather than silently wrong.
51. As an ASL reader, I want every brace group represented as a structured nested list, so that popup mode can declutter the whole SOP.
52. As a maintainer, I want a converter/validator against the PDF and legacy sources, so that omissions and broken rule links are caught.
53. As a maintainer, I want global search to exclude SOP records, so that search results only contain things that have a meaningful open action.
54. As a maintainer, I want the obsolete full-page SOP route removed, so that there is only one SOP surface.
55. As a maintainer, I want proofreading to remain limited to Rules and Index entries for now, so that SOP records are not presented as proofreadable.
56. As a maintainer, I want the import to take the SOP display title from the source JSON, so that every System can name its sequence without a code change.
57. As a maintainer, I want bold-topic support removed end-to-end, so that the viewer and membership contract do not carry a dead three-state feature.
58. As a maintainer, I want tests to use portable representative fixtures rather than workspace-only ASL data, so that CI does not depend on ignored data files.

## Implementation Decisions

### Domain vocabulary

- The canonical generic term is **Sequence of Play**; its abbreviation is SOP. Only ASL has an **Advanced Sequence of Play (ASOP)**, which is the SOP's display title for ASL.
- Settings scopes are distinguished by ownership:
  - **Olgur preferences**: app/device UI preferences.
  - **System configuration**: shared, admin-owned System settings.
  - **Membership preferences**: per-user, per-System preferences such as hidden SOP topics and the nested-list presentation override.
  - **Module configuration**: shared, admin-owned Module settings.
  - Tool, Scenario, and Save-game state are not settings; they are future per-user/per-play state.
- Panel pins keep their existing persistence for now. The existing `sopPanelPinned` name is acknowledged as misleading because the docked panel is a generic reader/tool surface; renaming is deferred.

### SOP content format

The format is content-driven and System-agnostic. A root content object contains a title, presentation defaults, topic groups, optional intro lines, an optional pre-game section, and phases. The JSON title is the source for the imported `game_data.name`; runtime display uses `game_data.name`.

Decision-rich schema shape:

```json
{
  "title": "Advanced Sequence of Play",
  "presentation": { "nestedLists": "inline" },
  "topics": {
    "groups": [
      {
        "slug": "terrain",
        "label": "Terrain",
        "ref": "B",
        "topics": [{ "slug": "bridge", "label": "Bridge", "ref": "B.6" }]
      },
      { "slug": "design-your-own", "label": "Design your own", "ref": "H", "topics": [] }
    ]
  },
  "intro": [{ "nodes": [{ "text": "…", "tags": ["snipers"] }] }],
  "pre_game": {
    "label": "Pre-game Sequence",
    "tags": ["pre-game-sequence"],
    "description": [{ "nodes": [{ "text": "…" }] }],
    "items": [{ "indent": 1, "lines": [{ "nodes": [{ "text": "…" }] }] }]
  },
  "phases": [
    {
      "slug": "rally-phase",
      "label": "RALLY PHASE",
      "marker": { "text": "†", "tags": ["snipers"] },
      "parts": [
        {
          "slug": "start",
          "label": "START of RPh",
          "steps": [
            {
              "ref": "1.11",
              "actor": "A",
              "lines": [
                {
                  "nodes": [
                    { "text": "Roll for any provisional (SSR) reinforcements (including Air Support; {{L:E.7.2}})." },
                    {
                      "tags": ["entry"],
                      "nodes": [
                        { "text": "Set up, offboard, all forces due to enter in this Player Turn ({{L:A.2.5.1-A.2.5.2}}" },
                        {
                          "prefix": " ",
                          "list": [
                            { "nodes": [{ "text": "DD tanks, {{L:D.16.8}}", "tags": ["dd-tanks-and-amphibians"] }] },
                            { "nodes": [{ "text": "Cloaking, {{L:E.1.4.1}}", "tags": ["night"] }] },
                            {
                              "nodes": [{
                                "term": "LC, ",
                                "refs": [
                                  { "ref": "G.1.6.6.4", "tags": ["the-japanese"] },
                                  { "ref": "G.14.2.3", "tags": ["seaborne-assault"] }
                                ]
                              }]
                            }
                          ]
                        },
                        { "text": ")." }
                      ]
                    }
                  ]
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

Format rules:

- One original sentence is one line. Every line is an ordered node tree.
- Node kinds:
  - text, which may contain existing rule-link tokens;
  - a tagged span with child nodes; hiding it hides all children, including punctuation;
  - a shared-term reference group with a term and multiple independently conditioned rule refs; the term shows when at least one ref shows, and visible refs render joined in order;
  - a nested list with optional prefix/suffix and condition; its braces and prefix/suffix disappear with the list.
- A topic condition is omitted for always-visible content, a string for one tag, an array for all-must-pass, or an `any` group for one-must-pass. Unknown tags are visible; `"TODO"` is an intentional review marker.
- Nested list mode is `inline` or `popup`; absence defaults to `inline`. Inline mode renders the original brace list and separators; popup mode renders a compact trigger and shows visible items in a rule-style popup.
- A topic group with no subtopics is itself a leaf topic.
- ASL actor badges are ordinary step metadata. The sniper marker and footnote are ordinary tagged content, not viewer booleans.
- Pre-game items can preserve the PDF's DYO indentation; DYO-only items are additionally conditioned by the Design-your-own topic.
- Arbitrary recursive nested lists are not required; brace lists are modeled one level deep.

### ASL extraction

- The authoritative ASOP PDF is the sole text source.
- The legacy HTML/JS supplies the topic taxonomy, labels/refs, AND/OR intent, and original tag assignments.
- Nested legacy spans become AND groups; combined legacy special classes become OR groups.
- Every brace group becomes a structured nested list.
- Rule citations become canonical rule-link tokens validated against ASL rules data.
- New or changed PDF passages are marked with a TODO tag in their condition for manual review.
- A converter/validator lives in the ignored ASL data folder and is treated as a one-time data-generation gate, not a runtime or CI dependency. It checks PDF sentence coverage, topic existence, rule-link resolution, brace-list structure, stale placeholder text, and TODO markers.
- The generated JSON is imported through the existing manifest/import path.
- The ASL content defaults to inline nested lists; the current user's membership override is expected to be popup.

### Viewer and surfaces

- There is exactly one SOP surface: a responsive shell that shows a full-screen modal on narrow screens, and a docked right panel when the viewport is wide or the surface is pinned.
- The toolbar resolves the SOP from the selected Module first, then Core; the button is hidden when neither has one.
- The obsolete full-page game-data route and its view are removed.
- The viewer is generic and content-driven; no ASL-specific fields or branches exist in the viewer.
- Viewer behaviors:
  - display the SOP record name as the title;
  - render one sentence line at a time;
  - hide empty nodes/lines/steps/parts/phases after filtering;
  - support collapsible pre-game and phases, collapsed by default;
  - remember per-SOP search, expanded phases/pre-game, and expanded topic groups for the session;
  - search only visible content and auto-expand matching phases;
  - render rule links through the existing Module-aware rule rendering seam using the SOP record's Module context;
  - render inline/popup nested lists with the effective presentation mode;
  - support content without topics and content without nested lists.
- The topic/settings popover contains:
  - one checkbox per topic; visible/hidden only;
  - group checkboxes with partial state that toggle all children;
  - direct checkboxes for leaf groups;
  - the nested-list inline/popup preference control;
  - explicit Save and Reset.
- Save persists hidden topics and the nested-list override through a membership adapter and reports success. Reset sets all topics visible locally without saving.
- The viewer owns only a serializable preference state; persistence is a separate adapter seam so future Scenario/Tool init/save hooks can supply the same state.
- Global search stops showing SOP records. There is currently no game-data global search on this branch; vehicle/ordnance search was removed with the retired Tools.
- Proofreading remains limited to Rules and Index entries for now. SOP records do not appear in the proofread list and get no SOP proofread UI; backend proofread support for game data is left for the later proofreading redesign.

### Membership and import

- Remove `bold_tags` end-to-end from the membership contract, viewer, frontend types, backend validation/serialization, tests, and docs.
- Keep `ignored_tags` as the stored hidden-topic list.
- Add an optional `sop_nested_lists` membership preference accepting only `inline` or `popup`, nullable.
- Effective nested-list mode is membership override, then SOP content default, then inline.
- SOP import maps the source JSON title to the game-data display name instead of hardcoding “Advanced Sequence of Play”.

## Testing Decisions

Good tests exercise observable behavior through existing seams and portable fixtures; they do not assert store internals, workspace-only ASL data, or raw JSON structure beyond the content contract itself.

Seams:

1. **SOP viewer component seam**: feed portable SOP content fixtures plus preference state and assert rendered lines, hidden spans and punctuation, empty-container removal, nested lists in both modes, shared-term refs, search, collapse behavior, markers, actor badges, and no-topic content. This follows the existing viewer component tests and uses stub child components only where their own behavior is separately covered.
2. **System surface integration seam**: mount the System view with the existing fake content source and assert SOP button visibility, Module-over-Core resolution, opening/closing the responsive surface, and session-retained view state.
3. **Membership/API seam**: backend feature tests assert SOP import title, membership validation/serialization after removing bold and adding the nested-list preference, and invalid-value rejection. Frontend store tests assert explicit Save payloads and Reset-without-save.
4. **Navigation consumer seams**: existing global-search and proofread component tests assert SOP is absent from global search, proofreading still lists Rules and Index entries only, and no deleted route consumer remains.
5. **Converter/data validation gate**: the ignored data script validates the generated ASL JSON against the PDF and legacy taxonomy. This is a data-quality gate, not a CI test; CI uses portable fixtures.

Frontend verification includes the full unit suite, type check, and lint. Backend verification includes the full Pest suite, type coverage, lint, and static analysis because the membership/import contracts change.

## Out of Scope

- A central configuration modal for all tools.
- Scenarios, Save games, and the future Tool init/save architecture.
- The general Tool/table architecture and any game-data global-search hooks.
- Vehicle/ordnance search in global search.
- Any proofreading redesign; only the Rule/Index restriction is enforced for now.
- The future “reset baseline” selection of standard-scenario topics.
- Renaming or changing persistence for panel pins.
- Arbitrary recursive nested-list support beyond ASL's brace groups.
- Data migration or preservation of the old SOP JSON/route/search behavior.

## Further Notes

- The current branch is `dev`; the page-level SOP viewer and vehicle/ordnance search on `main` are retired on `dev` and are not being reintroduced by this work.
- The ASL data folder is ignored by git and is expected to be removed after launch, so the converter is a local data-generation tool rather than a shipped runtime dependency.
- The SOP content default for ASL is inline; the current member's popup preference is a Membership override.
- The existing per-SOP session UI state is the model for remembered expansion/search state; it is intentionally not persisted across reloads.
