import { describe, it, expect } from 'vitest'
import {
  INDEX_LETTER_BROWSE_CAP,
  SEARCH_RESULT_CAP,
  compareIndexEntries,
  createDefinitionSnippet,
  paginateItems,
  rankIndexEntryMatches,
  rankMatchLower,
  rankRule,
  rankRuleMatches,
  search,
  type SearchResultKind,
} from '@/lib/search'
import { makeIndexEntry, makeRule } from './helpers/fakeContentSource'
import type { IndexEntry, Rule } from '@/types/domain'

function rule(
  id: string,
  number: string,
  title: string,
  overrides: Partial<Rule> = {},
): Rule {
  return makeRule(id, {
    module_id: 'core',
    number,
    title,
    content: '',
    ...overrides,
  })
}

function entry(
  id: string,
  term: string,
  definition = '',
  overrides: Partial<IndexEntry> = {},
): IndexEntry {
  return makeIndexEntry(id, {
    module_id: 'core',
    term,
    definition,
    ...overrides,
  })
}

// ── rankMatchLower ─────────────────────────────────────────────────────────────

describe('rankMatchLower', () => {
  it('returns 0 for an exact match', () => {
    expect(rankMatchLower('foo', 'foo')).toBe(0)
  })

  it('returns 1 for a prefix match', () => {
    expect(rankMatchLower('foobar', 'foo')).toBe(1)
  })

  it('returns 2 for a contains (substring) match', () => {
    expect(rankMatchLower('bazfoobar', 'foo')).toBe(2)
  })

  it('returns 3 when there is no match', () => {
    expect(rankMatchLower('xyz', 'foo')).toBe(3)
  })

  it('returns 3 for a single-character query that is not an exact match', () => {
    // Single-char queries only score for exact matches to avoid noise
    expect(rankMatchLower('foobar', 'f')).toBe(3)
  })

  it('returns 0 for a single-character query that is an exact match', () => {
    expect(rankMatchLower('f', 'f')).toBe(0)
  })
})

// ── rankRule ───────────────────────────────────────────────────────────────────

describe('rankRule', () => {
  it('returns 0 when the rule number exactly matches the query', () => {
    expect(rankRule({ number: '1.2', title: 'Foo' }, '1.2')).toBe(0)
  })

  it('returns 1 when the rule number starts with the query', () => {
    expect(rankRule({ number: '1.2.3', title: 'Foo' }, '1.2')).toBe(1)
  })

  it('returns 2 when the rule number contains the query as a substring', () => {
    expect(rankRule({ number: 'A1.2B', title: 'Foo' }, '1.2')).toBe(2)
  })

  it('returns 3 when only the title exactly matches and the number does not', () => {
    expect(rankRule({ number: '99', title: 'movement' }, 'movement')).toBe(3)
  })

  it('returns 4 when only the title starts with the query and the number does not', () => {
    expect(rankRule({ number: '99', title: 'movement range' }, 'movement')).toBe(4)
  })

  it('returns 5 when only the title contains the query and the number does not', () => {
    expect(rankRule({ number: '99', title: 'group movement range' }, 'movement')).toBe(5)
  })

  it('returns 6 when neither the number nor the title matches', () => {
    expect(rankRule({ number: '99', title: 'nothing here' }, 'xyz')).toBe(6)
  })

  it('returns 6 when title is null and the number does not match', () => {
    expect(rankRule({ number: '99', title: null }, 'xyz')).toBe(6)
  })

  it('is case-insensitive for number matching — lowercases rule.number before comparing', () => {
    expect(rankRule({ number: 'A1', title: null }, 'a1')).toBe(0)
  })

  it('is case-insensitive for title matching — lowercases rule.title before comparing', () => {
    // 'Movement'.toLowerCase() === 'movement', so exact title match → rank 3
    expect(rankRule({ number: '99', title: 'Movement' }, 'movement')).toBe(3)
  })

  it('number matches always rank higher than equivalent title matches', () => {
    // Same query matches both number (contains = rank 2) and title (exact = rank 3+)
    // Number rank 2 should win over title rank 3
    expect(rankRule({ number: 'X1.2Y', title: '1.2' }, '1.2')).toBe(2)
  })
})

// ── compareIndexEntries + ranked Index helpers ────────────────────────────────

