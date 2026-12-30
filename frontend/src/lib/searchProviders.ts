import {
  BUILT_IN_SEARCH_PROVIDERS,
  performSearchProviderAction,
  type SearchIntent,
  type SearchProviderDescriptor,
  type SearchPublishedGroup,
  type SearchPublishedGroupFilter,
  type SearchResultProvider,
  type SearchTarget,
  type SearchTool,
} from '@/lib/search'

/**
 * Tool-owned Super Search provider.
 *
 * Tool providers share the Super Search provider descriptor shape with
 * built-in result-kind providers (`id`, `label`, `kind`, availability, and
 * optional action). Each tool module owns its searchable names/aliases,
 * optional published groups, and the action for its `tool`/`tool-entry`
 * targets. The overlay composes providers through a registry and never
 * imports or switches on individual tools.
 */
export interface SearchToolProvider extends SearchProviderDescriptor {
  /** Tool providers contribute `tool` entries and optional `tool-entry` groups. */
  kind: 'tool'
  /** Stable tool order metadata; lower values appear earlier. */
  order: number
  /** All searchable names and aliases for the tool entry. */
  names: readonly string[]
  /** Whether the tool is offered in the current active scope. */
  isAvailable: () => boolean
  /** Optional search intents whose published groups the tool contributes. */
  searchIntents?: readonly SearchIntent[]
  /** Optional tool-published groups, only collected while available. */
  publishedGroups?: () => readonly SearchPublishedGroup[]
  /** Run the tool action for a matching `tool`/`tool-entry` target. */
  action: (target: SearchTarget) => boolean
}

/** Unified Super Search provider registry for built-in kinds and tools. */
export interface SearchProviderRegistry {
  /** Result-kind providers passed to `search()` (built-ins plus registrations). */
  providers: readonly SearchResultProvider<unknown>[]
  /**
   * Available tool entries for `SearchInput.tools`, ordered by provider order
   * metadata then input index.
   */
  toolEntries: () => SearchTool[]
  /**
   * Available published groups for `SearchInput.publishedGroups`, in provider
   * input order. Passing an intent restricts groups to available providers that
   * declared that search intent.
   */
  publishedGroups: (filter?: SearchPublishedGroupFilter) => SearchPublishedGroup[]
  /** Search intents declared by available tool providers, deduped in order. */
  availableIntents: () => SearchIntent[]
  /** Dispatch a target action to its owning provider; true when handled. */
  performAction: (target: SearchTarget) => boolean
}

export interface CreateSearchProviderRegistryOptions {
  /** Result-kind providers; defaults to the built-in registry. */
  resultProviders?: readonly SearchResultProvider<unknown>[]
  /** Tool-owned providers composed in provider order. */
  toolProviders?: readonly SearchToolProvider[]
}

/** Compose result-kind and tool providers behind one generic action/dispatch seam. */
export function createSearchProviderRegistry(
  options: CreateSearchProviderRegistryOptions = {},
): SearchProviderRegistry {
  const resultProviders = options.resultProviders ?? BUILT_IN_SEARCH_PROVIDERS
  const toolProviders = options.toolProviders ?? []
  const orderedToolProviders = toolProviders
    .map((provider, index) => ({ provider, index }))
    .sort((a, b) => a.provider.order - b.provider.order || a.index - b.index)
    .map(({ provider }) => provider)

  function performToolAction(target: SearchTarget): boolean {
    if (target.kind !== 'tool' && target.kind !== 'tool-entry') return false
    const provider = orderedToolProviders.find((candidate) => candidate.id === target.toolId)
    if (!provider || !provider.isAvailable()) return false
    return provider.action(target)
  }

  return {
    providers: resultProviders,
    toolEntries: () =>
      orderedToolProviders
        .filter((provider) => provider.isAvailable())
        .map((provider) => ({
          id: provider.id,
          label: provider.label,
          names: provider.names,
          target: { kind: 'tool', toolId: provider.id },
        })),
    publishedGroups: (filter = {}) =>
      toolProviders
        .filter((provider) => provider.isAvailable())
        .filter(
          (provider) =>
            filter.intent === undefined ||
            provider.searchIntents?.includes(filter.intent) === true,
        )
        .flatMap((provider) => provider.publishedGroups?.() ?? []),
    availableIntents: () => {
      const intents = new Set<SearchIntent>()
      for (const provider of orderedToolProviders) {
        if (!provider.isAvailable()) continue
        for (const intent of provider.searchIntents ?? []) intents.add(intent)
      }
      return [...intents]
    },
    performAction: (target) =>
      performSearchProviderAction(resultProviders, target) || performToolAction(target),
  }
}
