import { describe, it, expect } from 'vitest'
import {
  contentHasNestedLists,
  createSopVisibility,
  filterSopLines,
  filterSopPart,
  filterSopPhase,
  filterSopPreGame,
  filterSopStep,
  isConditionVisible,
  isNestedListNode,
  isNodeDisplayed,
  isNodeVisible,
  isSpanNode,
  isTermNode,
  isTextNode,
  lineHasContent,
  lineText,
  matchesQuery,
  visibleNestedListLines,
  visibleTermRefs,
} from '@/lib/sopContent'
import type { SopDocument, SopLine, SopPhase, SopPreGame, SopStep } from '@/types/sop'

const taxonomy: SopDocument = {
  title: 'Test sequence',
  topics: {
    groups: [
      {
        slug: 'terrain',
        label: 'Terrain',
        ref: 'B',
        topics: [{ slug: 'bridge', label: 'Bridge', ref: 'B.6' }],
      },
      { slug: 'night', label: 'Night', ref: 'E', topics: [] },
      { slug: 'entry', label: 'Entry', ref: 'A', topics: [] },
      { slug: 'japanese', label: 'Japanese', ref: 'G', topics: [] },
      { slug: 'seaborne-assault', label: 'Seaborne Assault', ref: 'G', topics: [] },
    ],
  },
  phases: [],
}

function hidden(...slugs: string[]) {
  return createSopVisibility(taxonomy, slugs)
}

function line(nodes: SopLine['nodes']): SopLine {
  return { nodes }
}

const mixedLine = line([
  { text: 'See {{L:A.2.5}} and ' },
  {
    term: 'LC',
    refs: [
      { ref: 'G.1.6.6.4', tags: 'japanese' },
      { ref: 'G.14.2.3', tags: 'seaborne-assault' },
    ],
  },
  {
    tags: 'entry',
    nodes: [{ text: '(' }, { text: 'DD tanks' }, { text: ').' }],
  },
  {
    prefix: '(',
    suffix: ')',
    list: [
      { nodes: [{ text: 'Bridge', tags: 'bridge' }] },
      { nodes: [{ text: 'Night', tags: 'night' }] },
    ],
  },
])

const onlyConditionalLine = line([
  { tags: 'night', nodes: [{ text: 'Night-only sentence.' }] },
  { list: [{ nodes: [{ text: 'Also night.', tags: 'night' }] }] },
])

describe('condition evaluation', () => {
  it('treats an omitted condition as visible', () => {
    expect(isConditionVisible(undefined, hidden())).toBe(true)
  })

  it('hides a known topic that is listed as hidden', () => {
    expect(isConditionVisible('bridge', hidden('bridge'))).toBe(false)
  })

  it('keeps a known topic visible when it is not hidden', () => {
    expect(isConditionVisible('bridge', hidden())).toBe(true)
  })

  it('keeps unknown tags visible even when the same string is hidden', () => {
    expect(isConditionVisible('unknown-tag', hidden('unknown-tag'))).toBe(true)
  })

  it('always keeps the TODO review marker visible', () => {
    const visibility = {
      hiddenTopics: new Set(['TODO']),
      knownTopics: new Set(['TODO']),
    }

    expect(isConditionVisible('TODO', visibility)).toBe(true)
  })

  it('requires every condition in an array', () => {
    expect(isConditionVisible(['bridge', 'night'], hidden('night'))).toBe(false)
    expect(isConditionVisible(['bridge', 'night'], hidden())).toBe(true)
  })

  it('accepts any condition in an any group', () => {
    expect(isConditionVisible({ any: ['bridge', 'night'] }, hidden('night'))).toBe(true)
    expect(isConditionVisible({ any: ['bridge', 'night'] }, hidden('bridge', 'night'))).toBe(false)
  })
})