describe('compareIndexEntries', () => {
  it('puts root entries before nested entries even when the nested match is better', () => {
    const root = entry('root', 'zfire')
    const nested = entry('nested', 'fire', '', { parent_id: 'parent' })

    expect(compareIndexEntries(root, nested, 'fire')).toBeLessThan(0)
  })

  it('orders by match quality and then alphabetically within the same nesting level', () => {
    const exact = entry('exact', 'fire')
    const prefix = entry('prefix', 'firearms')
    const contains = entry('contains', 'bushfire')
    const alphaA = entry('alpha-a', 'fire axe')
    const alphaB = entry('alpha-b', 'fire bow')

    expect(compareIndexEntries(exact, prefix, 'fire')).toBeLessThan(0)
    expect(compareIndexEntries(prefix, contains, 'fire')).toBeLessThan(0)
    expect(compareIndexEntries(alphaA, alphaB, 'fire')).toBeLessThan(0)
  })

  it('orders term matches before definition matches', () => {
    const termMatch = entry('term', 'walking fire')
    const definitionMatch = entry('definition', 'movement', 'Units use walking fire while moving.')

    expect(compareIndexEntries(termMatch, definitionMatch, 'fire')).toBeLessThan(0)
  })
})

describe('rankIndexEntryMatches', () => {
  it('matches terms and definitions, ranks term matches first, and snippets definition matches', () => {
    const definitionMatch = entry(
      'definition',
      'Movement',
      'A unit may move across open ground or use fire while moving.',
    )
    const termMatch = entry('term', 'Fire Attack', 'Resolve an attack.')

    const matches = rankIndexEntryMatches([definitionMatch, termMatch], 'fire')

    expect(matches.map((match) => match.entry.id)).toEqual(['term', 'definition'])
    expect(matches[0]).toMatchObject({ match: 'term', rank: 1 })
    expect(matches[0]?.snippet).toBeUndefined()
    expect(matches[1]).toMatchObject({ match: 'definition', rank: 5 })
    expect(matches[1]?.snippet).toContain('fire')
  })

  it('can exclude definition matches for term-only pickers', () => {
    const definitionOnly = entry('definition', 'Movement', 'Use fire while moving.')

    expect(
      rankIndexEntryMatches([definitionOnly], 'fire', { matchDefinitions: false }),
    ).toEqual([])
  })
})

describe('createDefinitionSnippet', () => {
  it('returns a short window around the matching definition text', () => {
    const definition =
      'Alpha bravo charlie delta echo fire foxtrot golf hotel india juliet kilo lima mike november oscar papa quebec romeo'

    const snippet = createDefinitionSnippet(definition, 'fire', 50)

    expect(snippet).toContain('fire')
    expect(snippet?.startsWith('…')).toBe(true)
    expect(snippet?.endsWith('…')).toBe(true)
    expect(snippet?.length).toBeLessThan(definition.length)
  })

  it('returns null when the definition does not contain the query', () => {
    expect(createDefinitionSnippet('Nothing here.', 'fire')).toBeNull()
  })
})

describe('rankRuleMatches', () => {
  it('returns matches sorted with shared Rule ranking and skips non-matches', () => {
    const titleMatch = rule('title', '9.9', 'Fire')
    const numberMatch = rule('number', 'FIRE', 'Other')
    const noMatch = rule('none', '2.2', 'Nothing', { content: 'fire in the body' })

    const matches = rankRuleMatches([titleMatch, numberMatch, noMatch], '  FIRE ')

    expect(matches.map((match) => match.rule.id)).toEqual(['number', 'title'])
  })
})

// ── search module ──────────────────────────────────────────────────────────────

