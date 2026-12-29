import {
  BUILT_IN_SEARCH_PROVIDERS,
  performSearchProviderAction,
  type SearchProviderDescriptor,
  type SearchPublishedGroup,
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
  /** All searchable names and aliases for the tool entry. */
  names: readonly string[]
  /** Whether the tool is offered in the current active scope. */
  isAvailable: () => boolean
  /** Optional tool-published groups, only collected while available. */
  publishedGroups?: () => readonly SearchPublishedGroup[]
  /** Run the tool action for a matching `tool`/`tool-entry` target. */
  action: (target: SearchTarget) => boolean
}

/** Unified Super Search provider registry for built-in kinds and tools. */
export interface SearchProviderRegistry {
  /** Result-kind providers passed to `search()` (built-ins plus registrations). */
  providers: readonly SearchResultProvider<unknown>[]
  /** Available tool entries for `SearchInput.tools`, in provider order. */
  toolEntries: () => SearchTool[]
  /** Available published groups for `SearchInput.publishedGroups`. */
  publishedGroups: () => SearchPublishedGroup[]
  /** Dispatch a target action to its owning provider; true when handled. */
  performAction: (target: SearchTarget) => boolean
}

export type SearchToolRegistry = Pick<
  SearchProviderRegistry,
  'toolEntries' | 'publishedGroups' | 'performAction'
>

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

  function availableToolProviders(): SearchToolProvider[] {
    return toolProviders.filter((provider) => provider.isAvailable())
  }

  function performToolAction(target: SearchTarget): boolean {
    if (target.kind !== 'tool' && target.kind !== 'tool-entry') return false
    const provider = toolProviders.find((candidate) => candidate.id === target.toolId)
    if (!provider || !provider.isAvailable()) return false
    return provider.action(target)
  }

  return {
    providers: resultProviders,
    toolEntries: () =>
      availableToolProviders().map((provider) => ({
        id: provider.id,
        label: provider.label,
        names: provider.names,
        target: { kind: 'tool', toolId: provider.id },
      })),
    publishedGroups: () =>
      availableToolProviders().flatMap((provider) => provider.publishedGroups?.() ?? []),
    performAction: (target) =>
      performSearchProviderAction(resultProviders, target) || performToolAction(target),
  }
}

/** Compose tool providers only (tool-entry/published-group/action compatibility seam). */
export function createSearchToolRegistry(
  providers: readonly SearchToolProvider[],
): SearchToolRegistry {
  const registry = createSearchProviderRegistry({
    toolProviders: providers,
    resultProviders: [],
  })
  return {
    toolEntries: registry.toolEntries,
    publishedGroups: registry.publishedGroups,
    performAction: registry.performAction,
  }
}
