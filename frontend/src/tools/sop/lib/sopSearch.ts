import type { GameDatum } from '@/types/domain'
import type { SearchToolProvider } from '@/lib/searchProviders'

export const SOP_TOOL_ID = 'sop'

export interface SopSearchProviderDeps {
  activeSop: () => GameDatum | null | undefined
  toggleSop: () => void
}

/**
 * Sequence of Play's Super Search registration: available while the active
 * scope resolves an SOP and toggles its shared tool surface.
 */
export function createSopSearchProvider(
  deps: SopSearchProviderDeps,
): SearchToolProvider {
  return {
    id: SOP_TOOL_ID,
    label: 'Sequence of Play',
    kind: 'tool',
    order: 1,
    names: ['SOP', 'Sequence of Play'],
    isAvailable: () => deps.activeSop() != null,
    action: (target) => {
      if (target.kind !== 'tool' || target.toolId !== SOP_TOOL_ID) {
        return false
      }
      if (!deps.activeSop()) return false
      deps.toggleSop()
      return true
    },
  }
}
