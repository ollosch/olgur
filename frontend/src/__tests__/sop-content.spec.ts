import { describe, it, expect } from 'vitest'
import {
  contentHasNestedLists,
  createSopVisibility,
  filterSopLines,
  filterSopPart,
  filterSopPhase,
  filterSopPhases,
  filterSopPreGame,
  filterSopStep,
  isConditionVisible,
  isGroupNode,
  isLinksNode,
  isListNode,
  isNodeDisplayed,
  isNodeVisible,
  isRuleNode,
  isTextNode,
  lineHasContent,
  lineText,
  matchesQuery,
  sopPhaseKey,
  visibleListItems,
} from '@/lib/sopContent'
import type {
  SopDocument,
  SopLine,
  SopListNode,
  SopNode,
  SopPhase,
  SopPreGame,
  SopStep,
} from '@/types/sop'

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
      { slug: 'night', label: 'Night', topics: [] },
      { slug: 'entry', label: 'Entry', ref: 'A', topics: [] },
      { slug: 'woods', label: 'Woods', ref: 'B.7', topics: [] },
      { slug: 'japanese', label: 'Japanese', ref: 'G', topics: [] },
      { slug: 'seaborne-assault', label: 'Seaborne Assault', ref: 'G', topics: [] },
    ],
  },
  phases: [],
}

function hidden(...slugs: string[]) {
  return createSopVisibility(taxonomy, slugs)
}

const mixedLine: SopLine = [
  { type: 'text', content: 'See ' },
  { type: 'rule', ref: 'A.2.5' },
  { type: 'text', content: ' and ' },
  {
    type: 'links',
    label: 'LC',
    refs: [
      { ref: 'G.1.6.6.4', tags: 'japanese' },
      { ref: 'G.14.2.3', tags: 'seaborne-assault' },
    ],
  },
  {
    type: 'group',
    tags: 'entry',
    nodes: [
      { type: 'text', content: ' (' },
      { type: 'text', content: 'DD tanks' },
      { type: 'text', content: ').' },
    ],
  },
  {
    type: 'list',
    delimiter: 'parenthesis',
    items: [
      [{ type: 'text', content: 'Bridge', tags: 'bridge' }],
      [{ type: 'text', content: 'Night', tags: 'night' }],
    ],
  },
]

