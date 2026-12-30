import { describe, expect, it, vi } from 'vitest'
import { search } from '@/lib/search'
import type { SearchPublishedGroup, SearchTool } from '@/lib/search'
import { assembleSearchInput, hydrateSearchGroups } from '@/lib/searchResults'
import { makeGameDatum, makeIndexEntry, makeRule } from './helpers/fakeContentSource'

function toolEntries(): SearchTool[] {
  return [
    {
      id: 'tables',
      label: 'Tables',
      names: ['Tables'],
      target: { kind: 'tool', toolId: 'tables' },
    },
  ]
}

function publishedGroup(): SearchPublishedGroup {
  return {
    id: 'terrain',
    label: 'Terrain',
    entries: [
      {
        id: 'b-woods',
        label: 'Woods',
        target: { toolId: 'terrain-chart', entryId: 'b-woods' },
      },
    ],
  }
}

describe('assembleSearchInput', () => {
  it('assembles the full overlay input from content projections and tool providers', () => {
    const rules = [makeRule('rule-1', { module_id: 'core', number: '1.1', title: 'Fire' })]
    const indexEntries = [
      makeIndexEntry('idx-1', {
        module_id: 'core',
        term: 'Fire',
        definition: 'Fire definition.',
      }),
    ]
    const tables = [
      makeGameDatum('table-1', {
        module_id: 'core',
        type: 'table',
        name: 'Fire Table',
        slug: 'fire-table',
      }),
    ]
    const sop = makeGameDatum('sop-1', {
      module_id: 'core',
      type: 'sop',
      name: 'Sequence of Play',
      slug: 'sop',
    })
    const toolEntriesSpy = vi.fn(toolEntries)
    const publishedGroupsSpy = vi.fn(() => [publishedGroup()])

    const input = assembleSearchInput({
      query: 'fire',
      rules,
      indexEntries,
      tables,
      sop,
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(['idx-1']),
      toolRegistry: {
        toolEntries: toolEntriesSpy,
        publishedGroups: publishedGroupsSpy,
      },
    })

    expect(input).toEqual({
      query: 'fire',
      rules,
      indexEntries,
      tables,
      sop,
      tools: toolEntries(),
      publishedGroups: [publishedGroup()],
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(['idx-1']),
    })
    expect(toolEntriesSpy).toHaveBeenCalledTimes(1)
    expect(publishedGroupsSpy).toHaveBeenCalledTimes(1)
  })

  it('assembles the Index-scope-only subset without other projections or tool providers', () => {
    const indexEntries = [
      makeIndexEntry('idx-1', {
        module_id: 'core',
        term: 'Fire',
        definition: 'Fire definition.',
      }),
    ]
    const toolEntriesSpy = vi.fn(toolEntries)
    const publishedGroupsSpy = vi.fn(() => [publishedGroup()])

    const input = assembleSearchInput(
      {
        query: 'fire',
        rules: [makeRule('rule-1', { module_id: 'core', number: '1.1', title: 'Fire' })],
        indexEntries,
        tables: [
          makeGameDatum('table-1', {
            module_id: 'core',
            type: 'table',
            name: 'Fire Table',
            slug: 'fire-table',
          }),
        ],
        sop: makeGameDatum('sop-1', {
          module_id: 'core',
          type: 'sop',
          name: 'Sequence of Play',
          slug: 'sop',
        }),
        activeModuleIds: ['core'],
        visibleIndexEntryIds: new Set(['idx-1']),
        toolRegistry: {
          toolEntries: toolEntriesSpy,
          publishedGroups: publishedGroupsSpy,
        },
      },
      'index',
    )

    expect(input).toEqual({
      query: 'fire',
      indexEntries,
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(['idx-1']),
    })
    expect('rules' in input).toBe(false)
    expect('tables' in input).toBe(false)
    expect('sop' in input).toBe(false)
    expect('tools' in input).toBe(false)
    expect('publishedGroups' in input).toBe(false)
    expect(toolEntriesSpy).not.toHaveBeenCalled()
    expect(publishedGroupsSpy).not.toHaveBeenCalled()
  })

  it('assembles the tables-tools scope with Tables, SOP, and Tools entries only', () => {
    const tables = [
      makeGameDatum('table-1', {
        module_id: 'core',
        type: 'table',
        name: 'Fire Table',
        slug: 'fire-table',
      }),
    ]
    const sop = makeGameDatum('sop-1', {
      module_id: 'core',
      type: 'sop',
      name: 'Sequence of Play',
      slug: 'sop',
    })
    const toolEntriesSpy = vi.fn(toolEntries)
    const publishedGroupsSpy = vi.fn(() => [publishedGroup()])

    const input = assembleSearchInput(
      {
        query: 'fire',
        rules: [makeRule('rule-1', { module_id: 'core', number: '1.1', title: 'Fire' })],
        indexEntries: [
          makeIndexEntry('idx-1', {
            module_id: 'core',
            term: 'Fire',
            definition: 'Fire definition.',
          }),
        ],
        tables,
        sop,
        activeModuleIds: ['core'],
        visibleIndexEntryIds: new Set(['idx-1']),
        toolRegistry: {
          toolEntries: toolEntriesSpy,
          publishedGroups: publishedGroupsSpy,
        },
      },
      'tables-tools',
    )

    expect(input).toEqual({
      query: 'fire',
      tables,
      sop,
      activeModuleIds: ['core'],
      tools: toolEntries(),
    })
    expect('rules' in input).toBe(false)
    expect('indexEntries' in input).toBe(false)
    expect('visibleIndexEntryIds' in input).toBe(false)
    expect('publishedGroups' in input).toBe(false)
    expect(toolEntriesSpy).toHaveBeenCalledTimes(1)
    expect(publishedGroupsSpy).not.toHaveBeenCalled()
  })

  it('assembles the units scope with only unit-intent published groups', () => {
    const unitGroup: SearchPublishedGroup = {
      id: 'units',
      label: 'Vehicles',
      entries: [
        {
          id: 'panther',
          label: 'PzKpfw V Panther',
          target: { toolId: 'tank', entryId: 'panther' },
        },
      ],
    }
    const toolEntriesSpy = vi.fn(toolEntries)
    const publishedGroupsSpy = vi.fn(
      (filter?: { intent?: 'units' }) =>
        filter?.intent === 'units' ? [unitGroup] : [publishedGroup()],
    )

    const input = assembleSearchInput(
      {
        query: 'panther',
        rules: [makeRule('rule-1', { module_id: 'core', number: '1.1', title: 'Panther' })],
        indexEntries: [
          makeIndexEntry('idx-1', {
            module_id: 'core',
            term: 'Panther',
            definition: 'Panther definition.',
          }),
        ],
        tables: [
          makeGameDatum('table-1', {
            module_id: 'core',
            type: 'table',
            name: 'Panther Table',
            slug: 'panther-table',
          }),
        ],
        sop: makeGameDatum('sop-1', {
          module_id: 'core',
          type: 'sop',
          name: 'Sequence of Play',
          slug: 'sop',
        }),
        activeModuleIds: ['core'],
        visibleIndexEntryIds: new Set(['idx-1']),
        toolRegistry: {
          toolEntries: toolEntriesSpy,
          publishedGroups: publishedGroupsSpy,
        },
      },
      'units',
    )

    expect(input).toEqual({
      query: 'panther',
      publishedGroups: [unitGroup],
    })
    expect('rules' in input).toBe(false)
    expect('indexEntries' in input).toBe(false)
    expect('tables' in input).toBe(false)
    expect('sop' in input).toBe(false)
    expect('tools' in input).toBe(false)
    expect(toolEntriesSpy).not.toHaveBeenCalled()
    expect(publishedGroupsSpy).toHaveBeenCalledWith({ intent: 'units' })
  })
})

