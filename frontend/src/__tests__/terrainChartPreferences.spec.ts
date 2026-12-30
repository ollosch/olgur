import { describe, expect, it } from 'vitest'
import {
  defaultTerrainChartPreferences,
  normalizeTerrainChartPreferences,
  parseTerrainChartPreferences,
  resetTerrainChartPreferences,
  toggleTerrainChartBookmark,
  toggleTerrainChartDto,
  toggleTerrainChartPto,
} from '@/tools/terrain-chart/lib/terrainChartPreferences'

describe('terrain chart preferences', () => {
  it('defaults PTO and DTO off with no bookmarks', () => {
    expect(defaultTerrainChartPreferences()).toEqual({
      pto: false,
      dto: false,
      bookmarks: [],
    })
  })

  it('round-trips preferences through JSON parsing', () => {
    const preferences = {
      pto: true,
      dto: true,
      bookmarks: ['b-woods', 'f-sand', 'g-cave'],
    }

    expect(parseTerrainChartPreferences(JSON.stringify(preferences))).toEqual(
      preferences,
    )
  })

  it('falls back to defaults for missing, malformed JSON, or non-object input', () => {
    const defaults = defaultTerrainChartPreferences()

    expect(parseTerrainChartPreferences(null)).toEqual(defaults)
    expect(parseTerrainChartPreferences('')).toEqual(defaults)
    expect(parseTerrainChartPreferences('{not json')).toEqual(defaults)
    expect(parseTerrainChartPreferences(JSON.stringify(['b-woods']))).toEqual(defaults)
    expect(parseTerrainChartPreferences(JSON.stringify('nope'))).toEqual(defaults)
  })

  it('fills missing or malformed keys with defaults', () => {
    expect(parseTerrainChartPreferences(JSON.stringify({}))).toEqual({
      pto: false,
      dto: false,
      bookmarks: [],
    })
    expect(
      parseTerrainChartPreferences(
        JSON.stringify({
          pto: 'yes',
          dto: true,
          bookmarks: 'b-woods',
        }),
      ),
    ).toEqual({
      pto: false,
      dto: true,
      bookmarks: [],
    })
    expect(
      normalizeTerrainChartPreferences({
        pto: null,
        dto: 1,
        bookmarks: ['b-woods', 7, false, null],
      }),
    ).toEqual({
      pto: false,
      dto: false,
      bookmarks: ['b-woods'],
    })
  })

  it('drops unknown and duplicate bookmark IDs and preserves canonical dataset order', () => {
    expect(
      normalizeTerrainChartPreferences({
        pto: true,
        dto: false,
        bookmarks: [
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
      bookmarks: ['b-woods', 'f-sand', 'g-cave'],
    })
    expect(
      normalizeTerrainChartPreferences({
        bookmarks: ['unknown-row', 'not-a-terrain'],
      }),
    ).toEqual({
      pto: false,
      dto: false,
      bookmarks: [],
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

  it('toggles known bookmarks in canonical order and ignores unknown rows', () => {
    const preferences = defaultTerrainChartPreferences()
    const snapshot = structuredClone(preferences)

    expect(toggleTerrainChartBookmark(preferences, 'b-woods')).toEqual({
      ...preferences,
      bookmarks: ['b-woods'],
    })
    expect(toggleTerrainChartBookmark(preferences, 'g-cave')).toEqual({
      ...preferences,
      bookmarks: ['g-cave'],
    })
    expect(
      toggleTerrainChartBookmark(
        { ...preferences, bookmarks: ['b-woods', 'unknown-row', 'b-woods'] },
        'b-woods',
      ),
    ).toEqual({ ...preferences, bookmarks: [] })
    expect(
      toggleTerrainChartBookmark(
        { ...preferences, bookmarks: ['b-woods'] },
        'f-sand',
      ),
    ).toEqual({
      ...preferences,
      bookmarks: ['b-woods', 'f-sand'],
    })
    expect(toggleTerrainChartBookmark(preferences, 'not-a-row')).toEqual(preferences)
    expect(preferences).toEqual(snapshot)
  })

  it('resets to defaults without mutating input', () => {
    const modified = {
      pto: true,
      dto: true,
      bookmarks: ['b-woods'],
    }
    const snapshot = structuredClone(modified)

    expect(resetTerrainChartPreferences()).toEqual(defaultTerrainChartPreferences())
    expect(modified).toEqual(snapshot)
  })
})
