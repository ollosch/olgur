# Frontend deepening — spec

Status: ready-for-agent
Type: spec
Date: 2026-12-13
Source: architecture review of `frontend/src` (9 candidates + 4 quick wins)

## Goal

Deepen the frontend's existing seams before new features: one source truth, one mutation path,
one Rule-link module, one authoring capability, one SOP resolution, one dialog contract, and a
test surface that crosses interfaces instead of writing store internals. No new user-facing
feature is in scope.

## Vocabulary

Use the glossary in `.agents/skills/codebase-design`: **module, interface, implementation,
depth, seam, adapter, leverage, locality**. Do not substitute component/service/API/boundary.
Apply the deletion test to every extraction: deleting it must force the original module to
re-own the behaviour.

Domain terms come from `GLOSSARY.md`: Draft content, Released content, Rule, Rule link, Index
entry, Sequence of Play, Module, System.

## Decisions

**D1 — Delete the reader-entry outcome (report #9).**
`readerEntry.outcome`, `ReaderEntryOutcome`, `assessOutcome`, `assessRefreshedCopy`,
`shownDeviceCopy`, and `reset()` are removed; `enter()` returns `Promise<void>`. Both production
callers discard the return and nothing reads the reactive outcome. The `SystemView` banners carry
strictly more information (per-kind failure, missing source, unverified Draft access, stale copy,
sync error) with their own retry actions. The old `hasUsableContent` check fed only the removed outcome label: ticket 02 verified it had no control-flow consumer, so it was deleted with the outcome; the read-only, first-visit, retry, failure, and superseded branches keep their early exits.
Do not replace it with a widened enum; that is a redesign without a consumer.

**D2 — One spec, 14 tickets, three phases.**
One ticket is one reviewable commit on `dev`. No branch creation. Tickets are stubs until they
become the frontier; expand the ticket at claim time because earlier tickets change the
interfaces later ones touch.

**D3 — Interface-first tests.**
The fake content-source adapter (11) lands after the interfaces in Phases A and B stabilise.
ADR-0001's "tests move with the seam" debt (12) is paid before the adapter lands. Production code
must not branch on the shape of a test double; remove the `recordDraftSystemCopy` feature check in
`content.ts`.

**D4 — ADR-0001 is amended, not replaced.**
- Item 1: the "non-reader surface needs permissions" trigger is firing; widen the existing
  permission projection in `content.ts` (05). Ownership does not move.
- Item 3: the editor-mutation trigger has fired (`amendReleasedRule`, `useDraftReview`'s raw
  patch). Extract the mutation seam (08, 09) and update the ADR in 08.
- Item 2: tests must move with the extracted resolver; fix in 12.
- Items 4 and 5 keep their existing order and triggers.

**D5 — Out of scope.**
- The SOP viewer feature itself. Ticket 01 only removes the unreachable legacy surface so the
  viewer starts from one resolution.
- Moving `SopViewer`'s membership write out of the renderer; that belongs to the SOP viewer work.
- Deleting `frontend/archive/`; it stays as excluded reference code.
- Any data-preservation or migration code (repo rule: pre-production data is expendable).
- Visual redesign, new settings, new features.

**D6 — Definition of done for every ticket.**
- Behaviour delivered and stated in the ticket result.
- `bunx vitest --run`, `bun run type-check`, `bun run lint` green.
- Docs updated where the interface changed: `docs/reference/frontend/stores.md`,
  `flows.md`, `ui-shell.md` as applicable.
- ADR updated when a decision or seam order changes.
- Deletion test passes for any extracted module.
- One atomic commit; report behaviour, checks, commit, and concerns.

## Phases and order

**Phase A — correctness and the SOP path (01, 02, 03, 04, 12).**
Fixes the live source-truth divergence, removes the unreachable SOP surface, and pays the
resolver-test debt. After Phase A the SOP viewer can start without inheriting two competing SOP
resolutions.

**Phase B — authoring (05, 06, 07, 08, 09, 10).**
Capabilities first (05), then the Rule-link module (06 render, 07 delegation), then the mutation
seam (08 core, 09 callers), then dialog mechanics (10).

**Phase C — leverage (11, 13, 14).**
The test adapter last; router and TOC cleanups are independent and small.

Why this order: 03 is the only candidate that currently produces a wrong answer; 04 prevents
another copy of the source policy; 05 and 10 depend on 03; 06 must precede 07; 08 must precede 09;
11 must follow the interface work it encodes.

## Ticket index

Tickets are published in the tracker's per-ticket format. A ticket marked `needs-triage` is a
stub: expand it and flip it to `ready-for-agent` when its blockers clear and it becomes the
frontier. Unblocked tickets are already specified.

| # | Ticket | Phase | Blocked by | Status |
|---|---|---|---|---|
| 01 | Delete the unreachable SOP modal | A | None | ready-for-agent |
| 02 | Delete the reader-entry outcome | A | None | ready-for-agent |
| 03 | One source truth | A | None | ready-for-agent |
| 04 | One saved-source read | A | 03 | needs-triage |
| 05 | Authoring capabilities | B | 03 | needs-triage |
| 06 | Rule-link render seam | B | None | ready-for-agent |
| 07 | Rule-link delegation seam | B | 06 | needs-triage |
| 08 | Mutation seam core | B | 04 | needs-triage |
| 09 | Mutation callers | B | 08 | needs-triage |
| 10 | Dialog mechanics seam | B | 05 | needs-triage |
| 11 | Fake content source and spec migration | C | 03–09, 12 | needs-triage |
| 12 | Move the resolver tests home | A | None | ready-for-agent |
| 13 | Router access decision | C | None | ready-for-agent |
| 14 | Root TOC projection | C | 03 | needs-triage |

## Success criteria

- No production read of the writable source flag; no `setViewMode`.
- One source-read precedence; one locate/replace and one deletion rule.
- One Rule-link interface used by reader, popup, and search.
- One authoring capability projection; no hand-combined permission predicate.
- One SOP resolution for live surfaces; the legacy modal is gone.
- One dialog close/discard/shortcut/submit contract.
- Specs seed content through the store interface; no direct writes to content maps outside a
  test helper.
- The resolver matrix is verified only in its own spec.

## Risks

- **03 and 05 churn the hottest file** (`content.ts` appears in 31 of the last 120 commits).
  Land them sequentially, keep each commit green, and do not batch unrelated edits.
- **11 is a large mechanical migration.** Split it at claim time if one reviewable commit is not
  achievable; an adapter commit followed by per-suite migration commits is acceptable.
- **06/07 are split deliberately** so the render seam can land and be verified before delegation
  moves.
- **14 and 10 touch layout and open/close behaviour.** Component tests must pin the existing
  observable behaviour before the refactor, not after.
