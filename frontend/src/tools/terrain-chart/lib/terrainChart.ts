import { terrainEffectsChart } from '@/tools/terrain-chart/data/terrainEffectsChart'
import {
  createSearchQuery,
  type SearchPublishedEntry,
  type SearchPublishedGroup,
  type SearchQuery,
  type SearchRankOptions,
} from '@/lib/search'
import {
  normalizeTerrainChartPreferences,
  type TerrainChartPreferences,
} from '@/tools/terrain-chart/lib/terrainChartPreferences'
import type { SearchToolProvider } from '@/lib/searchProviders'
import type {
  TerrainChart,
  TerrainChartId,
  TerrainChartKind,
  TerrainEffectsChartDocument,
  TerrainRow,
} from '@/tools/terrain-chart/types'

export interface TerrainChartTableRow extends TerrainRow {
  chartId: TerrainChartId
  chartTitle: string
  chartKind: TerrainChartKind
}

const TERRAIN_CHART_ORDER: Record<TerrainChartId, number> = {
  B: 0,
  F: 1,
  G: 2,
}

function compareLabelsCaseInsensitive(a: string, b: string): number {
  return a.toLowerCase().localeCompare(b.toLowerCase())
}

export function isTerrainChartAvailableSystem(
  slug: string | null | undefined,
): boolean {
  return slug === 'asl'
}

export function isTerrainChartEnabled(
  chart: Pick<TerrainChart, 'kind'>,
  preferences: Pick<TerrainChartPreferences, 'dto' | 'pto'>,
): boolean {
  if (chart.kind === 'base') return true
  if (chart.kind === 'dto') return preferences.dto
  return preferences.pto
}

interface TerrainSortEntry {
  label: string
  chartId: TerrainChartId
  rule?: string
  sourceOrder: number
}

function compareTerrainEntries(
  a: TerrainSortEntry,
  b: TerrainSortEntry,
  tieBreakByRule: boolean,
): number {
  const labelOrder = compareLabelsCaseInsensitive(a.label, b.label)
  if (labelOrder !== 0) return labelOrder
  const chartOrder =
    TERRAIN_CHART_ORDER[a.chartId] - TERRAIN_CHART_ORDER[b.chartId]
  if (chartOrder !== 0) return chartOrder
  if (tieBreakByRule) {
    const ruleOrder = (a.rule ?? '').localeCompare(b.rule ?? '')
    if (ruleOrder !== 0) return ruleOrder
  }
  return a.sourceOrder - b.sourceOrder
}

function toTableRow(chart: TerrainChart, row: TerrainRow): TerrainChartTableRow {
  return {
    ...row,
    chartId: chart.id,
    chartTitle: chart.title,
    chartKind: chart.kind,
  }
}

/**
 * Returns eligible rows from enabled charts ordered bookmarked-first
 * alphabetically, then remaining rows alphabetically (case-insensitive; chart
 * B→F→G/source order tie-breaks).
 */
export function getVisibleTerrainRows(
  document: TerrainEffectsChartDocument,
  preferences: TerrainChartPreferences,
): TerrainChartTableRow[] {
  const normalized = normalizeTerrainChartPreferences(preferences, document)
  const bookmarks = new Set<string>(normalized.bookmarks)
  const entries: {
    row: TerrainChartTableRow
    sort: TerrainSortEntry
    bookmarked: boolean
  }[] = []

  for (const chart of document.charts) {
    if (!isTerrainChartEnabled(chart, normalized)) continue
    chart.rows.forEach((row, sourceOrder) => {
      entries.push({
        row: toTableRow(chart, row),
        sort: { label: row.label, chartId: chart.id, sourceOrder },
        bookmarked: bookmarks.has(row.id),
      })
    })
  }

  entries.sort((a, b) => {
    if (a.bookmarked !== b.bookmarked) return a.bookmarked ? -1 : 1
    return compareTerrainEntries(a.sort, b.sort, false)
  })

  return entries.map((entry) => entry.row)
}

export interface TerrainChartHiddenChartHint {
  chartId: TerrainChartId
  chartTitle: string
  chartKind: Exclude<TerrainChartKind, 'base'>
  count: number
  /** Matching rows that are hidden only because the chart toggle is off. */
  rowIds: string[]
}

/**
 * Maps a TEC row's printed rule to its ASL rule reference: explicit
 * chapter-prefixed printed rules (`D10.`) become `D.10`; otherwise the chart
 * prefix is prepended (`B` + `13.1` → `B.13.1`) with no trailing dot.
 */
export function getTerrainChartRuleReference(
  row: Pick<TerrainRow, 'rule'>,
  chartId: TerrainChartId,
): string {
  const rule = row.rule.trim().replace(/\.+$/, '')
  const chapterMatch = /^([A-Za-z])\.?(\d.*)$/.exec(rule)
  if (chapterMatch) {
    return `${chapterMatch[1]!.toUpperCase()}.${chapterMatch[2]}`
  }
  return `${chartId}.${rule}`
}

export interface TerrainChartSearchResult {
  matches: TerrainChartTableRow[]
  matchCount: number
  hiddenChartHints: TerrainChartHiddenChartHint[]
}

const TERRAIN_SINGLE_CHARACTER_RANKING: SearchRankOptions = {
  singleCharacterExactOnly: false,
}

function terrainFieldRank(field: string, query: SearchQuery, offset: number): number {
  const rank = query.rank(field, TERRAIN_SINGLE_CHARACTER_RANKING)
  return rank < 3 ? rank + offset : -1
}