const onlyConditionalLine: SopLine = [
  { type: 'group', tags: 'night', nodes: [{ type: 'text', content: 'Night-only sentence.' }] },
  {
    type: 'list',
    delimiter: 'none',
    items: [[{ type: 'text', content: 'Also night.', tags: 'night' }]],
  },
]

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
  it('discriminates node kinds by their explicit type', () => {
    expect(isTextNode(mixedLine[0]!)).toBe(true)
    expect(isRuleNode(mixedLine[1]!)).toBe(true)
    expect(isLinksNode(mixedLine[3]!)).toBe(true)
    expect(isGroupNode(mixedLine[4]!)).toBe(true)
    expect(isListNode(mixedLine[5]!)).toBe(true)
    expect(isTextNode(mixedLine[1]!)).toBe(false)
    expect(isRuleNode(mixedLine[3]!)).toBe(false)
  })

  it('collects text from visible fragments, rules, link groups, and list items', () => {
    const text = lineText(mixedLine, hidden())

    expect(text).toContain('See A.2.5 and')
    expect(text).toContain('LC, G.1.6.6.4, G.14.2.3')
    expect(text).toContain('(DD tanks).')
    expect(text).toContain('Bridge; Night')
  })

  it('excludes hidden nodes from visible text', () => {
    const visibility = hidden('entry', 'bridge')

    const text = lineText(mixedLine, visibility)

    expect(text).not.toContain('DD tanks')
    expect(text).not.toContain('Bridge')
    expect(text).toContain('Night')
  })

  it('hides hidden link references and the label when all references are hidden', () => {
    const links = mixedLine[3]!
    if (!isLinksNode(links)) throw new Error('fixture node is not a link group')

    expect(links.refs.map((ref) => ref.ref)).toEqual(['G.1.6.6.4', 'G.14.2.3'])
    expect(lineText([links], hidden('japanese'))).toBe('LC, G.14.2.3')
    expect(lineText([links], hidden('japanese', 'seaborne-assault'))).toBe('')
    expect(lineHasContent([links], hidden('japanese', 'seaborne-assault'))).toBe(false)
  })

  it('uses link separator and label separator defaults and overrides in text', () => {
    const linksLine: SopLine = [
      { type: 'links', label: 'LC', refs: [{ ref: 'A.1' }, { ref: 'A.2' }] },
      { type: 'text', content: ' | ' },
      {
        type: 'links',
        label: 'See',
        labelSeparator: ': ',
        separator: ' / ',
        refs: [{ ref: 'B.1' }, { ref: 'B.2' }],
      },
      { type: 'text', content: ' | ' },
      { type: 'links', label: '(', labelSeparator: '', refs: [{ ref: 'C.1' }] },
      { type: 'text', content: ' | ' },
      { type: 'links', refs: [{ ref: 'D.1' }, { ref: 'D.2' }] },
    ]

    expect(lineText(linksLine, hidden())).toBe('LC, A.1, A.2 | See: B.1 / B.2 | (C.1 | D.1, D.2')
  })

  it('hides a rule node with its condition', () => {
    const conditionalRule: SopLine = [{ type: 'rule', ref: 'A.2.5', tags: 'entry' }]

    expect(lineText(conditionalRule, hidden('entry'))).toBe('')
    expect(lineHasContent(conditionalRule, hidden('entry'))).toBe(false)
  })

  it('hides a group node with its condition', () => {
    const conditionalGroup: SopLine = [
      { type: 'group', tags: 'night', nodes: [{ type: 'text', content: 'Visible text.' }] },
    ]

    expect(lineHasContent(conditionalGroup, hidden('night'))).toBe(false)
  })

  it('returns only visible list items in their original order', () => {
    const list = mixedLine[5]!
    if (!isListNode(list)) throw new Error('fixture node is not a list')

    expect(
      visibleListItems(list, hidden('bridge')).map((item) => lineText(item, hidden('bridge'))),
    ).toEqual(['Night'])
    expect(visibleListItems(list, hidden())).toHaveLength(2)
    expect(visibleListItems(list, hidden('bridge', 'night'))).toEqual([])
  })

  it('hides a list node with its condition or when every item is hidden', () => {
    const list: SopListNode = {
      type: 'list',
      delimiter: 'brace',
      tags: 'night',
      items: [[{ type: 'text', content: 'Item' }]],
    }

    expect(isNodeVisible(list, hidden('night'))).toBe(false)
    expect(isNodeVisible(list, hidden())).toBe(true)
    expect(
      isNodeVisible(
        { ...list, tags: undefined, items: [[{ type: 'text', content: 'A', tags: 'night' }]] },
        hidden('night'),
      ),
    ).toBe(false)
  })

  it('reports no content when every node is hidden', () => {
    expect(lineHasContent(onlyConditionalLine, hidden())).toBe(true)
    expect(lineHasContent(onlyConditionalLine, hidden('night'))).toBe(false)
    expect(isNodeVisible(onlyConditionalLine[0]!, hidden('night'))).toBe(false)
  })

  it('displays visible whitespace without counting it as line content', () => {
    const space: SopNode = { type: 'text', content: ' ', tags: 'entry' }

    expect(isNodeDisplayed(space, hidden())).toBe(true)
    expect(isNodeDisplayed(space, hidden('entry'))).toBe(false)
    expect(lineHasContent([space], hidden())).toBe(false)
  })
})

