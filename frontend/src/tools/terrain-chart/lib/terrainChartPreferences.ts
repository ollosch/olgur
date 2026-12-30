import { terrainEffectsChart } from '@/tools/terrain-chart/data/terrainEffectsChart'
import type {
  TerrainChartPreferenceState,
  TerrainEffectsChartDocument,
} from '@/tools/terrain-chart/types'

export type TerrainChartPreferences = TerrainChartPreferenceState

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function defaultTerrainChartPreferences(): TerrainChartPreferences {
  return {
    pto: false,
    dto: false,
    bookmarks: [],
  }
}

/**
 * Normalizes arbitrary stored input against the canonical dataset:
 * - unknown bookmark rows are dropped;
 * - duplicate bookmark ids collapse into canonical chart/row order;
 * - missing or malformed keys fall back to defaults.
 */
export function normalizeTerrainChartPreferences(
  value: unknown,
  document: TerrainEffectsChartDocument = terrainEffectsChart,
): TerrainChartPreferences {
  const defaults = defaultTerrainChartPreferences()
  const record = isRecord(value) ? value : {}

  const pto = typeof record.pto === 'boolean' ? record.pto : defaults.pto
  const dto = typeof record.dto === 'boolean' ? record.dto : defaults.dto

  const rawBookmarks = Array.isArray(record.bookmarks)
    ? record.bookmarks
    : defaults.bookmarks
  const requestedBookmarks = new Set(
    rawBookmarks.filter((id): id is string => typeof id === 'string'),
  )
  const bookmarks: string[] = []
  for (const chart of document.charts) {
    for (const row of chart.rows) {
      if (requestedBookmarks.has(row.id)) bookmarks.push(row.id)
    }
  }

  return { pto, dto, bookmarks }
}

export function parseTerrainChartPreferences(
  raw: string | null,
  document: TerrainEffectsChartDocument = terrainEffectsChart,
): TerrainChartPreferences {
  if (!raw) return normalizeTerrainChartPreferences(null, document)
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return normalizeTerrainChartPreferences(null, document)
  }
  return normalizeTerrainChartPreferences(parsed, document)
}

/** Toggle helpers return normalized preferences without mutating input. */
export function toggleTerrainChartPto(
  preferences: TerrainChartPreferences,
  document: TerrainEffectsChartDocument = terrainEffectsChart,
): TerrainChartPreferences {
  const normalized = normalizeTerrainChartPreferences(preferences, document)
  return { ...normalized, pto: !normalized.pto }
}

export function toggleTerrainChartDto(
  preferences: TerrainChartPreferences,
  document: TerrainEffectsChartDocument = terrainEffectsChart,
): TerrainChartPreferences {
  const normalized = normalizeTerrainChartPreferences(preferences, document)
  return { ...normalized, dto: !normalized.dto }
}

export function toggleTerrainChartBookmark(
  preferences: TerrainChartPreferences,
  rowId: string,
  document: TerrainEffectsChartDocument = terrainEffectsChart,
): TerrainChartPreferences {
  const normalized = normalizeTerrainChartPreferences(preferences, document)
  const rowExists = document.charts.some((chart) =>
    chart.rows.some((row) => row.id === rowId),
  )
  if (!rowExists) return normalized
  const bookmarks = new Set(normalized.bookmarks)
  if (bookmarks.has(rowId)) {
    bookmarks.delete(rowId)
  } else {
    bookmarks.add(rowId)
  }
  return normalizeTerrainChartPreferences(
    { ...normalized, bookmarks: [...bookmarks] },
    document,
  )
}

export function resetTerrainChartPreferences(
  document: TerrainEffectsChartDocument = terrainEffectsChart,
): TerrainChartPreferences {
  return normalizeTerrainChartPreferences(
    defaultTerrainChartPreferences(),
    document,
  )
}
