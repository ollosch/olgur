import type { GameDatum, IndexEntry, Rule } from '@/types/domain'

/**
 * One pure search module for every search surface. It owns query normalization,
 * active-scope and visibility filtering, ranking, sorting, grouping, result caps,
 * and show-all/pagination. It has no Vue, Pinia, router, or DOM dependency.
 *
 * Super Search is client-only for launch: it searches only content already
 * loaded/downloaded for the active scope (Core-only with no selected Module,
 * otherwise Core + the selected Module), filtered by the active-Module and
 * visible-Index projections. It cannot search inactive/unsubscribed Modules,
 * released snapshots not downloaded, other unloaded Modules, or across Systems.
 * No backend endpoint, route, index table, or API client exists now; a
 * server-side search interface over released/draft scope with permission
 * parity is a future option and out of scope.
 */

export type BuiltInSearchResultKind = 'rule' | 'index' | 'table' | 'sop' | 'tool'

/** Built-in and registered result kinds. Registered providers may add their own. */
export type SearchResultKind = BuiltInSearchResultKind | 'tool-entry' | (string & {})

/**
 * Explicit group order slots for every search source: Tables, Sequence of Play,
 * Tools, tool-published groups, Index entries, Rules. Providers carry their
 * own order; tool-published groups occupy the `tool-entry` slot before Index
 * entries.
 */
export const SEARCH_GROUP_ORDER: readonly SearchResultKind[] = [
  'table',
  'sop',
  'tool',
  'tool-entry',
  'index',
  'rule',
]

/** Default display labels for built-in and generic result kinds. */
export const SEARCH_KIND_LABELS: Record<BuiltInSearchResultKind | 'tool-entry', string> = {
  rule: 'Rules',
  index: 'Index entries',
  table: 'Tables',
  sop: 'Sequence of Play',
  tool: 'Tools',
  'tool-entry': 'Tool entries',
}

function groupOrder(kind: SearchResultKind): number {
  const order = SEARCH_GROUP_ORDER.indexOf(kind)
  return order === -1 ? SEARCH_GROUP_ORDER.length : order
}

/** Shared default result cap for each search group (overlay and Index tab). */
export const SEARCH_RESULT_CAP = 10

/** Separate cap for Index-tab letter browsing (not text search). */
export const INDEX_LETTER_BROWSE_CAP = 50

/** Default length of a definition match snippet. */
export const SEARCH_SNIPPET_LENGTH = 80

type IdCollection = ReadonlySet<string> | readonly string[]

export type SearchTarget =
  | { kind: 'rule'; ruleId: string; moduleId: string }
  | { kind: 'index'; entryId: string; moduleId: string }
  | { kind: 'table'; tableId: string; moduleId: string }
  | { kind: 'sop'; sopId: string }
  | { kind: 'tool'; toolId: string }
  | { kind: 'tool-entry'; toolId: string; entryId: string }

export interface SearchResult {
  kind: SearchResultKind
  id: string
  label: string
  snippet?: string
  target: SearchTarget
}

/** Generic input for a current toolbar tool's searchable names and action target. */
export interface SearchTool {
  id: string
  label: string
  /** All searchable names/aliases for this tool. */
  names: readonly string[]
  target: SearchTarget
}

/** Target data a tool publishes for one of its own search entries. */
export interface SearchPublishedTarget {
  toolId: string
  entryId: string
}

/** One entry published by a tool for its own result group. */
export interface SearchPublishedEntry {
  /** Stable entry id within the provider (used as the result id). */
  id: string
  label: string
  aliases?: readonly string[]
  snippet?: string
  target: SearchPublishedTarget
}

/** One tool-owned result group (for example a chart's terrain rows). */
export interface SearchPublishedGroup {
  /** Provider id; included in the collision-safe group key. */
  id: string
  label: string
  entries: readonly SearchPublishedEntry[]
}

export interface SearchGroup {
  kind: SearchResultKind
  /** Collision-safe group identity for expansion/show-all. Built-ins use their kind. */
  key: string
  /** Display heading for the group. */
  label: string
  results: SearchResult[]
  total: number
  hiddenCount: number
}