describe('node visibility and text', () => {
  it('discriminates node kinds structurally', () => {
    expect(isTextNode(mixedLine.nodes[0]!)).toBe(true)
    expect(isSpanNode(mixedLine.nodes[2]!)).toBe(true)
    expect(isTermNode(mixedLine.nodes[1]!)).toBe(true)
    expect(isNestedListNode(mixedLine.nodes[3]!)).toBe(true)
  })

  it('collects text from visible fragments, rule tokens, terms, and nested items', () => {
    const text = lineText(mixedLine, hidden())

    expect(text).toContain('See {{L:A.2.5}} and')
    expect(text).toContain('LC')
    expect(text).toContain('G.1.6.6.4')
    expect(text).toContain('(DD tanks).')
    expect(text).toContain('Bridge')
    expect(text).toContain('Night')
  })

  it('excludes hidden nodes from visible text', () => {
    const visibility = hidden('entry', 'bridge')

    const text = lineText(mixedLine, visibility)

    expect(text).not.toContain('DD tanks')
    expect(text).not.toContain('Bridge')
    expect(text).toContain('Night')
  })

  it('returns only visible term references in their original order', () => {
    const term = mixedLine.nodes[1]!
    if (!isTermNode(term)) throw new Error('fixture node is not a term')

    expect(visibleTermRefs(term, hidden('japanese')).map((ref) => ref.ref)).toEqual(['G.14.2.3'])
    expect(
      visibleTermRefs(term, hidden('japanese', 'seaborne-assault')).map((ref) => ref.ref),
    ).toEqual([])
    expect(visibleTermRefs(term, hidden()).map((ref) => ref.ref)).toEqual([
      'G.1.6.6.4',
      'G.14.2.3',
    ])
  })

  it('returns only visible nested-list lines', () => {
    const nested = mixedLine.nodes[3]!
    if (!isNestedListNode(nested)) throw new Error('fixture node is not a nested list')

    expect(visibleNestedListLines(nested, hidden('bridge')).map((item) => lineText(item, hidden('bridge')))).toEqual([
      'Night',
    ])
  })

  it('reports no content when every node is hidden', () => {
    expect(lineHasContent(onlyConditionalLine, hidden())).toBe(true)
    expect(lineHasContent(onlyConditionalLine, hidden('night'))).toBe(false)
    expect(isNodeVisible(onlyConditionalLine.nodes[0]!, hidden('night'))).toBe(false)
  })

  it('displays visible whitespace without counting it as line content', () => {
    const space = { text: ' ', tags: 'entry' }

    expect(isNodeDisplayed(space, hidden())).toBe(true)
    expect(isNodeDisplayed(space, hidden('entry'))).toBe(false)
    expect(lineHasContent(line([space]), hidden())).toBe(false)
  })
})

describe('nested-list content detection', () => {
  const list = { prefix: ' (', suffix: ')', list: [{ nodes: [{ text: 'Item' }] }] }

  it('detects nested lists in intro, pre-game, spans, and steps', () => {
    expect(contentHasNestedLists(taxonomy)).toBe(false)
    expect(contentHasNestedLists({ ...taxonomy, intro: [line([list])] })).toBe(true)
    expect(
      contentHasNestedLists({
        ...taxonomy,
        pre_game: { label: 'Pre-game', items: [{ lines: [line([list])] }] },
      }),
    ).toBe(true)
    expect(
      contentHasNestedLists({
        ...taxonomy,
        phases: [
          {
            slug: 'phase',
            label: 'PHASE',
            description: [line([{ tags: 'night', nodes: [list] }])],
            parts: [],
          },
        ],
      }),
    ).toBe(true)
    expect(
      contentHasNestedLists({
        ...taxonomy,
        phases: [
          {
            slug: 'phase',
            label: 'PHASE',
            parts: [
              {
                slug: 'part',
                label: 'PART',
                steps: [{ ref: '1', lines: [line([list])] }],
              },
            ],
          },
        ],
      }),
    ).toBe(true)
  })
})