/**
 * Match priority: 0 label exact, 1 label prefix, 2 label contains,
 * 3 rule/crossRef exact, 4 rule/crossRef prefix, 5 rule/crossRef contains.
 * Returns -1 when the row does not match. Matching follows the shared case rule.
 */
function rankTerrainRowMatch(row: TerrainRow, query: SearchQuery): number {
  const labelRank = terrainFieldRank(row.label, query, 0)
  if (labelRank >= 0) return labelRank

  for (const field of [row.rule, row.crossRef]) {
    if (!field) continue
    const fieldRank = terrainFieldRank(field, query, 3)
    if (fieldRank >= 0) return fieldRank
  }
  return -1
}

/**
 * Pure in-tool terrain search. Label matches outrank rule/crossRef matches;
 * equal ranks preserve the bookmark-first alphabetical list order. Matching
 * follows the shared case rule. Hidden chart hints are always computed (for
 * disabled DTO/PTO charts) and list rows that would become visible if the
 * owning chart were enabled.
 */
export function searchTerrainChart(
  document: TerrainEffectsChartDocument,
  preferences: TerrainChartPreferences,
  query: string,
): TerrainChartSearchResult {
  const normalized = normalizeTerrainChartPreferences(preferences, document)
  const matcher = createSearchQuery(query)
  const visibleRows = getVisibleTerrainRows(document, normalized)

  if (matcher.isEmpty) {
    return {
      matches: visibleRows,
      matchCount: visibleRows.length,
      hiddenChartHints: [],
    }
  }

  const rankedMatches = visibleRows
    .map((row, index) => ({ row, index, rank: rankTerrainRowMatch(row, matcher) }))
    .filter((match) => match.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((match) => match.row)

  const hiddenChartHints: TerrainChartHiddenChartHint[] = []
  for (const chart of document.charts) {
    if (chart.kind === 'base' || isTerrainChartEnabled(chart, normalized)) continue
    const rowIds = chart.rows
      .filter((row) => rankTerrainRowMatch(row, matcher) >= 0)
      .map((row) => row.id)
    if (rowIds.length > 0) {
      hiddenChartHints.push({
        chartId: chart.id,
        chartTitle: chart.title,
        chartKind: chart.kind,
        count: rowIds.length,
        rowIds,
      })
    }
  }

  return {
    matches: rankedMatches,
    matchCount: rankedMatches.length,
    hiddenChartHints,
  }
}

export const TERRAIN_CHART_TOOL_ID = 'terrain-chart'
export const TERRAIN_CHART_SEARCH_PROVIDER_ID = 'terrain'
export const TERRAIN_CHART_SEARCH_PROVIDER_LABEL = 'Terrain'

export type TerrainChartPublishedEntry = SearchPublishedEntry
export type TerrainChartPublishedGroup = SearchPublishedGroup

/**
 * Maps every TEC row across B/F/G (independent of user preferences) into a
 * search entry ordered alphabetically by label, then chart order and rule.
 */
export function getTerrainChartPublishedEntries(
  document: TerrainEffectsChartDocument = terrainEffectsChart,
): TerrainChartPublishedEntry[] {
  const entries = document.charts.flatMap((chart) =>
    chart.rows.map((row, sourceOrder) => ({
      chart,
      row,
      sort: {
        label: row.label,
        chartId: chart.id,
        rule: row.rule,
        sourceOrder,
      },
    })),
  )

  entries.sort((a, b) => compareTerrainEntries(a.sort, b.sort, true))

  return entries.map(({ chart, row }) => {
    const aliases: string[] = [row.rule]
    if (row.crossRef) aliases.push(row.crossRef)
    return {
      id: row.id,
      label: row.label,
      aliases,
      snippet: `${chart.id} · ${row.rule} · ${row.label}`,
      target: {
        toolId: TERRAIN_CHART_TOOL_ID,
        entryId: row.id,
      },
    }
  })
}

export function getTerrainChartPublishedGroup(
  document: TerrainEffectsChartDocument = terrainEffectsChart,
): TerrainChartPublishedGroup {
  return {
    id: TERRAIN_CHART_SEARCH_PROVIDER_ID,
    label: TERRAIN_CHART_SEARCH_PROVIDER_LABEL,
    entries: getTerrainChartPublishedEntries(document),
  }
}

export interface TerrainChartSearchProviderDeps {
  systemSlug: () => string | null | undefined
  clearSelection: () => void
  openTerrainChart: () => void
  setTargetRow: (entryId: string) => void
}

/**
 * Terrain Effects Chart's Super Search registration: ASL-only tool entry,
 * published `Terrain` group, and actions for the tool and its published rows.
 */
export function createTerrainChartSearchProvider(
  deps: TerrainChartSearchProviderDeps,
): SearchToolProvider {
  return {
    id: TERRAIN_CHART_TOOL_ID,
    label: 'Terrain Effects Chart',
    kind: 'tool',
    order: 2,
    names: ['Terrain', 'TEC', 'Terrain Chart'],
    isAvailable: () => isTerrainChartAvailableSystem(deps.systemSlug()),
    publishedGroups: () => [getTerrainChartPublishedGroup()],
    action: (target) => {
      if (target.kind === 'tool' && target.toolId === TERRAIN_CHART_TOOL_ID) {
        deps.clearSelection()
        deps.openTerrainChart()
        return true
      }
      if (
        target.kind === 'tool-entry' &&
        target.toolId === TERRAIN_CHART_TOOL_ID
      ) {
        deps.openTerrainChart()
        deps.setTargetRow(target.entryId)
        return true
      }
      return false
    },
  }
}
