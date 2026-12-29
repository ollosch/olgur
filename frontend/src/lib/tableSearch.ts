import type { GameDatum } from '@/types/domain'
import type { SearchToolProvider } from '@/lib/searchProviders'

export const TABLE_TOOL_ID = 'tables'

export interface TableSearchProviderDeps {
  activeTables: () => readonly GameDatum[]
  toggleTable: (fallbackTableId: string | null) => void
}

/**
 * Tables' Super Search registration: available while active Tables exist and
 * toggles the shared Table surface using the first active Table as fallback.
 */
export function createTableSearchProvider(
  deps: TableSearchProviderDeps,
): SearchToolProvider {
  return {
    id: TABLE_TOOL_ID,
    label: 'Tables',
    kind: 'tool',
    order: 0,
    names: ['Tables'],
    isAvailable: () => deps.activeTables().length > 0,
    action: (target) => {
      if (target.kind !== 'tool' || target.toolId !== TABLE_TOOL_ID) {
        return false
      }
      deps.toggleTable(deps.activeTables()[0]?.id ?? null)
      return true
    },
  }
}

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase()
}

function fieldRank(field: string, query: string): number | null {
  const normalized = field.toLocaleLowerCase()
  if (normalized === query) return 0
  if (normalized.startsWith(query)) return 1
  if (normalized.includes(query)) return 2
  return null
}

function tableRank(table: GameDatum, query: string): number | null {
  const ranks = [fieldRank(table.name, query), fieldRank(table.slug, query)].filter(
    (rank): rank is number => rank !== null,
  )
  return ranks.length > 0 ? Math.min(...ranks) : null
}

function compareTables(a: GameDatum, b: GameDatum): number {
  return a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
}

/**
 * Filter and order active tables for the inline Table picker. Matching is
 * immediate, case-insensitive, and trimmed against table names and slugs,
 * ranked exact → prefix → contains, then alphabetical by name/id. An empty
 * query lists every table alphabetically.
 */
export function searchTables(tables: readonly GameDatum[], query: string): GameDatum[] {
  const normalized = normalize(query)
  const ordered = [...tables].sort(compareTables)
  if (normalized === '') return ordered

  const matches: Array<{ table: GameDatum; rank: number }> = []
  for (const table of tables) {
    const rank = tableRank(table, normalized)
    if (rank !== null) matches.push({ table, rank })
  }
  matches.sort((a, b) => a.rank - b.rank || compareTables(a.table, b.table))
  return matches.map((match) => match.table)
}
