import { describe, it, expect } from 'vitest'
import {
  INDEX_LETTER_BROWSE_CAP,
  SEARCH_RESULT_CAP,
  createSearchQuery,
  indexBrowseLetters,
  indexEntriesForLetter,
  indexEntryLetter,
  paginateItems,
  rankIndexEntryMatches,
  rankRule,
  rankRuleMatches,
  search,
  visibleRootIndexEntries,
  type SearchPublishedGroup,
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

// ── createSearchQuery ──────────────────────────────────────────────────────────

describe('createSearchQuery', () => {
  it('ranks exact, prefix, and substring matches, with single-character queries matching only exactly by default', () => {
    const cases: Array<[string, string, number]> = [
      ['foo', 'foo', 0],
      ['foobar', 'foo', 1],
      ['bazfoobar', 'foo', 2],
      ['xyz', 'foo', 3],
      ['foobar', 'f', 3],
      ['f', 'f', 0],
    ]
    for (const [value, query, expected] of cases) {
      expect(createSearchQuery(query).rank(value)).toBe(expected)
    }

    expect(createSearchQuery('f').rank('foobar', { singleCharacterExactOnly: false })).toBe(1)
  })

  it('matches case-insensitively for lowercase queries and case-sensitively when any letter is uppercase', () => {
    const lower = createSearchQuery('  fire  ')
    expect(lower.text).toBe('fire')
    expect(lower.caseSensitive).toBe(false)
    expect(lower.rank('Fire')).toBe(0)
    expect(lower.rank('FIRE')).toBe(0)
    expect(lower.rank('Fire Attack')).toBe(1)
    expect(lower.rank('A Fire Attack')).toBe(2)
    expect(lower.contains('A Fire Attack')).toBe(true)

    const uppercase = createSearchQuery('FIRE')
    expect(uppercase.caseSensitive).toBe(true)
    expect(uppercase.rank('FIRE')).toBe(0)
    expect(uppercase.rank('Fire')).toBe(3)
    expect(uppercase.contains('Fire')).toBe(false)

    const capitalized = createSearchQuery('Fire')
    expect(capitalized.caseSensitive).toBe(true)
    expect(capitalized.rank('Fire Attack')).toBe(1)
    expect(capitalized.rank('fire attack')).toBe(3)

    const mixed = createSearchQuery('FiRe')
    expect(mixed.caseSensitive).toBe(true)
    expect(mixed.rank('FiRe')).toBe(0)
    expect(mixed.rank('fire')).toBe(3)
    expect(createSearchQuery('fIrE').contains('A fIrE Attack')).toBe(true)
    expect(createSearchQuery('fIrE').contains('A fire Attack')).toBe(false)
  })

  it('reports empty trimmed queries and never matches them', () => {
    for (const raw of ['', '   ', '\t']) {
      const query = createSearchQuery(raw)
      expect(query.isEmpty).toBe(true)
      expect(query.caseSensitive).toBe(false)
      expect(query.rank('foo')).toBe(3)
      expect(query.contains('foo')).toBe(false)
    }
  })
})

// ── rankRule ───────────────────────────────────────────────────────────────────

describe('rankRule', () => {
  it('ranks rule number exact, prefix, and substring matches case-insensitively before title matches', () => {
    const cases: Array<[{ number: string; title: string | null }, string, number]> = [
      [{ number: '1.2', title: 'Foo' }, '1.2', 0],
      [{ number: '1.2.3', title: 'Foo' }, '1.2', 1],
      [{ number: 'A1.2B', title: 'Foo' }, '1.2', 2],
      [{ number: 'A1', title: null }, 'a1', 0],
      [{ number: 'X1.2Y', title: '1.2' }, '1.2', 2],
    ]
    for (const [ruleInput, query, expected] of cases) {
      expect(rankRule(ruleInput, query)).toBe(expected)
    }
  })

  it('falls back to title exact, prefix, substring, and no-match ranks case-insensitively', () => {
    const cases: Array<[{ number: string; title: string | null }, string, number]> = [
      [{ number: '99', title: 'movement' }, 'movement', 3],
      [{ number: '99', title: 'movement range' }, 'movement', 4],
      [{ number: '99', title: 'group movement range' }, 'movement', 5],
      [{ number: '99', title: 'nothing here' }, 'xyz', 6],
      [{ number: '99', title: null }, 'xyz', 6],
      [{ number: '99', title: 'Movement' }, 'movement', 3],
    ]
    for (const [ruleInput, query, expected] of cases) {
      expect(rankRule(ruleInput, query)).toBe(expected)
    }
  })

  it('applies the shared case rule to number and title matches', () => {
    const ruleInput = { number: 'A1', title: 'Fire' }

    expect(rankRule(ruleInput, 'a1')).toBe(0)
    expect(rankRule(ruleInput, 'A1')).toBe(0)
    expect(rankRule(ruleInput, 'Fire')).toBe(3)
    expect(rankRule(ruleInput, 'fire')).toBe(3)
    expect(rankRule(ruleInput, 'FIRE')).toBe(6)
    expect(rankRule(ruleInput, 'FiRe')).toBe(6)
  })
})

// ── ranked Index helpers ───────────────────────────────────────────────────────

describe('rankIndexEntryMatches', () => {
  it('matches Index terms only and ignores definitions', () => {
    const definitionMatch = entry(
      'definition',
      'Movement',
      'A unit may move across open ground or use fire while moving.',
    )
    const termMatch = entry('term', 'Fire Attack', 'Resolve an attack.')

    const matches = rankIndexEntryMatches([definitionMatch, termMatch], 'fire')

    expect(matches.map((match) => match.entry.id)).toEqual(['term'])
    expect(matches[0]).toMatchObject({ rank: 1 })
    expect(matches[0]).not.toHaveProperty('snippet')
  })

  it('applies the shared case rule to Index terms', () => {
    const fire = entry('fire', 'Fire')

    expect(rankIndexEntryMatches([fire], 'fire')).toHaveLength(1)
    expect(rankIndexEntryMatches([fire], 'Fire')).toHaveLength(1)
    expect(rankIndexEntryMatches([fire], 'FIRE')).toEqual([])
    expect(rankIndexEntryMatches([entry('mixed', 'FiRe')], 'FiRe')).toHaveLength(1)
    expect(rankIndexEntryMatches([entry('mixed-lower', 'fire')], 'FiRe')).toEqual([])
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
      rootFirst: false,
    })

    expect(matches.map((match) => match.entry.id)).toEqual(['nested-exact', 'root-prefix'])
  })
})