export interface SearchInput {
  query: string
  rules?: readonly Rule[]
  indexEntries?: readonly IndexEntry[]
  tables?: readonly GameDatum[]
  /** The active Sequence of Play projection, if any. */
  sop?: GameDatum | null
  /** Current toolbar tool entries, if any. */
  tools?: readonly SearchTool[]
  /** Optional tool-published result groups, inserted after built-in Tools and before Index entries. */
  publishedGroups?: readonly SearchPublishedGroup[]
  /** Only content from these Modules is eligible; omitted means all Modules. */
  activeModuleIds?: IdCollection
  /** Only Index entries in this visible-entry projection are eligible; omitted means all. */
  visibleIndexEntryIds?: IdCollection
}

export interface SearchOptions {
  expandedKinds?: ReadonlySet<SearchResultKind> | readonly SearchResultKind[]
  /** Expansion by collision-safe group key (works for built-in and published groups). */
  expandedGroupKeys?: ReadonlySet<string> | readonly string[]
  /**
   * Registered result-kind providers. Merged with the built-ins by provider id:
   * a provider with the same id replaces the built-in default, while new ids
   * are additive.
   */
  providers?: readonly SearchResultProvider<unknown>[]
}

/** Shared metadata for every Super Search provider descriptor (kinds and tools). */
export interface SearchProviderDescriptor {
  /** Stable provider id. */
  id: string
  /** Display label for the provider's group/entry. */
  label: string
  /** Result kind produced or owned by the provider. */
  kind: SearchResultKind
  /** Optional action for result targets owned by this provider; true when handled. */
  action?: (target: SearchTarget) => boolean
}

/**
 * Pure result-kind provider. Built-in kinds and additive registrations use the
 * same shape; `search()` sorts them by `order`, ranks matches, converts them
 * with `toResult`, and applies the shared cap/show-all policy.
 */
export interface SearchResultProvider<Match = unknown> extends SearchProviderDescriptor {
  /** Group order metadata; lower values appear earlier. */
  order: number
  /** Collision-safe base group key; defaults to `kind`. */
  groupKey?: string
  /** Whether legacy `expandedKinds` can expand this provider (default true). */
  expandByKind?: boolean
  /** Availability predicate for the current search input; omitted means available. */
  isAvailable?: (input: SearchInput) => boolean
  /** Rank matching input rows for an already-normalized query. */
  rank(input: SearchInput, query: string): Match[]
  /** Convert one ranked match into a generic result. */
  toResult(match: Match): SearchResult
}

/** Optional store-bound actions attached to built-in result providers. */
export interface BuiltInSearchProviderActions {
  table?: (target: Extract<SearchTarget, { kind: 'table' }>) => boolean
  sop?: (target: Extract<SearchTarget, { kind: 'sop' }>) => boolean
}

export interface RuleMatch {
  rule: Rule
  rank: number
}

export interface TableMatch {
  table: GameDatum
  rank: number
}

export interface SopMatch {
  sop: GameDatum
  rank: number
}

export interface ToolMatch {
  tool: SearchTool
  rank: number
}

export type IndexMatchKind = 'term' | 'definition'

export interface IndexEntryMatch {
  entry: IndexEntry
  rank: number
  match: IndexMatchKind
  snippet?: string
}

export interface RuleRankOptions {
  /** Defaults to true. Pickers that order equal ranks purely by number pass false. */
  topLevelFirst?: boolean
}

export interface IndexRankOptions {
  /** Defaults to true. Pickers that match only terms pass false. */
  matchDefinitions?: boolean
  /** Defaults to true. Pickers that order equal ranks by term regardless of nesting pass false. */
  rootFirst?: boolean
}

export interface PaginatedItems<T> {
  items: T[]
  total: number
  hiddenCount: number
}

/** Trim and case-fold a raw query. Ranking primitives expect this normalized form. */
export function normalizeQuery(query: string): string {
  return query.trim().toLowerCase()
}

function containsId(ids: IdCollection | undefined, id: string): boolean {
  if (!ids) return true
  if (Array.isArray(ids)) return (ids as readonly string[]).includes(id)
  return (ids as ReadonlySet<string>).has(id)
}

function collectionContains(
  collection: ReadonlySet<string> | readonly string[] | undefined,
  value: string,
): boolean {
  if (!collection) return false
  if (Array.isArray(collection)) return (collection as readonly string[]).includes(value)
  return (collection as ReadonlySet<string>).has(value)
}