describe('hydrateSearchGroups', () => {
  it('attaches Rule and Index records by target id and preserves group metadata', () => {
    const rule = makeRule('rule-1', { module_id: 'core', number: '1.1', title: 'Fire' })
    const entry = makeIndexEntry('idx-1', {
      module_id: 'core',
      term: 'Fire',
      definition: 'Fire definition.',
    })
    const groups = search({
      query: 'fire',
      rules: [rule],
      indexEntries: [entry],
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(['idx-1']),
    })

    const hydrated = hydrateSearchGroups(groups, {
      rulesById: new Map([[rule.id, rule]]),
      indexEntriesById: new Map([[entry.id, entry]]),
    })

    expect(hydrated.map((group) => group.kind)).toEqual(['index', 'rule'])
    expect(hydrated[0]).toMatchObject({
      key: 'index',
      label: 'Index entries',
      total: 1,
      hiddenCount: 0,
    })
    expect(hydrated[1]).toMatchObject({
      key: 'rule',
      label: 'Rules',
      total: 1,
      hiddenCount: 0,
    })
    expect(hydrated[0]?.results[0]?.entry).toBe(entry)
    expect(hydrated[0]?.results[0]?.rule).toBeUndefined()
    expect(hydrated[1]?.results[0]?.rule).toBe(rule)
    expect(hydrated[1]?.results[0]?.entry).toBeUndefined()
  })

  it('leaves missing lookups undefined without dropping results', () => {
    const groups = search({
      query: 'fire',
      rules: [makeRule('rule-1', { module_id: 'core', number: '1.1', title: 'Fire' })],
      indexEntries: [
        makeIndexEntry('idx-1', {
          module_id: 'core',
          term: 'Fire',
          definition: 'Fire definition.',
        }),
      ],
      activeModuleIds: ['core'],
      visibleIndexEntryIds: new Set(['idx-1']),
    })

    const hydrated = hydrateSearchGroups(groups, {})

    expect(hydrated[0]?.results).toHaveLength(1)
    expect(hydrated[0]?.results[0]?.entry).toBeUndefined()
    expect(hydrated[1]?.results[0]?.rule).toBeUndefined()
    expect(hydrated[1]?.results[0]?.result.id).toBe('rule-1')
  })

  it('keeps overlay-style and Index-scope assembly/hydration parity for the Index group', () => {
    const indexEntries = [
      makeIndexEntry('idx-term', {
        module_id: 'core',
        term: 'Fire Attack',
        definition: 'Resolve an attack.',
      }),
      makeIndexEntry('idx-definition', {
        module_id: 'core',
        term: 'Movement',
        definition: 'A unit may use fire while moving.',
      }),
    ]
    const lookups = {
      indexEntriesById: new Map(indexEntries.map((entry) => [entry.id, entry])),
    }
    const full = search(
      assembleSearchInput({
        query: 'fire',
        rules: [makeRule('rule-1', { module_id: 'core', number: '1.1', title: 'Fire Rule' })],
        indexEntries,
        tables: [
          makeGameDatum('table-1', {
            module_id: 'core',
            type: 'table',
            name: 'Fire Table',
            slug: 'fire-table',
          }),
        ],
        activeModuleIds: ['core'],
        visibleIndexEntryIds: new Set(indexEntries.map((entry) => entry.id)),
        toolRegistry: { toolEntries, publishedGroups: () => [publishedGroup()] },
      }),
    )
    const indexOnly = search(
      assembleSearchInput({
        query: 'fire',
        indexEntries,
        activeModuleIds: ['core'],
        visibleIndexEntryIds: new Set(indexEntries.map((entry) => entry.id)),
      }),
    )

    const hydratedFullIndex = hydrateSearchGroups(
      full.filter((group) => group.kind === 'index'),
      lookups,
    )
    const hydratedIndexOnly = hydrateSearchGroups(indexOnly, lookups)

    expect(hydratedFullIndex).toEqual(hydratedIndexOnly)
    expect(hydratedIndexOnly[0]?.results).toHaveLength(1)
    expect(hydratedIndexOnly[0]?.results[0]?.result.id).toBe('idx-term')
    expect(hydratedIndexOnly[0]?.results[0]?.result.snippet).toBeUndefined()
  })
})