describe('rankRuleMatches', () => {
  it('returns matches sorted with shared Rule ranking and skips non-matches', () => {
    const titleMatch = rule('title', '9.9', 'Fire')
    const numberMatch = rule('number', 'FIRE', 'Other')
    const noMatch = rule('none', '2.2', 'Nothing', { content: 'fire in the body' })

    const matches = rankRuleMatches([titleMatch, numberMatch, noMatch], '  fire ')

    expect(matches.map((match) => match.rule.id)).toEqual(['number', 'title'])
  })

  it('applies the shared case rule to Rule matches', () => {
    const titleMatch = rule('title', '9.9', 'Fire')
    const numberMatch = rule('number', 'FIRE', 'Other')

    expect(rankRuleMatches([titleMatch, numberMatch], 'FIRE').map((match) => match.rule.id)).toEqual([
      'number',
    ])
    expect(rankRuleMatches([titleMatch, numberMatch], 'Fire').map((match) => match.rule.id)).toEqual([
      'title',
    ])
    expect(rankRuleMatches([titleMatch], 'FiRe')).toEqual([])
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

    const byTitle = search({ query: '  advanced ', sop: active, activeModuleIds: ['core'] })
    expect(byTitle.map((group) => group.kind)).toEqual(['sop'])
    expect(byTitle[0]?.results[0]).toMatchObject({
      kind: 'sop',
      id: 'sop-1',
      label: 'Advanced Sequence of Play',
      target: { kind: 'sop', sopId: 'sop-1' },
    })

    expect(search({ query: 'ADVANCED', sop: active, activeModuleIds: ['core'] })).toEqual([])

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

  it('returns generic result fields with stable ids, labels, optional snippets, and targets', () => {
    const rules = [rule('core-1', '1.1', 'Fire Rule', { module_id: 'core' })]
    const indexEntries = [
      entry('idx-1', 'Fire Movement', 'Units use fire while moving.', { module_id: 'exp' }),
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
      label: 'Fire Movement',
      target: { kind: 'index', entryId: 'idx-1', moduleId: 'exp' },
    })
    expect(indexResult.snippet).toBeUndefined()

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

  it('never matches Rule body content', () => {
    const rules = [
      rule('core-1', '1.1', 'Movement', { content: 'Secret body-only phrase appears here.' }),
    ]

    expect(search({ query: 'secret', rules, activeModuleIds: ['core'] })).toEqual([])
  })

  it('matches Index terms only and never matches definitions', () => {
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
    expect(groups[0]?.results.map((result) => result.id)).toEqual(['term'])
    expect(groups[0]?.results[0]?.snippet).toBeUndefined()
  })

  it('matches Index terms case-insensitively for lowercase queries and case-sensitively for uppercase queries', () => {
    const indexEntries = [
      entry('fire', 'Fire'),
      entry('mixed', 'FiRe'),
    ]
    const input = {
      indexEntries,
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(['fire', 'mixed']),
    }

    expect(search({ query: 'fire', ...input })[0]?.results.map((result) => result.id)).toEqual([
      'fire',
      'mixed',
    ])
    expect(search({ query: 'Fire', ...input })[0]?.results.map((result) => result.id)).toEqual([
      'fire',
    ])
    expect(search({ query: 'FiRe', ...input })[0]?.results.map((result) => result.id)).toEqual([
      'mixed',
    ])
    expect(search({ query: 'FIRE', ...input })).toEqual([])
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
      { expandedGroupKeys: ['rule', 'index'] },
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
      { expandedGroupKeys: new Set(['rule']) },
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
      { expandedGroupKeys: ['table'] },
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
      { expandedGroupKeys: new Set(['table', 'tool']) },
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

  it('trims surrounding whitespace and applies the shared case rule', () => {
    const rules = [rule('core-1', '1.1', 'Alpha')]

    expect(
      search({ query: '  alpha  ', rules, activeModuleIds: ['core'] })[0]?.results.map(
        (result) => result.id,
      ),
    ).toEqual(['core-1'])
    expect(
      search({ query: '  Alpha  ', rules, activeModuleIds: ['core'] })[0]?.results.map(
        (result) => result.id,
      ),
    ).toEqual(['core-1'])
    expect(search({ query: '  ALPHA  ', rules, activeModuleIds: ['core'] })).toEqual([])
    expect(search({ query: '  AlPhA  ', rules, activeModuleIds: ['core'] })).toEqual([])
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

    const groups = search({ query: '  woods ', publishedGroups: [group] })

    expect(groups[0]?.results.map((result) => result.id)).toEqual([
      'alias-exact',
      'label-exact',
      'alias-prefix',
      'prefix-a',
      'prefix-b',
      'contains',
    ])
  })

  it('applies the shared case rule to published entries', () => {
    const group = publishedGroup('terrain', 'Terrain', [
      publishedEntry('title-case', 'Woods'),
      publishedEntry('mixed-case', 'bUSH'),
      publishedEntry('lowercase', 'fire'),
    ])

    expect(search({ query: 'WOODS', publishedGroups: [group] })).toEqual([])
    expect(
      search({ query: 'Woods', publishedGroups: [group] })[0]?.results.map((result) => result.id),
    ).toEqual(['title-case'])
    expect(
      search({ query: 'bUSH', publishedGroups: [group] })[0]?.results.map((result) => result.id),
    ).toEqual(['mixed-case'])
    expect(search({ query: 'FIRE', publishedGroups: [group] })).toEqual([])
    expect(
      search({ query: 'fire', publishedGroups: [group] })[0]?.results.map((result) => result.id),
    ).toEqual(['lowercase'])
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
        expandedGroupKeys: new Set(['rule', 'published:other']),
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

describe('search provider registration', () => {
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
})

describe('Index letter browsing', () => {
  it('derives the first letter from the trimmed term without content', () => {
    expect(indexEntryLetter(entry('a', '  alpha  '))).toBe('A')
    expect(indexEntryLetter(entry('b', 'bravo'))).toBe('B')
    expect(indexEntryLetter(entry('empty', '   '))).toBe('')
  })

  it('filters and sorts visible top-level active entries deterministically', () => {
    const indexEntries = [
      entry('trims', '  Alpha  ', '', { module_id: 'core' }),
      entry('hidden', 'Zulu', '', { module_id: 'core' }),
      entry('nested', 'Apple', '', { module_id: 'core', parent_id: 'trims' }),
      entry('inactive', 'Bravo', '', { module_id: 'exp' }),
      entry('mod-b', 'Apple', '', { module_id: 'mod-b' }),
      entry('shared', 'Ant', '', { module_id: 'mod-b' }),
      entry('apple-core', 'Apple', '', { module_id: 'core' }),
    ]

    const roots = visibleRootIndexEntries(indexEntries, {
      activeModuleIds: ['core', 'mod-b'],
      visibleIndexEntryIds: new Set(['trims', 'nested', 'mod-b', 'shared', 'apple-core']),
    })

    expect(roots.map((item) => item.id)).toEqual([
      'trims',
      'shared',
      'apple-core',
      'mod-b',
    ])
  })

  it('derives sorted unique letters and filters entries for a selected letter', () => {
    const roots = [
      entry('bravo', 'Bravo'),
      entry('alpha-2', '  Alpha  '),
      entry('antenna', 'Antenna'),
      entry('empty', '   '),
      entry('echo', 'Echo'),
    ]

    expect(indexBrowseLetters(roots)).toEqual(['A', 'B', 'E'])
    expect(indexEntriesForLetter(roots, 'a').map((item) => item.id)).toEqual([
      'alpha-2',
      'antenna',
    ])
    expect(indexEntriesForLetter(roots, '  ')).toEqual([])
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
