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

/** Super Search content scopes. */
export type SearchScope = 'all' | 'index' | 'tables-tools' | 'units'

/** Tool-declared search intents (currently only unit-group publishing). */
export type SearchIntent = 'units'

/** Display label for each Super Search scope. */
export const SEARCH_SCOPE_LABELS: Record<SearchScope, string> = {
  all: 'All',
  index: 'Index',
  'tables-tools': 'Tables & Tools',
  units: 'Units',
}

/** Optional filter for tool-published search groups. */
export interface SearchPublishedGroupFilter {
  /** Only groups from available providers declaring this search intent. */
  intent?: SearchIntent
}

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

/** Shared default result cap for each search group. */
export const SEARCH_RESULT_CAP = 10

/** Separate cap for Index-scope letter browsing (not text search). */
export const INDEX_LETTER_BROWSE_CAP = 50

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
  /** Availability predicate for the current search input; omitted means available. */
  isAvailable?: (input: SearchInput) => boolean
  /** Rank matching input rows for the trimmed query. */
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

export interface IndexEntryMatch {
  entry: IndexEntry
  rank: number
}

export interface RuleRankOptions {
  /** Defaults to true. Pickers that order equal ranks purely by number pass false. */
  topLevelFirst?: boolean
}

export interface IndexRankOptions {
  /** Defaults to true. Pickers that order equal ranks by term regardless of nesting pass false. */
  rootFirst?: boolean
}

export interface PaginatedItems<T> {
  items: T[]
  total: number
  hiddenCount: number
}

export interface SearchRankOptions {
  /**
   * Defaults to true. Surfaces that allow single-character prefix/contains
   * matches (the Table picker, Tank unit search, and Terrain Effects Chart)
   * pass false via SINGLE_CHARACTER_PREFIX_RANK_OPTIONS.
   */
  singleCharacterExactOnly?: boolean
}

/** Rank options for pickers and surfaces that allow single-character matches. */
export const SINGLE_CHARACTER_PREFIX_RANK_OPTIONS: SearchRankOptions = {
  singleCharacterExactOnly: false,
}

/** Shared query matcher carrying the lowercase-case-insensitive / uppercase-case-sensitive rule. */
export interface SearchQuery {
  /** Trimmed query text in its original case. */
  readonly text: string
  /** True when the trimmed query contains at least one uppercase letter. */
  readonly caseSensitive: boolean
  /** True when the trimmed query is empty. */
  readonly isEmpty: boolean
  /**
   * Rank a field: 0 exact, 1 prefix, 2 contains, 3 no match. Queries with no
   * uppercase letters match case-insensitively; any uppercase letter matches
   * case-sensitively. Single-character queries match only exactly by default.
   */
  rank(field: string, options?: SearchRankOptions): number
  /** Whether a field contains the query under the shared case rule. */
  contains(field: string): boolean
}

const UPPERCASE_LETTER = /\p{Lu}/u

/**
 * Build the shared matcher for a raw search query. Trimming and case handling
 * live here so every search surface follows one contract.
 */