describe('nested-list content detection', () => {
  const list: SopListNode = {
    type: 'list',
    delimiter: 'parenthesis',
    items: [[{ type: 'text', content: 'Item' }]],
  }

  it('detects lists in intro, pre-game, groups, direct steps, and parts', () => {
    expect(contentHasNestedLists(taxonomy)).toBe(false)
    expect(contentHasNestedLists({ ...taxonomy, intro: [[list]] })).toBe(true)
    expect(
      contentHasNestedLists({
        ...taxonomy,
        pre_game: { label: 'Pre-game', items: [{ lines: [[list]] }] },
      }),
    ).toBe(true)
    expect(
      contentHasNestedLists({
        ...taxonomy,
        phases: [
          {
            label: 'PHASE',
            description: [[{ type: 'group', tags: 'night', nodes: [list] }]],
            steps: [],
          },
        ],
      }),
    ).toBe(true)
    expect(
      contentHasNestedLists({
        ...taxonomy,
        phases: [
          {
            label: 'PHASE',
            steps: [{ number: '1', lines: [[list]] }],
          },
        ],
      }),
    ).toBe(true)
    expect(
      contentHasNestedLists({
        ...taxonomy,
        phases: [
          {
            label: 'PHASE',
            parts: [
              {
                label: 'PART',
                steps: [{ number: '1', lines: [[list]] }],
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
    number: '1.11',
    actor: 'A',
    lines: [
      [{ type: 'text', content: 'Always visible.' }],
      [{ type: 'text', content: 'Entry-only sentence.', tags: 'entry' }],
    ],
  }

  const unnumberedStep: SopStep = {
    lines: [[{ type: 'text', content: 'Unnumbered.' }]],
  }

  const hiddenOnlyStep: SopStep = {
    number: '1.12',
    lines: [[{ type: 'text', content: 'Night-only sentence.', tags: 'night' }]],
  }

  const phase: SopPhase = {
    label: 'RALLY PHASE',
    marker: { text: '†', tags: 'night' },
    parts: [
      {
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

  it('drops a step when none of its lines remain and keeps optional numbering', () => {
    expect(filterSopStep(hiddenOnlyStep, '', hidden('night'))).toBeNull()
    expect(filterSopStep(hiddenOnlyStep, '', hidden())?.number).toBe('1.12')
    expect(filterSopStep(unnumberedStep, '', hidden())?.number).toBeUndefined()
  })

  it('drops a part and phase when they become empty', () => {
    const part = phase.parts![0]!
    expect(filterSopPart(part, '', hidden('night'))).not.toBeNull()

    const emptyPart = {
      label: 'EMPTY',
      steps: [hiddenOnlyStep],
    }
    expect(filterSopPart(emptyPart, '', hidden('night'))).toBeNull()

    const emptyPhase: SopPhase = { label: 'EMPTY', parts: [emptyPart] }
    expect(filterSopPhase(emptyPhase, '', hidden('night'))).toBeNull()
  })

  it('filters a phase with direct steps without introducing a parts layer', () => {
    const directPhase: SopPhase = {
      label: 'DIRECT PHASE',
      steps: [step, hiddenOnlyStep],
    }
    const result = filterSopPhase(directPhase, '', hidden('night'))

    expect(result?.steps).toHaveLength(1)
    expect(result?.steps?.[0]?.number).toBe('1.11')
    expect(result?.parts).toBeUndefined()
    expect(
      filterSopPhase({ label: 'EMPTY', steps: [hiddenOnlyStep] }, '', hidden('night')),
    ).toBeNull()
  })

  it('keeps a phase marker when filtering its parts', () => {
    const result = filterSopPhase(phase, '', hidden('entry'))

    expect(result?.marker).toEqual({ text: '†', tags: 'night' })
    expect(result?.parts?.[0]?.steps).toHaveLength(2)
  })

  it('derives phase keys from source position and preserves them through filtering', () => {
    const phases: SopPhase[] = [
      { label: 'HIDDEN', steps: [hiddenOnlyStep] },
      { label: 'VISIBLE', steps: [step] },
    ]

    expect(sopPhaseKey(1)).toBe('phase:1')
    expect(
      filterSopPhases(phases, '', hidden('night')).map((entry) => [entry.key, entry.phase.label]),
    ).toEqual([['phase:1', 'VISIBLE']])
  })

  it('filters a pre-game section and its items', () => {
    const preGame: SopPreGame = {
      label: 'Pre-game',
      description: [
        [{ type: 'text', content: 'Setup.' }],
        [{ type: 'text', content: 'Night note.', tags: 'night' }],
      ],
      items: [
        { indent: 0, lines: [[{ type: 'text', content: 'Base setup.' }]] },
        { indent: 1, lines: [[{ type: 'text', content: 'Night setup.', tags: 'night' }]] },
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
    expect(
      matchesQuery([{ type: 'links', label: 'LC', refs: [{ ref: 'G.1' }] }], 'lc', hidden()),
    ).toBe(true)
  })

  it('filters phases to matching lines during search', () => {
    const result = filterSopPhase(phase, 'Always visible', hidden())

    expect(result?.parts?.[0]?.steps).toHaveLength(1)
    expect(result?.parts?.[0]?.steps[0]?.lines).toHaveLength(1)
    expect(filterSopPhase(phase, 'Night-only', hidden('night'))).toBeNull()
  })

  it('filters a phase description and keeps a description-only phase', () => {
    const described: SopPhase = {
      label: 'DESCRIBED',
      description: [
        [{ type: 'text', content: 'Phase note.' }],
        [{ type: 'text', content: 'Night note.', tags: 'night' }],
      ],
      steps: [],
    }

    expect(filterSopPhase(described, '', hidden('night'))?.description).toHaveLength(1)
    expect(filterSopPhase(described, 'Phase note', hidden())?.steps).toEqual([])
    expect(filterSopPhase(described, '', hidden('night'))).not.toBeNull()
    expect(
      filterSopPhase(
        { ...described, description: [[{ type: 'text', content: 'Night only.', tags: 'night' }]] },
        '',
        hidden('night'),
      ),
    ).toBeNull()
  })
})