describe('line and container filtering', () => {
  const step: SopStep = {
    ref: '1.11',
    actor: 'A',
    lines: [
      line([{ text: 'Always visible.' }]),
      line([{ text: 'Entry-only sentence.', tags: 'entry' }]),
    ],
  }

  const hiddenOnlyStep: SopStep = {
    ref: '1.12',
    lines: [line([{ text: 'Night-only sentence.', tags: 'night' }])],
  }

  const phase: SopPhase = {
    slug: 'rally',
    label: 'RALLY PHASE',
    marker: { text: '†', tags: 'night' },
    parts: [
      {
        slug: 'start',
        label: 'START',
        steps: [step, hiddenOnlyStep],
      },
    ],
  }

  it('filters hidden lines from a line list', () => {
    const result = filterSopLines(step.lines, '', hidden('entry'))

    expect(result).toHaveLength(1)
    expect(lineText(result[0]!, hidden('entry'))).toBe('Always visible.')
  })

  it('drops a step when none of its lines remain', () => {
    expect(filterSopStep(hiddenOnlyStep, '', hidden('night'))).toBeNull()
    expect(filterSopStep(hiddenOnlyStep, '', hidden())).not.toBeNull()
  })

  it('drops a part and phase when they become empty', () => {
    const part = phase.parts[0]!
    expect(filterSopPart(part, '', hidden('night'))).not.toBeNull()

    const emptyPart = {
      slug: 'empty',
      label: 'EMPTY',
      steps: [hiddenOnlyStep],
    }
    expect(filterSopPart(emptyPart, '', hidden('night'))).toBeNull()

    const emptyPhase: SopPhase = { slug: 'empty', label: 'EMPTY', parts: [emptyPart] }
    expect(filterSopPhase(emptyPhase, '', hidden('night'))).toBeNull()
  })

  it('keeps a phase marker when filtering its parts', () => {
    const result = filterSopPhase(phase, '', hidden('entry'))

    expect(result?.marker).toEqual({ text: '†', tags: 'night' })
    expect(result?.parts[0]?.steps).toHaveLength(2)
  })

  it('filters a pre-game section and its items', () => {
    const preGame: SopPreGame = {
      label: 'Pre-game',
      description: [line([{ text: 'Setup.' }]), line([{ text: 'Night note.', tags: 'night' }])],
      items: [
        { indent: 0, lines: [line([{ text: 'Base setup.' }])] },
        { indent: 1, lines: [line([{ text: 'Night setup.', tags: 'night' }])] },
      ],
    }

    const result = filterSopPreGame(preGame, '', hidden('night'))

    expect(result?.description).toHaveLength(1)
    expect(result?.items).toHaveLength(1)
    expect(filterSopPreGame(preGame, '', hidden('unknown'))).not.toBeNull()
    expect(
      filterSopPreGame(
        { label: 'Hidden', tags: 'night', items: preGame.items },
        '',
        hidden('night'),
      ),
    ).toBeNull()
  })

  it('matches search only against visible content', () => {
    expect(matchesQuery(step.lines[0]!, 'always', hidden())).toBe(true)
    expect(matchesQuery(step.lines[1]!, 'entry-only', hidden('entry'))).toBe(false)
    expect(matchesQuery(mixedLine, 'A.2.5', hidden())).toBe(true)
    expect(matchesQuery(mixedLine, 'Night', hidden())).toBe(true)
  })

  it('filters phases to matching lines during search', () => {
    const result = filterSopPhase(phase, 'Always visible', hidden())

    expect(result?.parts[0]?.steps).toHaveLength(1)
    expect(result?.parts[0]?.steps[0]?.lines).toHaveLength(1)
    expect(filterSopPhase(phase, 'Night-only', hidden('night'))).toBeNull()
  })

  it('filters a phase description and keeps a description-only phase', () => {
    const described: SopPhase = {
      slug: 'described',
      label: 'DESCRIBED',
      description: [line([{ text: 'Phase note.' }]), line([{ text: 'Night note.', tags: 'night' }])],
      parts: [],
    }

    expect(filterSopPhase(described, '', hidden('night'))?.description).toHaveLength(1)
    expect(filterSopPhase(described, 'Phase note', hidden())?.parts).toEqual([])
    expect(filterSopPhase(described, '', hidden('night'))).not.toBeNull()
    expect(
      filterSopPhase(
        { ...described, description: [line([{ text: 'Night only.', tags: 'night' }])] },
        '',
        hidden('night'),
      ),
    ).toBeNull()
  })
})