/**
 * Returns a sort rank for `field` (already lowercased) against query `q` (already lowercased).
 * 0 = exact, 1 = prefix, 2 = contains, 3 = no match.
 * For single-character queries only exact matches score < 3.
 */
export function rankMatchLower(field: string, q: string): number {
  if (field === q) return 0
  if (q.length === 1) return 3
  if (field.startsWith(q)) return 1
  if (field.includes(q)) return 2
  return 3
}

/**
 * Ranks a rule against a search query. Only number and title are searched; body
 * content is never part of the match.
 * Number matches always beat title matches.
 * 0 = number exact, 1 = number prefix, 2 = number contains,
 * 3 = title exact, 4 = title prefix, 5 = title contains, 6 = no match.
 */
export function rankRule(rule: { number: string; title: string | null }, q: string): number {
  const numRank = rankMatchLower(rule.number.toLowerCase(), q)
  if (numRank < 3) return numRank
  if (!rule.title) return 6
  const titleRank = rankMatchLower(rule.title.toLowerCase(), q)
  if (titleRank < 3) return titleRank + 3
  return 6
}

function rankIndexEntry(
  entry: IndexEntry,
  q: string,
  matchDefinitions: boolean,
): { rank: number; match: IndexMatchKind } | null {
  const termRank = rankMatchLower(entry.term.toLowerCase(), q)
  if (termRank < 3) return { rank: termRank, match: 'term' }
  if (!matchDefinitions) return null
  const definitionRank = rankMatchLower((entry.definition ?? '').toLowerCase(), q)
  if (definitionRank >= 3) return null
  return { rank: definitionRank + 3, match: 'definition' }
}

function compareRankedIndexEntries(
  rootFirst: boolean,
): (a: IndexEntryMatch, b: IndexEntryMatch) => number {
  return (a, b) => {
    if (rootFirst) {
      const aNested = a.entry.parent_id !== null ? 1 : 0
      const bNested = b.entry.parent_id !== null ? 1 : 0
      if (aNested !== bNested) return aNested - bNested
    }
    if (a.rank !== b.rank) return a.rank - b.rank
    return a.entry.term.localeCompare(b.entry.term)
  }
}

/**
 * Short plain-text snippet around the matching definition text. Returns null
 * when the definition does not contain the query.
 */
export function createDefinitionSnippet(
  definition: string,
  query: string,
  maxLength = SEARCH_SNIPPET_LENGTH,
): string | null {
  const q = normalizeQuery(query)
  if (!q) return null
  const flat = definition.replace(/\s+/g, ' ').trim()
  if (!flat) return null
  const index = flat.toLowerCase().indexOf(q)
  if (index < 0) return null
  if (flat.length <= maxLength) return flat

  const matchEnd = index + q.length
  const padding = Math.max(0, Math.floor((maxLength - q.length) / 2))
  let start = Math.max(0, index - padding)
  let end = Math.min(flat.length, Math.max(matchEnd, start + maxLength))
  if (end - start < maxLength) start = Math.max(0, end - maxLength)

  if (start > 0) {
    const nextSpace = flat.indexOf(' ', start)
    if (nextSpace !== -1 && nextSpace < index) start = nextSpace + 1
  }
  if (end < flat.length) {
    const previousSpace = flat.lastIndexOf(' ', end)
    if (previousSpace > matchEnd) end = previousSpace
  }

  const body = flat.slice(start, end).trim()
  return `${start > 0 ? '…' : ''}${body}${end < flat.length ? '…' : ''}`
}

/**
 * Rules matching number/title, sorted by shared rank, then (by default) top-level
 * before nested, then number.
 */
export function rankRuleMatches(
  rules: readonly Rule[],
  query: string,
  options: RuleRankOptions = {},
): RuleMatch[] {
  const q = normalizeQuery(query)
  if (!q) return []
  const topLevelFirst = options.topLevelFirst ?? true
  const matches: RuleMatch[] = []
  for (const rule of rules) {
    const rank = rankRule(rule, q)
    if (rank < 6) matches.push({ rule, rank })
  }
  matches.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank
    if (topLevelFirst) {
      const aNested = a.rule.parent_id !== null ? 1 : 0
      const bNested = b.rule.parent_id !== null ? 1 : 0
      if (aNested !== bNested) return aNested - bNested
    }
    return a.rule.number.localeCompare(b.rule.number)
  })
  return matches
}

