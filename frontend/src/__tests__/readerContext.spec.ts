import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useReaderContextStore } from '@/stores/readerContext'
import { defaultTerrainChartPreferences } from '@/tools/terrain-chart/lib/terrainChartPreferences'

const STORAGE_KEY = 'reader.context'

function persistedContexts(): Record<string, Record<string, unknown>> {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<
    string,
    Record<string, unknown>
  >
}

describe('readerContext terrain chart preferences', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    localStorage.clear()
  })

  it('defaults to PTO off, DTO off, and no bookmarks without saved context', () => {
    const store = useReaderContextStore()

    expect(store.terrainChart('sys1')).toEqual({
      pto: false,
      dto: false,
      bookmarks: [],
    })
    expect(store.terrainChart(null)).toEqual({
      pto: false,
      dto: false,
      bookmarks: [],
    })
  })

  it('persists a normalized per-system working copy across store reloads', () => {
    const store = useReaderContextStore()
    store.setTerrainChart('sys1', {
      pto: true,
      dto: false,
      bookmarks: ['unknown-row', 'b-woods', 'b-woods', 'g-cave'],
    })

    expect(store.terrainChart('sys1')).toEqual({
      pto: true,
      dto: false,
      bookmarks: ['b-woods', 'g-cave'],
    })
    expect(store.terrainChart('sys2')).toEqual({
      pto: false,
      dto: false,
      bookmarks: [],
    })
    expect(persistedContexts()['sys1']?.['terrainChart']).toEqual({
      pto: true,
      dto: false,
      bookmarks: ['b-woods', 'g-cave'],
    })

    setActivePinia(createPinia())
    expect(useReaderContextStore().terrainChart('sys1')).toEqual({
      pto: true,
      dto: false,
      bookmarks: ['b-woods', 'g-cave'],
    })
  })

  it('discards persisted contexts that do not match the current schema', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        sys1: {
          selectedModuleId: null,
          sourceMode: null,
          bookmarks: [],
          hiddenTopics: [],
          terrainChart: {
            pto: 'yes',
            dto: true,
            bookmarks: ['b-woods', 7, null],
          },
        },
        sys2: {
          selectedModuleId: null,
          sourceMode: null,
          bookmarks: [],
          hiddenTopics: [],
          terrainChart: 'not-an-object',
        },
        sys3: {
          selectedModuleId: null,
          bookmarks: [],
          terrainChart: { pto: true, dto: false, bookmarks: [] },
        },
        sys4: {
          selectedModuleId: null,
          sourceMode: null,
          bookmarks: [{ type: 'rule', id: 'r1' }],
          hiddenTopics: [],
          terrainChart: { pto: true, dto: false, bookmarks: [] },
        },
      }),
    )

    const store = useReaderContextStore()
    for (const systemId of ['sys1', 'sys2', 'sys3', 'sys4']) {
      expect(store.hasSavedContext(systemId)).toBe(false)
      expect(store.terrainChart(systemId)).toEqual(defaultTerrainChartPreferences())
      expect(store.hiddenTopics(systemId)).toEqual([])
      expect(store.bookmarks(systemId)).toEqual([])
    }
  })

  it('exposes session terrain chart defaults and updates saved and active session copies', () => {
    const store = useReaderContextStore()
    expect(store.sessionTerrainChart('sys1')).toBeUndefined()

    store.beginSession('sys1', {
      selectedModuleId: null,
      sourceMode: null,
      bookmarks: [],
      hiddenTopics: [],
      terrainChart: defaultTerrainChartPreferences(),
    })
    expect(store.sessionTerrainChart('sys1')).toEqual({
      pto: false,
      dto: false,
      bookmarks: [],
    })
    expect(store.sessionTerrainChart('sys2')).toBeUndefined()

    store.setTerrainChart('sys1', {
      pto: false,
      dto: true,
      bookmarks: ['f-sand', 'unknown-row'],
    })
    expect(store.sessionTerrainChart('sys1')).toEqual({
      pto: false,
      dto: true,
      bookmarks: ['f-sand'],
    })
    expect(store.terrainChart('sys1')).toEqual({
      pto: false,
      dto: true,
      bookmarks: ['f-sand'],
    })

    store.endSession()
    expect(store.sessionTerrainChart('sys1')).toBeUndefined()
    expect(store.terrainChart('sys1')).toEqual({
      pto: false,
      dto: true,
      bookmarks: ['f-sand'],
    })
  })

  it('seeds an active session from a provided device terrain chart copy', () => {
    const store = useReaderContextStore()
    store.beginSession('sys1', {
      selectedModuleId: null,
      sourceMode: null,
      bookmarks: [],
      hiddenTopics: [],
      terrainChart: { pto: true, dto: true, bookmarks: ['g-cave', 'unknown'] },
    })

    expect(store.sessionTerrainChart('sys1')).toEqual({
      pto: true,
      dto: true,
      bookmarks: ['g-cave'],
    })
    expect(store.terrainChart('sys1')).toEqual({
      pto: false,
      dto: false,
      bookmarks: [],
    })
  })
})
