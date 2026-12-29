import type {
  SearchPublishedGroup,
  SearchTarget,
  SearchTool,
} from '@/lib/search'

/**
 * Tool-owned Super Search provider.
 *
 * A tool module owns its search descriptor (label, aliases, availability,
 * optional published groups) and the action for its `tool`/`tool-entry`
 * targets. The overlay composes providers through a registry and never
 * imports or switches on individual tools.
 */
export interface SearchToolProvider {
  /** Stable provider/tool id; used as the tool target's `toolId`. */
  id: string
  /** Display label for the tool result. */
  label: string
  /** All searchable names and aliases for the tool entry. */
  names: readonly string[]
  /** Whether the tool is offered in the current active scope. */
  isAvailable: () => boolean
  /** Optional tool-published groups, only collected while available. */
  publishedGroups?: () => readonly SearchPublishedGroup[]
  /** Run the tool action for a matching `tool`/`tool-entry` target. */
  runAction: (target: SearchTarget) => boolean
}

export interface SearchToolRegistry {
  /** Available tool entries for `SearchInput.tools`, in provider order. */
  toolEntries: () => SearchTool[]
  /** Available published groups for `SearchInput.publishedGroups`. */
  publishedGroups: () => SearchPublishedGroup[]
  /** Dispatch a target action to its owning provider; true when handled. */
  performAction: (target: SearchTarget) => boolean
}

/** Compose tool providers behind one generic Super Search registration seam. */
export function createSearchToolRegistry(
  providers: readonly SearchToolProvider[],
): SearchToolRegistry {
  function availableProviders(): SearchToolProvider[] {
    return providers.filter((provider) => provider.isAvailable())
  }

  return {
    toolEntries: () =>
      availableProviders().map((provider) => ({
        id: provider.id,
        label: provider.label,
        names: provider.names,
        target: { kind: 'tool', toolId: provider.id },
      })),
    publishedGroups: () =>
      availableProviders().flatMap(
        (provider) => provider.publishedGroups?.() ?? [],
      ),
    performAction: (target) => {
      if (target.kind !== 'tool' && target.kind !== 'tool-entry') return false
      const provider = providers.find(
        (candidate) => candidate.id === target.toolId,
      )
      if (!provider || !provider.isAvailable()) return false
      return provider.runAction(target)
    },
  }
}