/** Index entries matching term (and optionally definition), sorted with shared Index ordering. */
export function rankIndexEntryMatches(
  entries: readonly IndexEntry[],
  query: string,
  options: IndexRankOptions = {},
): IndexEntryMatch[] {
  const q = normalizeQuery(query)
  if (!q) return []
  const matchDefinitions = options.matchDefinitions ?? true
  const rootFirst = options.rootFirst ?? true
  const matches: IndexEntryMatch[] = []
  for (const entry of entries) {
    const ranked = rankIndexEntry(entry, q, matchDefinitions)
    if (!ranked) continue
    const match: IndexEntryMatch = { entry, rank: ranked.rank, match: ranked.match }
    if (ranked.match === 'definition') {
      const snippet = createDefinitionSnippet(entry.definition, q)
      if (snippet) match.snippet = snippet
    }
    matches.push(match)
  }
  matches.sort(compareRankedIndexEntries(rootFirst))
  return matches
}

function rankFields(fields: readonly (string | null | undefined)[], q: string): number {
  let best = 3
  for (const field of fields) {
    if (!field) continue
    const rank = rankMatchLower(field.toLowerCase(), q)
    if (rank < best) best = rank
    if (best === 0) break
  }
  return best
}

function sortNamedMatches<T>(
  matches: T[],
  rank: (match: T) => number,
  name: (match: T) => { label: string; id: string },
): T[] {
  return matches.sort((a, b) => {
    const rankDiff = rank(a) - rank(b)
    if (rankDiff !== 0) return rankDiff
    const nameA = name(a)
    const nameB = name(b)
    return nameA.label.localeCompare(nameB.label) || nameA.id.localeCompare(nameB.id)
  })
}

/** Active Tables matching name or slug, sorted by shared rank then alphabetical label. */
export function rankTableMatches(tables: readonly GameDatum[], query: string): TableMatch[] {
  const q = normalizeQuery(query)
  if (!q) return []
  const matches: TableMatch[] = []
  for (const table of tables) {
    if (table.type !== 'table') continue
    const rank = rankFields([table.name, table.slug], q)
    if (rank < 3) matches.push({ table, rank })
  }
  return sortNamedMatches(
    matches,
    (match) => match.rank,
    (match) => ({ label: match.table.name, id: match.table.id }),
  )
}

function sopSearchFields(sop: GameDatum): string[] {
  const fields = [sop.name]
  const contentTitle = sop.content?.['title']
  if (typeof contentTitle === 'string' && contentTitle.trim()) fields.push(contentTitle)
  fields.push('SOP', 'Sequence of Play')
  return fields
}

/** The active SOP matching title/name or toolbar aliases, if any. */
export function rankSopMatch(sop: GameDatum | null | undefined, query: string): SopMatch | null {
  const q = normalizeQuery(query)
  if (!q || !sop || sop.type !== 'sop') return null
  const rank = rankFields(sopSearchFields(sop), q)
  return rank < 3 ? { sop, rank } : null
}

/** Tool entries matching a display label or searchable name. */
export function rankToolMatches(tools: readonly SearchTool[], query: string): ToolMatch[] {
  const q = normalizeQuery(query)
  if (!q) return []
  const matches: ToolMatch[] = []
  for (const tool of tools) {
    const rank = rankFields([tool.label, ...tool.names], q)
    if (rank < 3) matches.push({ tool, rank })
  }
  return sortNamedMatches(
    matches,
    (match) => match.rank,
    (match) => ({ label: match.tool.label, id: match.tool.id }),
  )
}

function rankPublishedEntryMatches(
  group: SearchPublishedGroup,
  query: string,
): SearchPublishedEntry[] {
  const q = normalizeQuery(query)
  if (!q) return []
  const matches: { entry: SearchPublishedEntry; rank: number }[] = []
  for (const entry of group.entries) {
    const rank = rankFields([entry.label, ...(entry.aliases ?? [])], q)
    if (rank < 3) matches.push({ entry, rank })
  }
  return sortNamedMatches(
    matches,
    (match) => match.rank,
    (match) => ({ label: match.entry.label, id: match.entry.id }),
  ).map((match) => match.entry)
}