export function createSearchQuery(query: string): SearchQuery {
  const text = query.trim()
  const caseSensitive = UPPERCASE_LETTER.test(text)
  const isEmpty = text.length === 0
  const needle = caseSensitive ? text : text.toLowerCase()
  const normalize = (field: string): string => (caseSensitive ? field : field.toLowerCase())

  return {
    text,
    caseSensitive,
    isEmpty,
    rank(field, options = {}) {
      if (isEmpty) return 3
      const haystack = normalize(field)
      if (haystack === needle) return 0
      if ((options.singleCharacterExactOnly ?? true) && needle.length === 1) return 3
      if (haystack.startsWith(needle)) return 1
      if (haystack.includes(needle)) return 2
      return 3
    },
    contains(field) {
      if (isEmpty) return false
      return normalize(field).includes(needle)
    },
  }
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

function rankRuleWithMatcher(
  rule: { number: string; title: string | null },
  query: SearchQuery,
): number {
  const numRank = query.rank(rule.number)
  if (numRank < 3) return numRank
  if (!rule.title) return 6
  const titleRank = query.rank(rule.title)
  if (titleRank < 3) return titleRank + 3
  return 6
}

/**
 * Ranks a rule against a search query. Only number and title are searched; body
 * content is never part of the match.
 * Number matches always beat title matches.
 * 0 = number exact, 1 = number prefix, 2 = number contains,
 * 3 = title exact, 4 = title prefix, 5 = title contains, 6 = no match.
 */
export function rankRule(rule: { number: string; title: string | null }, query: string): number {
  return rankRuleWithMatcher(rule, createSearchQuery(query))
}

function rankIndexEntry(entry: IndexEntry, query: SearchQuery): number | null {
  const termRank = query.rank(entry.term)
  return termRank < 3 ? termRank : null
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
 * Rules matching number/title, sorted by shared rank, then (by default) top-level
 * before nested, then number.
 */
export function rankRuleMatches(
  rules: readonly Rule[],
  query: string,
  options: RuleRankOptions = {},
): RuleMatch[] {
  const matcher = createSearchQuery(query)
  if (matcher.isEmpty) return []
  const topLevelFirst = options.topLevelFirst ?? true
  const matches: RuleMatch[] = []
  for (const rule of rules) {
    const rank = rankRuleWithMatcher(rule, matcher)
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

/** Index entries matching term only, sorted with shared Index ordering. */
export function rankIndexEntryMatches(
  entries: readonly IndexEntry[],
  query: string,
  options: IndexRankOptions = {},
): IndexEntryMatch[] {
  const matcher = createSearchQuery(query)
  if (matcher.isEmpty) return []
  const rootFirst = options.rootFirst ?? true
  const matches: IndexEntryMatch[] = []
  for (const entry of entries) {
    const rank = rankIndexEntry(entry, matcher)
    if (rank === null) continue
    matches.push({ entry, rank })
  }
  matches.sort(compareRankedIndexEntries(rootFirst))
  return matches
}

function rankFields(fields: readonly (string | null | undefined)[], query: SearchQuery): number {
  let best = 3
  for (const field of fields) {
    if (!field) continue
    const rank = query.rank(field)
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
  const matcher = createSearchQuery(query)
  if (matcher.isEmpty) return []
  const matches: TableMatch[] = []
  for (const table of tables) {
    if (table.type !== 'table') continue
    const rank = rankFields([table.name, table.slug], matcher)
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
  const matcher = createSearchQuery(query)
  if (matcher.isEmpty || !sop || sop.type !== 'sop') return null
  const rank = rankFields(sopSearchFields(sop), matcher)
  return rank < 3 ? { sop, rank } : null
}

/** Tool entries matching a display label or searchable name. */
export function rankToolMatches(tools: readonly SearchTool[], query: string): ToolMatch[] {
  const matcher = createSearchQuery(query)
  if (matcher.isEmpty) return []
  const matches: ToolMatch[] = []
  for (const tool of tools) {
    const rank = rankFields([tool.label, ...tool.names], matcher)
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
  const matcher = createSearchQuery(query)
  if (matcher.isEmpty) return []
  const matches: { entry: SearchPublishedEntry; rank: number }[] = []
  for (const entry of group.entries) {
    const rank = rankFields([entry.label, ...(entry.aliases ?? [])], matcher)
    if (rank < 3) matches.push({ entry, rank })
  }
  return sortNamedMatches(
    matches,
    (match) => match.rank,
    (match) => ({ label: match.entry.label, id: match.entry.id }),
  ).map((match) => match.entry)
}

/** First display letter for Index letter browsing (trimmed, uppercase; '' when blank). */
export function indexEntryLetter(entry: IndexEntry): string {
  return entry.term.trim().charAt(0).toUpperCase()
}

function compareIndexBrowseEntries(a: IndexEntry, b: IndexEntry): number {
  return (
    a.term.trim().localeCompare(b.term.trim()) ||
    a.module_id.localeCompare(b.module_id) ||
    a.id.localeCompare(b.id)
  )
}

export interface IndexBrowseOptions {
  /** Only entries from these Modules are eligible; omitted means all. */
  activeModuleIds?: IdCollection
  /** Only entries in this visible-entry projection are eligible; omitted means all. */
  visibleIndexEntryIds?: IdCollection
}

/**
 * Visible top-level active Index entries for letter browsing, sorted
 * deterministically by trimmed term, Module id, and entry id.
 */
export function visibleRootIndexEntries(
  entries: readonly IndexEntry[],
  options: IndexBrowseOptions = {},
): IndexEntry[] {
  return entries
    .filter(
      (entry) =>
        entry.parent_id === null &&
        containsId(options.activeModuleIds, entry.module_id) &&
        containsId(options.visibleIndexEntryIds, entry.id),
    )
    .sort(compareIndexBrowseEntries)
}

/** Sorted unique first letters for visible top-level Index entries. */
export function indexBrowseLetters(entries: readonly IndexEntry[]): string[] {
  const letters = new Set<string>()
  for (const entry of entries) {
    const letter = indexEntryLetter(entry)
    if (letter) letters.add(letter)
  }
  return [...letters].sort()
}

/** Top-level Index entries whose trimmed term starts with the letter. */
export function indexEntriesForLetter(
  entries: readonly IndexEntry[],
  letter: string,
): IndexEntry[] {
  const target = letter.trim().toUpperCase()
  if (!target) return []
  return entries.filter((entry) => indexEntryLetter(entry) === target)
}

/** Shared pagination helper for search groups and Index letter browsing. */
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
  return {
    kind: 'index',
    id: match.entry.id,
    label: match.entry.term,
    target: { kind: 'index', entryId: match.entry.id, moduleId: match.entry.module_id },
  }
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
  const matcher = createSearchQuery(input.query)
  if (matcher.isEmpty) return []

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
    const matches = provider.rank(input, matcher.text)
    if (matches.length === 0) continue
    const results = matches.map((match) => provider.toResult(match))
    const key = uniqueGroupKey(provider.groupKey ?? provider.kind, usedKeys)
    const expanded = collectionContains(options.expandedGroupKeys, key)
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
