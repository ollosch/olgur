import type { GameDatum, IndexEntry, Rule } from '@/types/domain'
import type {
  SearchGroup,
  SearchInput,
  SearchPublishedGroup,
  SearchPublishedGroupFilter,
  SearchResult,
  SearchScope,
  SearchTool,
} from '@/lib/search'

/** Content projections and tool entries consumed by shared search surfaces. */
export interface SearchInputSource {
  query: string
  rules?: readonly Rule[]
  indexEntries?: readonly IndexEntry[]
  tables?: readonly GameDatum[]
  sop?: GameDatum | null
  activeModuleIds?: SearchInput['activeModuleIds']
  visibleIndexEntryIds?: SearchInput['visibleIndexEntryIds']
  toolRegistry?: {
    toolEntries: () => readonly SearchTool[]
    publishedGroups: (
      filter?: SearchPublishedGroupFilter,
    ) => readonly SearchPublishedGroup[]
  }
}

/**
 * One assembly path for every search surface and Super Search scope. The
 * overlay passes all content projections plus its tool registry; the scope
 * narrows the assembled input so scope fields cannot drift.
 */
export function assembleSearchInput(
  source: SearchInputSource,
  scope: SearchScope = 'all',
): SearchInput {
  const input: SearchInput = { query: source.query }

  if (scope === 'index') {
    if (source.indexEntries !== undefined) input.indexEntries = source.indexEntries
    if (source.activeModuleIds !== undefined) input.activeModuleIds = source.activeModuleIds
    if (source.visibleIndexEntryIds !== undefined) {
      input.visibleIndexEntryIds = source.visibleIndexEntryIds
    }
    return input
  }

  if (scope === 'units') {
    if (source.toolRegistry) {
      input.publishedGroups = source.toolRegistry.publishedGroups({ intent: 'units' })
    }
    return input
  }

  if (scope === 'tables-tools') {
    if (source.tables !== undefined) input.tables = source.tables
    if (source.sop !== undefined) input.sop = source.sop
    if (source.activeModuleIds !== undefined) input.activeModuleIds = source.activeModuleIds
    if (source.toolRegistry) input.tools = source.toolRegistry.toolEntries()
    return input
  }

  if (source.rules !== undefined) input.rules = source.rules
  if (source.indexEntries !== undefined) input.indexEntries = source.indexEntries
  if (source.tables !== undefined) input.tables = source.tables
  if (source.sop !== undefined) input.sop = source.sop
  if (source.activeModuleIds !== undefined) input.activeModuleIds = source.activeModuleIds
  if (source.visibleIndexEntryIds !== undefined) {
    input.visibleIndexEntryIds = source.visibleIndexEntryIds
  }
  if (source.toolRegistry) {
    input.tools = source.toolRegistry.toolEntries()
    input.publishedGroups = source.toolRegistry.publishedGroups()
  }
  return input
}

export interface SearchResultLookups {
  rulesById?: ReadonlyMap<string, Rule>
  indexEntriesById?: ReadonlyMap<string, IndexEntry>
}

/** One rendered search row with its hydrated domain record, when applicable. */
export interface HydratedSearchResult {
  result: SearchResult
  rule?: Rule
  entry?: IndexEntry
}

export interface HydratedSearchGroup extends Omit<SearchGroup, 'results'> {
  results: HydratedSearchResult[]
}

function hydrateSearchResult(
  result: SearchResult,
  lookups: SearchResultLookups,
): HydratedSearchResult {
  return {
    result,
    rule:
      result.target.kind === 'rule'
        ? lookups.rulesById?.get(result.target.ruleId)
        : undefined,
    entry:
      result.target.kind === 'index'
        ? lookups.indexEntriesById?.get(result.target.entryId)
        : undefined,
  }
}

/** One hydration path from SearchGroup results to view rows for the overlay and its Index scope. */
export function hydrateSearchGroups(
  groups: readonly SearchGroup[],
  lookups: SearchResultLookups,
): HydratedSearchGroup[] {
  return groups.map((group) => ({
    ...group,
    results: group.results.map((result) => hydrateSearchResult(result, lookups)),
  }))
}