/** Shared pagination helper for search groups and Index-tab letter browsing. */
export function paginateItems<T>(
  items: readonly T[],
  options: { expanded?: boolean; limit?: number } = {},
): PaginatedItems<T> {
  const limit = Math.max(0, options.limit ?? SEARCH_RESULT_CAP)
  const visible = options.expanded ? [...items] : items.slice(0, limit)
  return {
    items: visible,
    total: items.length,
    hiddenCount: items.length - visible.length,
  }
}

function toRuleResult(rule: Rule): SearchResult {
  return {
    kind: 'rule',
    id: rule.id,
    label: rule.title ? `${rule.number} ${rule.title}` : rule.number,
    target: { kind: 'rule', ruleId: rule.id, moduleId: rule.module_id },
  }
}

function toTableResult(table: GameDatum): SearchResult {
  return {
    kind: 'table',
    id: table.id,
    label: table.name,
    target: { kind: 'table', tableId: table.id, moduleId: table.module_id },
  }
}

function toSopResult(sop: GameDatum): SearchResult {
  return {
    kind: 'sop',
    id: sop.id,
    label: sop.name,
    target: { kind: 'sop', sopId: sop.id },
  }
}

function toToolResult(tool: SearchTool): SearchResult {
  return {
    kind: 'tool',
    id: tool.id,
    label: tool.label,
    target: tool.target,
  }
}

function toIndexResult(match: IndexEntryMatch): SearchResult {
  const result: SearchResult = {
    kind: 'index',
    id: match.entry.id,
    label: match.entry.term,
    target: { kind: 'index', entryId: match.entry.id, moduleId: match.entry.module_id },
  }
  if (match.snippet) result.snippet = match.snippet
  return result
}

function toPublishedResult(entry: SearchPublishedEntry): SearchResult {
  const result: SearchResult = {
    kind: 'tool-entry',
    id: entry.id,
    label: entry.label,
    target: {
      kind: 'tool-entry',
      toolId: entry.target.toolId,
      entryId: entry.target.entryId,
    },
  }
  if (entry.snippet !== undefined) result.snippet = entry.snippet
  return result
}

function rankActiveIndexEntries(input: SearchInput, query: string): IndexEntryMatch[] {
  if (!input.indexEntries) return []
  return rankIndexEntryMatches(
    input.indexEntries.filter(
      (entry) =>
        containsId(input.activeModuleIds, entry.module_id) &&
        containsId(input.visibleIndexEntryIds, entry.id),
    ),
    query,
  )
}

function rankActiveSop(input: SearchInput, query: string): SopMatch[] {
  if (!input.sop || !containsId(input.activeModuleIds, input.sop.module_id)) return []
  const match = rankSopMatch(input.sop, query)
  return match ? [match] : []
}

/**
 * Built-in result-kind provider registry. Adding a provider descriptor adds
 * ranking, conversion, ordering, expansion, and optional action handling
 * without editing `search()` switches.
 */
export function createBuiltInSearchProviders(
  actions: BuiltInSearchProviderActions = {},
): readonly SearchResultProvider<unknown>[] {
  const tableAction = actions.table
  const sopAction = actions.sop

  const ruleProvider: SearchResultProvider<RuleMatch> = {
    id: 'rule',
    label: SEARCH_KIND_LABELS.rule,
    kind: 'rule',
    order: groupOrder('rule'),
    isAvailable: (input) => input.rules !== undefined,
    rank: (input, query) =>
      input.rules
        ? rankRuleMatches(
            input.rules.filter((rule) => containsId(input.activeModuleIds, rule.module_id)),
            query,
          )
        : [],
    toResult: (match) => toRuleResult(match.rule),
  }

  const indexProvider: SearchResultProvider<IndexEntryMatch> = {
    id: 'index',
    label: SEARCH_KIND_LABELS.index,
    kind: 'index',
    order: groupOrder('index'),
    isAvailable: (input) => input.indexEntries !== undefined,
    rank: (input, query) => rankActiveIndexEntries(input, query),
    toResult: toIndexResult,
  }

  const tableProvider: SearchResultProvider<TableMatch> = {
    id: 'table',
    label: SEARCH_KIND_LABELS.table,
    kind: 'table',
    order: groupOrder('table'),
    isAvailable: (input) => input.tables !== undefined,
    rank: (input, query) =>
      input.tables
        ? rankTableMatches(
            input.tables.filter((table) => containsId(input.activeModuleIds, table.module_id)),
            query,
          )
        : [],
    toResult: (match) => toTableResult(match.table),
    action: tableAction
      ? (target) => target.kind === 'table' && tableAction(target)
      : undefined,
  }

  const sopProvider: SearchResultProvider<SopMatch> = {
    id: 'sop',
    label: SEARCH_KIND_LABELS.sop,
    kind: 'sop',
    order: groupOrder('sop'),
    isAvailable: (input) => input.sop != null,
    rank: (input, query) => rankActiveSop(input, query),
    toResult: (match) => toSopResult(match.sop),
    action: sopAction
      ? (target) => target.kind === 'sop' && sopAction(target)
      : undefined,
  }

  const toolProvider: SearchResultProvider<ToolMatch> = {
    id: 'tool',
    label: SEARCH_KIND_LABELS.tool,
    kind: 'tool',
    order: groupOrder('tool'),
    isAvailable: (input) => input.tools !== undefined,
    rank: (input, query) => (input.tools ? rankToolMatches(input.tools, query) : []),
    toResult: (match) => toToolResult(match.tool),
  }

  const providers: SearchResultProvider<unknown>[] = [
    tableProvider,
    sopProvider,
    toolProvider,
    indexProvider,
    ruleProvider,
  ]
  return providers
}