describe('search', () => {
  it('returns no results for empty or whitespace-only queries', () => {
    const rules = [rule('r1', '1.1', 'Fire')]
    const indexEntries = [entry('i1', 'Fire')]

    for (const query of ['', '   ', '\t']) {
      expect(search({ query, rules, indexEntries, activeModuleIds: ['core'] })).toEqual([])
    }
  })

  it('returns generic result fields with stable ids, labels, snippets, and targets', () => {
    const rules = [rule('core-1', '1.1', 'Fire Rule', { module_id: 'core' })]
    const indexEntries = [
      entry('idx-1', 'Movement', 'Units use fire while moving.', { module_id: 'exp' }),
    ]

    const groups = search({
      query: 'fire',
      rules,
      indexEntries,
      activeModuleIds: ['core', 'exp'],
      visibleIndexEntryIds: new Set(['idx-1']),
    })

    expect(groups.map((group) => group.kind)).toEqual(['rule', 'index'])
    const ruleResult = groups[0]!.results[0]!
    expect(ruleResult).toMatchObject({
      kind: 'rule',
      id: 'core-1',
      label: '1.1 Fire Rule',
      target: { kind: 'rule', ruleId: 'core-1', moduleId: 'core' },
    })
    expect(ruleResult.snippet).toBeUndefined()

    const indexResult = groups[1]!.results[0]!
    expect(indexResult).toMatchObject({
      kind: 'index',
      id: 'idx-1',
      label: 'Movement',
      target: { kind: 'index', entryId: 'idx-1', moduleId: 'exp' },
    })
    expect(indexResult.snippet).toContain('fire')
  })

  it('ranks Rule number matches before title matches', () => {
    const rules = [
      rule('title', '9.9', '1.2'),
      rule('contains', 'X1.2Y', 'Other'),
      rule('prefix', '1.2.3', 'Other'),
      rule('exact', '1.2', 'Other'),
    ]

    const groups = search({ query: '1.2', rules, activeModuleIds: ['core'] })

    expect(groups[0]?.results.map((result) => result.id)).toEqual([
      'exact',
      'prefix',
      'contains',
      'title',
    ])
  })

  it('orders tied Rule matches top-level first, then by number', () => {
    const rules = [
      rule('nested-2', '1.1.2', 'Shared'),
      rule('parent', '1.2', 'Shared'),
      rule('nested-1', '1.1.1', 'Shared'),
    ].map((item) =>
      item.id === 'parent'
        ? item
        : { ...item, parent_id: 'parent' },
    )

    const groups = search({ query: 'shared', rules, activeModuleIds: ['core'] })

    expect(groups[0]?.results.map((result) => result.id)).toEqual([
      'parent',
      'nested-1',
      'nested-2',
    ])
  })

  it('never matches Rule body content', () => {
    const rules = [
      rule('core-1', '1.1', 'Movement', { content: 'Secret body-only phrase appears here.' }),
    ]

    expect(search({ query: 'secret', rules, activeModuleIds: ['core'] })).toEqual([])
  })

  it('matches Index terms and definitions, ranking term matches before definition matches', () => {
    const indexEntries = [
      entry('definition', 'Movement', 'A unit may use fire while moving.'),
      entry('term', 'Fire Attack', 'Resolve an attack.'),
    ]

    const groups = search({
      query: 'fire',
      indexEntries,
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(['definition', 'term']),
    })

    expect(groups).toHaveLength(1)
    expect(groups[0]?.kind).toBe('index')
    expect(groups[0]?.results.map((result) => result.id)).toEqual(['term', 'definition'])
    expect(groups[0]?.results[1]?.snippet).toContain('fire')
  })

  it('orders Index results root-before-nested, then match quality, then alphabetically', () => {
    const indexEntries = [
      entry('root-contains', 'bushfire'),
      entry('root-exact', 'fire'),
      entry('nested-exact', 'fire', '', { parent_id: 'root-exact' }),
      entry('root-prefix-b', 'fire bow'),
      entry('root-prefix-a', 'fire axe'),
    ]

    const groups = search({
      query: 'fire',
      indexEntries,
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(indexEntries.map((item) => item.id)),
    })

    expect(groups[0]?.results.map((result) => result.id)).toEqual([
      'root-exact',
      'root-prefix-a',
      'root-prefix-b',
      'root-contains',
      'nested-exact',
    ])
  })

  it('excludes Rules and Index entries from inactive Modules', () => {
    const rules = [
      rule('core-rule', '1.1', 'Shared', { module_id: 'core' }),
      rule('exp-rule', 'E.1', 'Shared', { module_id: 'exp' }),
    ]
    const indexEntries = [
      entry('core-entry', 'Shared', '', { module_id: 'core' }),
      entry('exp-entry', 'Shared', '', { module_id: 'exp' }),
    ]

    const groups = search({
      query: 'shared',
      rules,
      indexEntries,
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(['core-entry', 'exp-entry']),
    })

    expect(groups[0]?.results.map((result) => result.id)).toEqual(['core-rule'])
    expect(groups[1]?.results.map((result) => result.id)).toEqual(['core-entry'])
  })

  it('excludes hidden Index entries', () => {
    const indexEntries = [
      entry('visible', 'Fire'),
      entry('hidden', 'Fire'),
    ]

    const groups = search({
      query: 'fire',
      indexEntries,
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(['visible']),
    })

    expect(groups[0]?.results.map((result) => result.id)).toEqual(['visible'])
  })

  it('omits empty groups and keeps fixed kind order', () => {
    const rules = [rule('core-1', '1.1', 'Fire')]
    const indexEntries = [entry('idx-1', 'Fire')]

    const both = search({
      query: 'fire',
      rules,
      indexEntries,
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(['idx-1']),
    })
    expect(both.map((group) => group.kind)).toEqual(['rule', 'index'])

    const onlyIndex = search({
      query: 'fire',
      indexEntries,
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(['idx-1']),
    })
    expect(onlyIndex.map((group) => group.kind)).toEqual(['index'])

    const onlyRule = search({
      query: 'fire',
      rules,
      activeModuleIds: ['core'],
    })
    expect(onlyRule.map((group) => group.kind)).toEqual(['rule'])
  })

  it('applies one shared cap to every group and exposes show-all counts', () => {
    const rules = Array.from({ length: SEARCH_RESULT_CAP + 2 }, (_, index) =>
      rule(`rule-${index}`, `1.${index}`, `Fire ${index}`),
    )
    const indexEntries = Array.from({ length: SEARCH_RESULT_CAP + 3 }, (_, index) =>
      entry(`entry-${index}`, `Fire ${index}`),
    )

    expect(SEARCH_RESULT_CAP).toBe(10)

    const capped = search({
      query: 'fire',
      rules,
      indexEntries,
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(indexEntries.map((item) => item.id)),
    })

    expect(capped[0]).toMatchObject({ total: 12, hiddenCount: 2 })
    expect(capped[0]?.results).toHaveLength(10)
    expect(capped[1]).toMatchObject({ total: 13, hiddenCount: 3 })
    expect(capped[1]?.results).toHaveLength(10)

    const expanded = search(
      {
        query: 'fire',
        rules,
        indexEntries,
        activeModuleIds: ['core'],
        visibleIndexEntryIds: new Set(indexEntries.map((item) => item.id)),
      },
      { expandedKinds: ['rule', 'index'] },
    )

    expect(expanded[0]).toMatchObject({ total: 12, hiddenCount: 0 })
    expect(expanded[0]?.results).toHaveLength(12)
    expect(expanded[1]).toMatchObject({ total: 13, hiddenCount: 0 })
    expect(expanded[1]?.results).toHaveLength(13)

    const expandedSet = search(
      {
        query: 'fire',
        rules,
        activeModuleIds: ['core'],
      },
      { expandedKinds: new Set<SearchResultKind>(['rule']) },
    )
    expect(expandedSet[0]?.results).toHaveLength(12)
  })

  it('preserves exact single-character matches while ignoring noisy single-character partials', () => {
    const rules = [rule('r1', 'F', 'Other'), rule('r2', '1.1', 'First')]
    const indexEntries = [entry('i1', 'F'), entry('i2', 'Fire')]

    const groups = search({
      query: 'f',
      rules,
      indexEntries,
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(['i1', 'i2']),
    })

    expect(groups[0]?.results.map((result) => result.id)).toEqual(['r1'])
    expect(groups[1]?.results.map((result) => result.id)).toEqual(['i1'])
  })

  it('normalizes query casing and surrounding whitespace', () => {
    const rules = [rule('core-1', '1.1', 'Alpha')]

    const groups = search({ query: '  ALPHA  ', rules, activeModuleIds: ['core'] })

    expect(groups[0]?.results.map((result) => result.id)).toEqual(['core-1'])
  })
})

describe('paginateItems', () => {
  it('uses the shared search cap by default and reports hidden counts', () => {
    const items = Array.from({ length: 12 }, (_, index) => index)

    const page = paginateItems(items)
    expect(page.items).toHaveLength(SEARCH_RESULT_CAP)
    expect(page.total).toBe(12)
    expect(page.hiddenCount).toBe(2)

    const expanded = paginateItems(items, { expanded: true })
    expect(expanded.items).toEqual(items)
    expect(expanded.hiddenCount).toBe(0)
  })

  it('supports the separate letter-browse cap', () => {
    const items = Array.from({ length: INDEX_LETTER_BROWSE_CAP + 5 }, (_, index) => index)

    const page = paginateItems(items, { limit: INDEX_LETTER_BROWSE_CAP })
    expect(INDEX_LETTER_BROWSE_CAP).toBe(50)
    expect(page.items).toHaveLength(50)
    expect(page.hiddenCount).toBe(5)
  })
})
