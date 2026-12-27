import { terrainEffectsChart } from '@/data/asl/terrainEffectsChart'
import { loadString, saveItem } from '@/lib/storage'
import type {
  TerrainColumnId,
  TerrainEffectsChartDocument,
} from '@/types/terrainChart'

export const TERRAIN_CHART_PREFERENCES_STORAGE_KEY =
  'settings.terrainEffectsChart.preferences'

export interface TerrainChartPreferences {
  pto: boolean
  dto: boolean
  hiddenColumns: TerrainColumnId[]
  hiddenRows: string[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function defaultTerrainChartPreferences(): TerrainChartPreferences {
  return {
    pto: false,
    dto: false,
    hiddenColumns: ['kindle', 'notes'],
    hiddenRows: [],
  }
}

/**
 * Normalizes arbitrary stored input against the canonical dataset:
 * - unknown column/row ids are dropped;
 * - the fixed `terrain` column is never hidden;
 * - duplicate ids collapse into canonical column order / dataset row order;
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

  const rawHiddenColumns = Array.isArray(record.hiddenColumns)
    ? record.hiddenColumns
    : defaults.hiddenColumns
  const requestedColumns = new Set(
    rawHiddenColumns.filter((id): id is string => typeof id === 'string'),
  )
  const hiddenColumns = document.columns
    .map((column) => column.id)
    .filter((id) => id !== 'terrain' && requestedColumns.has(id))

  const rawHiddenRows = Array.isArray(record.hiddenRows)
    ? record.hiddenRows
    : defaults.hiddenRows
  const requestedRows = new Set(
    rawHiddenRows.filter((id): id is string => typeof id === 'string'),
  )
  const hiddenRows: string[] = []
  for (const chart of document.charts) {
    for (const row of chart.rows) {
      if (requestedRows.has(row.id)) hiddenRows.push(row.id)
    }
  }

  return { pto, dto, hiddenColumns, hiddenRows }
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

export function loadTerrainChartPreferences(
  document: TerrainEffectsChartDocument = terrainEffectsChart,
): TerrainChartPreferences {
  return parseTerrainChartPreferences(
    loadString(TERRAIN_CHART_PREFERENCES_STORAGE_KEY, ''),
    document,
  )
}

export function saveTerrainChartPreferences(
  preferences: TerrainChartPreferences,
  document: TerrainEffectsChartDocument = terrainEffectsChart,
): void {
  saveItem(
    TERRAIN_CHART_PREFERENCES_STORAGE_KEY,
    JSON.stringify(normalizeTerrainChartPreferences(preferences, document)),
  )
}

/** Toggle helpers return normalized preferences; callers save if desired. */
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

export function toggleTerrainChartColumn(
  preferences: TerrainChartPreferences,
  columnId: TerrainColumnId,
  document: TerrainEffectsChartDocument = terrainEffectsChart,
): TerrainChartPreferences {
  const normalized = normalizeTerrainChartPreferences(preferences, document)
  if (
    columnId === 'terrain' ||
    !document.columns.some((column) => column.id === columnId)
  ) {
    return normalized
  }
  const hiddenColumns = new Set<string>(normalized.hiddenColumns)
  if (hiddenColumns.has(columnId)) {
    hiddenColumns.delete(columnId)
  } else {
    hiddenColumns.add(columnId)
  }
  return normalizeTerrainChartPreferences(
    { ...normalized, hiddenColumns: [...hiddenColumns] as TerrainColumnId[] },
    document,
  )
}

export function toggleTerrainChartRow(
  preferences: TerrainChartPreferences,
  rowId: string,
  document: TerrainEffectsChartDocument = terrainEffectsChart,
): TerrainChartPreferences {
  const normalized = normalizeTerrainChartPreferences(preferences, document)
  const rowExists = document.charts.some((chart) =>
    chart.rows.some((row) => row.id === rowId),
  )
  if (!rowExists) return normalized
  const hiddenRows = new Set(normalized.hiddenRows)
  if (hiddenRows.has(rowId)) {
    hiddenRows.delete(rowId)
  } else {
    hiddenRows.add(rowId)
  }
  return normalizeTerrainChartPreferences(
    { ...normalized, hiddenRows: [...hiddenRows] },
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