/** Default built-in result-kind providers with no store-bound actions. */
export const BUILT_IN_SEARCH_PROVIDERS: readonly SearchResultProvider<unknown>[] =
  createBuiltInSearchProviders()

function createPublishedGroupProvider(
  group: SearchPublishedGroup,
): SearchResultProvider<SearchPublishedEntry> {
  return {
    id: group.id,
    label: group.label,
    kind: 'tool-entry',
    order: groupOrder('tool-entry'),
    groupKey: `published:${group.id}`,
    expandByKind: false,
    isAvailable: () => true,
    rank: (_input, query) => rankPublishedEntryMatches(group, query),
    toResult: toPublishedResult,
  }
}

/** Dispatch a target through registered provider actions; true when handled. */
export function performSearchProviderAction(
  providers: readonly SearchResultProvider<unknown>[],
  target: SearchTarget,
): boolean {
  for (const provider of providers) {
    if (provider.action?.(target)) return true
  }
  return false
}

function uniqueGroupKey(baseKey: string, usedKeys: Set<string>): string {
  let key = baseKey
  let suffix = 2
  while (usedKeys.has(key)) {
    key = `${baseKey}#${suffix}`
    suffix += 1
  }
  usedKeys.add(key)
  return key
}

/**
 * Search the active scope and return grouped results ordered by provider
 * metadata. Each group carries its visible results, total matches, and hidden
 * count (zero when expanded). Empty groups are omitted.
 */
export function search(input: SearchInput, options: SearchOptions = {}): SearchGroup[] {
  const q = normalizeQuery(input.query)
  if (!q) return []

  const providersById = new Map<string, SearchResultProvider<unknown>>()
  for (const provider of BUILT_IN_SEARCH_PROVIDERS) {
    providersById.set(provider.id, provider)
  }
  for (const provider of options.providers ?? []) {
    providersById.set(provider.id, provider)
  }
  const providers: SearchResultProvider<unknown>[] = [
    ...providersById.values(),
    ...(input.publishedGroups ?? []).map(createPublishedGroupProvider),
  ]
  const orderedProviders = providers
    .map((provider, index) => ({ provider, index }))
    .sort((a, b) => a.provider.order - b.provider.order || a.index - b.index)
    .map(({ provider }) => provider)

  const groups: SearchGroup[] = []
  const usedKeys = new Set<string>()
  for (const provider of orderedProviders) {
    if (provider.isAvailable && !provider.isAvailable(input)) continue
    const matches = provider.rank(input, q)
    if (matches.length === 0) continue
    const results = matches.map((match) => provider.toResult(match))
    const key = uniqueGroupKey(provider.groupKey ?? provider.kind, usedKeys)
    const expanded =
      ((provider.expandByKind ?? true) &&
        collectionContains(options.expandedKinds, provider.kind)) ||
      collectionContains(options.expandedGroupKeys, key)
    const page = paginateItems(results, { expanded })
    groups.push({
      kind: provider.kind,
      key,
      label: provider.label,
      results: page.items,
      total: page.total,
      hiddenCount: page.hiddenCount,
    })
  }
  return groups
}
