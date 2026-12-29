import { describe, it, expect, vi } from 'vitest'
import {
  BUILT_IN_SEARCH_PROVIDERS,
  INDEX_LETTER_BROWSE_CAP,
  SEARCH_RESULT_CAP,
  createBuiltInSearchProviders,
  createDefinitionSnippet,
  paginateItems,
  performSearchProviderAction,
  rankIndexEntryMatches,
  rankMatchLower,
  rankRule,
  rankRuleMatches,
  search,
  type SearchPublishedGroup,
  type SearchResultKind,
  type SearchResultProvider,
  type SearchTool,
} from '@/lib/search'
import { makeGameDatum, makeIndexEntry, makeRule } from './helpers/fakeContentSource'
import type { GameDatum, IndexEntry, Rule } from '@/types/domain'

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

function table(
  id: string,
  name: string,
  overrides: Partial<GameDatum> = {},
): GameDatum {
  return makeGameDatum(id, {
    module_id: 'core',
    type: 'table',
    name,
    slug: id,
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

// ── ranked Index helpers ───────────────────────────────────────────────────────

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

  it('orders root entries before nested, then match quality, then alphabetically', () => {
    const indexEntries = [
      entry('root-contains', 'bushfire'),
      entry('root-exact', 'fire'),
      entry('nested-exact', 'fire', '', { parent_id: 'root-exact' }),
      entry('root-prefix-b', 'fire bow'),
      entry('root-prefix-a', 'fire axe'),
    ]

    const matches = rankIndexEntryMatches(indexEntries, 'fire')

    expect(matches.map((match) => match.entry.id)).toEqual([
      'root-exact',
      'root-prefix-a',
      'root-prefix-b',
      'root-contains',
      'nested-exact',
    ])
  })

  it('can order picker matches by rank then alphabetically without root-first priority', () => {
    const rootPrefix = entry('root-prefix', 'Firearms', 'Weapons.')
    const nestedExact = entry('nested-exact', 'Fire', 'Burning.', {
      parent_id: 'root-prefix',
    })

    const matches = rankIndexEntryMatches([rootPrefix, nestedExact], 'fire', {
      matchDefinitions: false,
      rootFirst: false,
    })

    expect(matches.map((match) => match.entry.id)).toEqual(['nested-exact', 'root-prefix'])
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

  it('orders equal-rank matches top-level first, then number by default', () => {
    const parent = rule('parent', '1.2', 'Shared Parent')
    const child = rule('child', '1.1.1', 'Shared Child', { parent_id: 'parent' })

    const matches = rankRuleMatches([child, parent], 'shared')

    expect(matches.map((match) => match.rule.id)).toEqual(['parent', 'child'])
  })

  it('can order picker matches by equal rank then number without top-level priority', () => {
    const parent = rule('parent', '1.2', 'Shared Parent')
    const child = rule('child', '1.1.1', 'Shared Child', { parent_id: 'parent' })

    const matches = rankRuleMatches([parent, child], 'shared', { topLevelFirst: false })

    expect(matches.map((match) => match.rule.id)).toEqual(['child', 'parent'])
  })
})

// ── search module ──────────────────────────────────────────────────────────────

function tool(
  id: string,
  label: string,
  names: string[] = [label],
  target: SearchTool['target'] = { kind: 'tool', toolId: id },
): SearchTool {
  return { id, label, names, target }
}

function sop(
  id: string,
  name: string,
  overrides: Partial<GameDatum> = {},
): GameDatum {
  return makeGameDatum(id, {
    module_id: 'core',
    type: 'sop',
    slug: id,
    name,
    content: { title: name },
    ...overrides,
  })
}

describe('Sequence of Play search', () => {
  it('matches the active SOP title/name, content title, and toolbar aliases', () => {
    const active = sop('sop-1', 'Advanced Sequence of Play')

    const byTitle = search({ query: '  ADVANCED ', sop: active, activeModuleIds: ['core'] })
    expect(byTitle.map((group) => group.kind)).toEqual(['sop'])
    expect(byTitle[0]?.results[0]).toMatchObject({
      kind: 'sop',
      id: 'sop-1',
      label: 'Advanced Sequence of Play',
      target: { kind: 'sop', sopId: 'sop-1' },
    })

    const byAlias = search({ query: 'sop', sop: active, activeModuleIds: ['core'] })
    expect(byAlias[0]?.results.map((result) => result.id)).toEqual(['sop-1'])

    const byContentTitle = search({
      query: 'content',
      sop: sop('sop-2', 'Display Name', { content: { title: 'Content Sequence Title' } }),
      activeModuleIds: ['core'],
    })
    expect(byContentTitle[0]?.results.map((result) => result.id)).toEqual(['sop-2'])
  })

  it('ignores non-SOP game data and inactive SOP records', () => {
    const notSop = makeGameDatum('table-1', {
      module_id: 'core',
      type: 'table',
      name: 'SOP Table',
      slug: 'sop-table',
    })
    expect(search({ query: 'sop', sop: notSop, activeModuleIds: ['core'] })).toEqual([])

    expect(
      search({
        query: 'shared',
        sop: sop('exp-sop', 'Shared SOP', { module_id: 'exp' }),
        activeModuleIds: ['core'],
      }),
    ).toEqual([])
  })
})

describe('Tool search', () => {
  it('matches current tool-surface names and preserves generic targets', () => {
    const tools = [
      tool('tables', 'Tables', ['Tables']),
      tool('sop', 'Sequence of Play', ['SOP', 'Sequence of Play']),
    ]

    const byAlias = search({ query: 'sop', tools })
    expect(byAlias.map((group) => group.kind)).toEqual(['tool'])
    expect(byAlias[0]?.results[0]).toMatchObject({
      kind: 'tool',
      id: 'sop',
      label: 'Sequence of Play',
      target: { kind: 'tool', toolId: 'sop' },
    })

    const byPrefix = search({ query: 'table', tools })
    expect(byPrefix[0]?.results.map((result) => result.id)).toEqual(['tables'])
  })

  it('ties equal tool ranks alphabetically by label', () => {
    const tools = [
      tool('beta', 'Fire Beta', ['Fire Beta']),
      tool('alpha', 'Fire Alpha', ['Fire Alpha']),
    ]

    const groups = search({ query: 'fire', tools })
    expect(groups[0]?.results.map((result) => result.id)).toEqual(['alpha', 'beta'])
  })
})

describe('Table search', () => {
  it('matches Table names and slugs with shared rank and alphabetical tie-breaking', () => {
    const tables = [
      table('t-slug', 'Infantry Fire Table', { slug: 'fire' }),
      table('t-name', 'Fire', { slug: 'fire-table' }),
      table('t-prefix-b', 'Fire Beta', { slug: 'beta' }),
      table('t-prefix-a', 'Fire Alpha', { slug: 'alpha' }),
      table('t-contains', 'Bushfire', { slug: 'bush' }),
    ]

    const groups = search({ query: 'fire', tables, activeModuleIds: ['core'] })

    expect(groups.map((group) => group.kind)).toEqual(['table'])
    expect(groups[0]?.results.map((result) => result.id)).toEqual([
      't-name',
      't-slug',
      't-prefix-a',
      't-prefix-b',
      't-contains',
    ])
    expect(groups[0]?.results[1]).toMatchObject({
      kind: 'table',
      label: 'Infantry Fire Table',
      target: { kind: 'table', tableId: 't-slug', moduleId: 'core' },
    })

    const bySlug = search({
      query: 'ift',
      tables: [table('t-ift', 'Infantry Fire Table', { slug: 'ift' })],
      activeModuleIds: ['core'],
    })
    expect(bySlug[0]?.results.map((result) => result.id)).toEqual(['t-ift'])
  })

  it('excludes inactive Tables and vehicle/ordnance game data', () => {
    const tables = [
      table('core-table', 'Shared Core', { slug: 'shared' }),
      table('exp-table', 'Shared Exp', { module_id: 'exp' }),
      makeGameDatum('vehicle', {
        module_id: 'core',
        type: 'vehicle',
        name: 'Shared Vehicle',
        slug: 'vehicle',
      }),
      makeGameDatum('ordnance', {
        module_id: 'core',
        type: 'ordnance',
        name: 'Shared Ordnance',
        slug: 'ordnance',
      }),
    ]

    const groups = search({
      query: 'shared',
      tables,
      activeModuleIds: ['core'],
    })

    expect(groups.map((group) => group.kind)).toEqual(['table'])
    expect(groups[0]?.results.map((result) => result.id)).toEqual(['core-table'])
  })
})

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

    expect(groups.map((group) => group.kind)).toEqual(['index', 'rule'])
    const indexResult = groups[0]!.results[0]!
    expect(indexResult).toMatchObject({
      kind: 'index',
      id: 'idx-1',
      label: 'Movement',
      target: { kind: 'index', entryId: 'idx-1', moduleId: 'exp' },
    })
    expect(indexResult.snippet).toContain('fire')

    const ruleResult = groups[1]!.results[0]!
    expect(ruleResult).toMatchObject({
      kind: 'rule',
      id: 'core-1',
      label: '1.1 Fire Rule',
      target: { kind: 'rule', ruleId: 'core-1', moduleId: 'core' },
    })
    expect(ruleResult.snippet).toBeUndefined()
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

    expect(groups[0]?.results.map((result) => result.id)).toEqual(['core-entry'])
    expect(groups[1]?.results.map((result) => result.id)).toEqual(['core-rule'])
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
    expect(both.map((group) => group.kind)).toEqual(['index', 'rule'])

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

    const all = search({
      query: 'table',
      rules: [rule('table-rule', '1.1', 'Table Rule')],
      indexEntries: [entry('table-entry', 'Table Entry')],
      tables: [table('table-data', 'Table Data')],
      sop: sop('table-sop', 'Table Sequence of Play'),
      tools: [tool('tables', 'Tables', ['Tables'])],
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(['table-entry']),
    })
    expect(all.map((group) => group.kind)).toEqual(['table', 'sop', 'tool', 'index', 'rule'])

    const tableAndSop = search({
      query: 'table',
      tables: [table('table-data', 'Table Data')],
      sop: sop('table-sop', 'Table Sequence of Play'),
      activeModuleIds: ['core'],
    })
    expect(tableAndSop.map((group) => group.kind)).toEqual(['table', 'sop'])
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

    expect(capped[0]).toMatchObject({ total: 13, hiddenCount: 3 })
    expect(capped[0]?.results).toHaveLength(10)
    expect(capped[1]).toMatchObject({ total: 12, hiddenCount: 2 })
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

    expect(expanded[0]).toMatchObject({ total: 13, hiddenCount: 0 })
    expect(expanded[0]?.results).toHaveLength(13)
    expect(expanded[1]).toMatchObject({ total: 12, hiddenCount: 0 })
    expect(expanded[1]?.results).toHaveLength(12)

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

  it('applies the shared cap and show-all policy to Table and Tool groups', () => {
    const tables = Array.from({ length: SEARCH_RESULT_CAP + 2 }, (_, index) =>
      table(`table-${index}`, `Fire Table ${index}`),
    )
    const tools = Array.from({ length: SEARCH_RESULT_CAP + 3 }, (_, index) =>
      tool(`tool-${index}`, `Fire Tool ${index}`),
    )

    const capped = search({
      query: 'fire',
      tables,
      tools,
      activeModuleIds: ['core'],
    })
    expect(capped.map((group) => group.kind)).toEqual(['table', 'tool'])
    expect(capped[0]).toMatchObject({ total: 12, hiddenCount: 2 })
    expect(capped[0]?.results).toHaveLength(10)
    expect(capped[1]).toMatchObject({ total: 13, hiddenCount: 3 })
    expect(capped[1]?.results).toHaveLength(10)

    const expandTableOnly = search(
      {
        query: 'fire',
        tables,
        tools,
        activeModuleIds: ['core'],
      },
      { expandedKinds: ['table'] },
    )
    expect(expandTableOnly[0]).toMatchObject({ total: 12, hiddenCount: 0 })
    expect(expandTableOnly[0]?.results).toHaveLength(12)
    expect(expandTableOnly[1]).toMatchObject({ total: 13, hiddenCount: 3 })

    const expanded = search(
      {
        query: 'fire',
        tables,
        tools,
        activeModuleIds: ['core'],
      },
      { expandedKinds: new Set<SearchResultKind>(['table', 'tool']) },
    )
    expect(expanded[0]?.results).toHaveLength(12)
    expect(expanded[1]?.results).toHaveLength(13)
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

    expect(groups[0]?.results.map((result) => result.id)).toEqual(['i1'])
    expect(groups[1]?.results.map((result) => result.id)).toEqual(['r1'])
  })

  it('normalizes query casing and surrounding whitespace', () => {
    const rules = [rule('core-1', '1.1', 'Alpha')]

    const groups = search({ query: '  ALPHA  ', rules, activeModuleIds: ['core'] })

    expect(groups[0]?.results.map((result) => result.id)).toEqual(['core-1'])
  })
})

describe('tool-published search results', () => {
  function publishedGroup(
    id: string,
    label: string,
    entries: SearchPublishedGroup['entries'],
  ): SearchPublishedGroup {
    return { id, label, entries }
  }

  function publishedEntry(
    id: string,
    label: string,
    overrides: Partial<SearchPublishedGroup['entries'][number]> = {},
  ): SearchPublishedGroup['entries'][number] {
    return {
      id,
      label,
      target: { toolId: 'terrain-chart', entryId: id },
      ...overrides,
    }
  }

  it('returns published groups after built-in Tools and before Index and Rules under their provider label', () => {
    const terrainGroup = publishedGroup('terrain', 'Terrain', [
      publishedEntry('b-woods', 'Woods', {
        aliases: ['13.'],
        snippet: 'B · 13. · Woods',
      }),
    ])

    const groups = search({
      query: 'woods',
      rules: [rule('woods-rule', 'B2.4', 'Woods Rule')],
      indexEntries: [entry('woods-entry', 'Woods Entry')],
      tools: [
        tool('terrain-chart', 'Terrain Effects Chart', ['Terrain', 'TEC', 'Terrain Chart']),
        tool('woods-tool', 'Woods Tool', ['Woods']),
      ],
      publishedGroups: [terrainGroup],
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(['woods-entry']),
    })

    expect(groups.map((group) => group.kind)).toEqual([
      'tool',
      'tool-entry',
      'index',
      'rule',
    ])
    expect(groups.map((group) => group.key)).toEqual([
      'tool',
      'published:terrain',
      'index',
      'rule',
    ])
    expect(groups.map((group) => group.label)).toEqual([
      'Tools',
      'Terrain',
      'Index entries',
      'Rules',
    ])
    expect(groups[1]?.results[0]).toEqual({
      kind: 'tool-entry',
      id: 'b-woods',
      label: 'Woods',
      snippet: 'B · 13. · Woods',
      target: { kind: 'tool-entry', toolId: 'terrain-chart', entryId: 'b-woods' },
    })
  })

  it('matches published entries on label and aliases with exact/prefix/contains ranking', () => {
    const group = publishedGroup('terrain', 'Terrain', [
      publishedEntry('alias-prefix', 'Bush', { aliases: ['Woodsland'] }),
      publishedEntry('contains', 'Light Woods'),
      publishedEntry('prefix-b', 'Woods B'),
      publishedEntry('label-exact', 'Woods'),
      publishedEntry('alias-exact', 'Marsh', { aliases: ['woods'] }),
      publishedEntry('prefix-a', 'Woods A'),
    ])

    const groups = search({ query: '  WOODS ', publishedGroups: [group] })

    expect(groups[0]?.results.map((result) => result.id)).toEqual([
      'alias-exact',
      'label-exact',
      'alias-prefix',
      'prefix-a',
      'prefix-b',
      'contains',
    ])
  })

  it('applies the shared cap and expands built-in and published groups independently', () => {
    const fireEntries = Array.from({ length: SEARCH_RESULT_CAP + 2 }, (_, index) =>
      publishedEntry(`entry-${index}`, `Fire ${String(index).padStart(2, '0')}`),
    )
    const groupsInput: SearchPublishedGroup[] = [
      publishedGroup('terrain', 'Terrain', fireEntries),
      publishedGroup('other', 'Other', fireEntries),
    ]
    const rules = Array.from({ length: SEARCH_RESULT_CAP + 2 }, (_, index) =>
      rule(`rule-${index}`, `1.${index}`, `Fire ${index}`),
    )

    const capped = search({
      query: 'fire',
      rules,
      publishedGroups: groupsInput,
      activeModuleIds: ['core'],
    })
    expect(capped.map((group) => group.key)).toEqual([
      'published:terrain',
      'published:other',
      'rule',
    ])
    expect(capped.map((group) => group.total)).toEqual([12, 12, 12])
    expect(capped.map((group) => group.hiddenCount)).toEqual([2, 2, 2])
    expect(capped.map((group) => group.results.length)).toEqual([10, 10, 10])

    const expandTerrainOnly = search(
      {
        query: 'fire',
        rules,
        publishedGroups: groupsInput,
        activeModuleIds: ['core'],
      },
      { expandedGroupKeys: ['published:terrain'] },
    )
    expect(expandTerrainOnly.map((group) => group.hiddenCount)).toEqual([0, 2, 2])
    expect(expandTerrainOnly.map((group) => group.results.length)).toEqual([12, 10, 10])

    const mixed = search(
      {
        query: 'fire',
        rules,
        publishedGroups: groupsInput,
        activeModuleIds: ['core'],
      },
      {
        expandedKinds: new Set<SearchResultKind>(['rule']),
        expandedGroupKeys: new Set(['published:other']),
      },
    )
    expect(mixed.map((group) => group.hiddenCount)).toEqual([2, 0, 0])
    expect(mixed.map((group) => group.results.length)).toEqual([10, 12, 12])
  })

  it('omits empty published groups and keeps provider input order after built-in Tables', () => {
    const groups = search({
      query: 'fire',
      tables: [table('fire-table', 'Fire Table')],
      publishedGroups: [
        publishedGroup('empty', 'Empty', [publishedEntry('none', 'Nothing')]),
        publishedGroup('terrain', 'Terrain', [publishedEntry('b-fire', 'Fire')]),
        publishedGroup('second', 'Second', [publishedEntry('s-fire', 'Fire')]),
      ],
      activeModuleIds: ['core'],
    })

    expect(groups.map((group) => group.kind)).toEqual([
      'table',
      'tool-entry',
      'tool-entry',
    ])
    expect(groups.map((group) => group.key)).toEqual([
      'table',
      'published:terrain',
      'published:second',
    ])
    expect(groups.map((group) => group.label)).toEqual(['Tables', 'Terrain', 'Second'])
  })

  it('keeps provider group keys collision-safe for repeated and distinct provider ids', () => {
    const groups = search({
      query: 'fire',
      publishedGroups: [
        publishedGroup('terrain', 'Terrain A', [publishedEntry('a', 'Fire A')]),
        publishedGroup('terrain', 'Terrain B', [publishedEntry('b', 'Fire B')]),
        publishedGroup('other', 'Other', [publishedEntry('c', 'Fire C')]),
      ],
    })

    expect(groups).toHaveLength(3)
    expect(new Set(groups.map((group) => group.key)).size).toBe(3)
    expect(groups[0]?.key).toContain('terrain')
    expect(groups[1]?.key).toContain('terrain')
    expect(groups[2]?.key).toContain('other')
    expect(groups.map((group) => group.label)).toEqual(['Terrain A', 'Terrain B', 'Other'])
  })

  it('expands show-all independently for a collision-suffixed published group key', () => {
    const fireEntries = Array.from({ length: SEARCH_RESULT_CAP + 2 }, (_, index) =>
      publishedEntry(`entry-${index}`, `Fire ${String(index).padStart(2, '0')}`),
    )
    const input = {
      query: 'fire',
      publishedGroups: [
        publishedGroup('terrain', 'Terrain A', fireEntries),
        publishedGroup('terrain', 'Terrain B', fireEntries),
      ],
    }

    const capped = search(input)
    expect(capped.map((group) => group.key)).toEqual([
      'published:terrain',
      'published:terrain#2',
    ])
    expect(capped.map((group) => group.hiddenCount)).toEqual([2, 2])

    const expanded = search(input, { expandedGroupKeys: ['published:terrain#2'] })
    expect(expanded.map((group) => group.key)).toEqual([
      'published:terrain',
      'published:terrain#2',
    ])
    expect(expanded.map((group) => group.hiddenCount)).toEqual([2, 0])
    expect(expanded.map((group) => group.results.length)).toEqual([10, 12])
  })
})

describe('search provider registry', () => {
  it('exposes built-in kind providers with label, order, availability, and pure rank/toResult', () => {
    expect(
      BUILT_IN_SEARCH_PROVIDERS.map((provider) => ({
        id: provider.id,
        kind: provider.kind,
        label: provider.label,
        order: provider.order,
      })),
    ).toEqual([
      { id: 'table', kind: 'table', label: 'Tables', order: 0 },
      { id: 'sop', kind: 'sop', label: 'Sequence of Play', order: 1 },
      { id: 'tool', kind: 'tool', label: 'Tools', order: 2 },
      { id: 'index', kind: 'index', label: 'Index entries', order: 4 },
      { id: 'rule', kind: 'rule', label: 'Rules', order: 5 },
    ])

    const ruleProvider = BUILT_IN_SEARCH_PROVIDERS.find(
      (provider) => provider.kind === 'rule',
    )!
    const input = {
      query: 'fire',
      rules: [rule('r1', '1.2', 'Fire')],
      activeModuleIds: ['core'],
    }
    const matches = ruleProvider.rank(input, 'fire')

    expect(matches).toHaveLength(1)
    expect(ruleProvider.toResult(matches[0])).toEqual({
      kind: 'rule',
      id: 'r1',
      label: '1.2 Fire',
      target: { kind: 'rule', ruleId: 'r1', moduleId: 'core' },
    })
    expect(ruleProvider.isAvailable?.(input)).toBe(true)
    expect(ruleProvider.isAvailable?.({ query: 'fire' })).toBe(false)
  })

  it('adds a registered provider additively with its label, order, rank/toResult, and availability', () => {
    const customProvider: SearchResultProvider<string> = {
      id: 'custom',
      label: 'Custom',
      kind: 'custom',
      order: 1.5,
      isAvailable: (input) => input.query.includes('fire'),
      rank: (input) => (input.query.includes('fire') ? ['custom-entry'] : []),
      toResult: (entry) => ({
        kind: 'custom',
        id: entry,
        label: 'Custom entry',
        target: { kind: 'tool', toolId: 'custom' },
      }),
    }

    const groups = search(
      {
        query: 'fire',
        rules: [rule('r1', '1.2', 'Fire Rule')],
        indexEntries: [entry('i1', 'Fire')],
        tables: [table('t1', 'Fire Table')],
        activeModuleIds: ['core'],
        visibleIndexEntryIds: new Set(['i1']),
      },
      { providers: [customProvider] },
    )

    expect(groups.map((group) => group.kind)).toEqual([
      'table',
      'custom',
      'index',
      'rule',
    ])
    expect(groups[1]).toMatchObject({
      key: 'custom',
      label: 'Custom',
      total: 1,
      hiddenCount: 0,
    })
    expect(groups[1]?.results[0]).toMatchObject({
      kind: 'custom',
      id: 'custom-entry',
      label: 'Custom entry',
    })

    const hidden = search(
      {
        query: 'table',
        tables: [table('t1', 'Table')],
      },
      { providers: [customProvider] },
    )
    expect(hidden.map((group) => group.kind)).toEqual(['table'])
  })

  it('merges registered providers by id so same-id providers override built-ins without duplicate groups', () => {
    const overrideTable: SearchResultProvider<string> = {
      id: 'table',
      label: 'Tables Override',
      kind: 'table',
      order: 0,
      rank: (input) => (input.tables?.length ? ['override-entry'] : []),
      toResult: (entry) => ({
        kind: 'table',
        id: entry,
        label: 'Overridden Table',
        target: { kind: 'table', tableId: entry, moduleId: 'core' },
      }),
    }
    const customProvider: SearchResultProvider<string> = {
      id: 'custom',
      label: 'Custom',
      kind: 'custom',
      order: 1.5,
      rank: () => ['custom-entry'],
      toResult: (entry) => ({
        kind: 'custom',
        id: entry,
        label: 'Custom entry',
        target: { kind: 'tool', toolId: 'custom' },
      }),
    }

    const groups = search(
      {
        query: 'fire',
        tables: [table('t1', 'Fire Table')],
        rules: [rule('r1', '1.2', 'Fire')],
        activeModuleIds: ['core'],
      },
      { providers: [overrideTable, customProvider] },
    )

    expect(groups.map((group) => ({ kind: group.kind, label: group.label }))).toEqual([
      { kind: 'table', label: 'Tables Override' },
      { kind: 'custom', label: 'Custom' },
      { kind: 'rule', label: 'Rules' },
    ])
    const tableGroups = groups.filter((group) => group.kind === 'table')
    expect(tableGroups).toHaveLength(1)
    expect(tableGroups[0]?.results.map((result) => result.id)).toEqual(['override-entry'])
  })

  it('dispatches provider actions generically including built-in Table and SOP actions', () => {
    const tableAction = vi.fn(() => true)
    const sopAction = vi.fn(() => false)
    const providers = createBuiltInSearchProviders({
      table: tableAction,
      sop: sopAction,
    })
    const tableTarget = {
      kind: 'table' as const,
      tableId: 'table-1',
      moduleId: 'core',
    }
    const sopTarget = { kind: 'sop' as const, sopId: 'sop-1' }

    expect(performSearchProviderAction(providers, tableTarget)).toBe(true)
    expect(tableAction).toHaveBeenCalledWith(tableTarget)
    expect(performSearchProviderAction(providers, sopTarget)).toBe(false)
    expect(sopAction).toHaveBeenCalledWith(sopTarget)

    const customAction = vi.fn(
      (target: { kind: string; toolId?: string }) =>
        target.kind === 'tool' && target.toolId === 'custom',
    )
    const customProvider: SearchResultProvider<string> = {
      id: 'custom',
      label: 'Custom',
      kind: 'custom',
      order: 5,
      isAvailable: () => true,
      rank: () => [],
      toResult: () => ({
        kind: 'custom',
        id: 'custom-entry',
        label: 'Custom entry',
        target: { kind: 'tool', toolId: 'custom' },
      }),
      action: customAction,
    }
    const target = { kind: 'tool' as const, toolId: 'custom' }

    const customProviders = [...providers, customProvider]
    expect(performSearchProviderAction(customProviders, target)).toBe(true)
    expect(customAction).toHaveBeenCalledWith(target)
    expect(
      performSearchProviderAction(customProviders, { kind: 'tool', toolId: 'missing' }),
    ).toBe(false)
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
