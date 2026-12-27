import { beforeEach, describe, expect, it } from 'vitest'
import {
  TERRAIN_CHART_PREFERENCES_STORAGE_KEY,
  defaultTerrainChartPreferences,
  loadTerrainChartPreferences,
  normalizeTerrainChartPreferences,
  parseTerrainChartPreferences,
  resetTerrainChartPreferences,
  saveTerrainChartPreferences,
  toggleTerrainChartColumn,
  toggleTerrainChartDto,
  toggleTerrainChartPto,
  toggleTerrainChartRow,
} from '@/lib/terrainChartPreferences'

describe('terrain chart preferences', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('defaults PTO and DTO off, hides kindle and notes, and hides no rows', () => {
    expect(TERRAIN_CHART_PREFERENCES_STORAGE_KEY).toBe(
      'settings.terrainEffectsChart.preferences',
    )
    expect(defaultTerrainChartPreferences()).toEqual({
      pto: false,
      dto: false,
      hiddenColumns: ['kindle', 'notes'],
      hiddenRows: [],
    })
    expect(loadTerrainChartPreferences()).toEqual({
      pto: false,
      dto: false,
      hiddenColumns: ['kindle', 'notes'],
      hiddenRows: [],
    })
  })

  it('saves and loads preferences as a round trip under the settings key', () => {
    saveTerrainChartPreferences({
      pto: true,
      dto: true,
      hiddenColumns: ['notes', 'truck'],
      hiddenRows: ['b-woods', 'f-sand'],
    })

    expect(
      JSON.parse(localStorage.getItem(TERRAIN_CHART_PREFERENCES_STORAGE_KEY) ?? 'null'),
    ).toEqual({
      pto: true,
      dto: true,
      hiddenColumns: ['truck', 'notes'],
      hiddenRows: ['b-woods', 'f-sand'],
    })
    expect(loadTerrainChartPreferences()).toEqual({
      pto: true,
      dto: true,
      hiddenColumns: ['truck', 'notes'],
      hiddenRows: ['b-woods', 'f-sand'],
    })
  })

  it('falls back to defaults for missing, malformed JSON, or non-object storage', () => {
    const defaults = defaultTerrainChartPreferences()

    expect(parseTerrainChartPreferences(null)).toEqual(defaults)
    expect(parseTerrainChartPreferences('')).toEqual(defaults)
    expect(parseTerrainChartPreferences('{not json')).toEqual(defaults)
    expect(parseTerrainChartPreferences(JSON.stringify(['kindle']))).toEqual(defaults)
    expect(parseTerrainChartPreferences(JSON.stringify('nope'))).toEqual(defaults)

    localStorage.setItem(TERRAIN_CHART_PREFERENCES_STORAGE_KEY, '{not json')
    expect(loadTerrainChartPreferences()).toEqual(defaults)
  })

  it('fills missing or malformed keys with defaults', () => {
    expect(parseTerrainChartPreferences(JSON.stringify({}))).toEqual({
      pto: false,
      dto: false,
      hiddenColumns: ['kindle', 'notes'],
      hiddenRows: [],
    })
    expect(
      parseTerrainChartPreferences(
        JSON.stringify({
          pto: 'yes',
          dto: true,
          hiddenColumns: 'kindle',
          hiddenRows: null,
        }),
      ),
    ).toEqual({
      pto: false,
      dto: true,
      hiddenColumns: ['kindle', 'notes'],
      hiddenRows: [],
    })
    expect(
      normalizeTerrainChartPreferences({
        pto: null,
        dto: 1,
        hiddenColumns: ['truck', 42, null],
        hiddenRows: ['b-woods', 7, false],
      }),
    ).toEqual({
      pto: false,
      dto: false,
      hiddenColumns: ['truck'],
      hiddenRows: ['b-woods'],
    })
  })

  it('filters unknown IDs, forces terrain visible, dedupes, and preserves canonical order', () => {
    expect(
      normalizeTerrainChartPreferences({
        pto: true,
        dto: false,
        hiddenColumns: [
          'notes',
          'terrain',
          'bogus',
          'kindle',
          'notes',
          'truck',
          'rule',
          'terrain',
          'invalid',
        ],
        hiddenRows: [
          'f-sand',
          'g-cave',
          'unknown-row',
          'b-woods',
          'f-sand',
          'b-woods',
        ],
      }),
    ).toEqual({
      pto: true,
      dto: false,
      hiddenColumns: ['rule', 'truck', 'kindle', 'notes'],
      hiddenRows: ['b-woods', 'f-sand', 'g-cave'],
    })
  })

  it('toggles PTO and DTO without mutating input', () => {
    const preferences = defaultTerrainChartPreferences()
    const snapshot = structuredClone(preferences)

    expect(toggleTerrainChartPto(preferences)).toEqual({
      ...preferences,
      pto: true,
    })
    expect(toggleTerrainChartDto(preferences)).toEqual({
      ...preferences,
      dto: true,
    })
    expect(toggleTerrainChartPto(toggleTerrainChartPto(preferences)).pto).toBe(false)
    expect(toggleTerrainChartDto(toggleTerrainChartDto(preferences)).dto).toBe(false)
    expect(preferences).toEqual(snapshot)
  })

  it('toggles columns, keeps terrain visible, and ignores unknown columns', () => {
    const preferences = defaultTerrainChartPreferences()

    expect(toggleTerrainChartColumn(preferences, 'infantry')).toEqual({
      ...preferences,
      hiddenColumns: ['infantry', 'kindle', 'notes'],
    })
    expect(toggleTerrainChartColumn(preferences, 'kindle')).toEqual({
      ...preferences,
      hiddenColumns: ['notes'],
    })
    expect(
      toggleTerrainChartColumn(
        { ...preferences, hiddenColumns: ['terrain', 'kindle', 'notes'] },
        'terrain',
      ),
    ).toEqual(preferences)
    expect(
      toggleTerrainChartColumn(preferences, 'bogus' as never),
    ).toEqual(preferences)
    expect(
      toggleTerrainChartColumn(
        preferences,
        'infantry',
      ).hiddenColumns,
    ).toEqual(['infantry', 'kindle', 'notes'])
  })

  it('toggles rows by canonical id and ignores unknown rows', () => {
    const preferences = defaultTerrainChartPreferences()

    expect(toggleTerrainChartRow(preferences, 'b-woods')).toEqual({
      ...preferences,
      hiddenRows: ['b-woods'],
    })
    expect(
      toggleTerrainChartRow(
        { ...preferences, hiddenRows: ['b-woods', 'unknown-row'] },
        'b-woods',
      ),
    ).toEqual({ ...preferences, hiddenRows: [] })
    expect(toggleTerrainChartRow(preferences, 'not-a-row')).toEqual(preferences)
    expect(
      toggleTerrainChartRow(preferences, 'g-cave').hiddenRows,
    ).toEqual(['g-cave'])
  })

  it('resets to defaults without mutating input', () => {
    const modified = {
      pto: true,
      dto: true,
      hiddenColumns: ['truck' as const],
      hiddenRows: ['b-woods'],
    }
    const snapshot = structuredClone(modified)

    expect(resetTerrainChartPreferences()).toEqual(defaultTerrainChartPreferences())
    expect(modified).toEqual(snapshot)
  })
})
