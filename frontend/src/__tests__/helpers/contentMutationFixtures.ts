import { closeIdb, idbPut } from '@/lib/idb'
import { useContentStore } from '@/stores/content'
import { useReaderContextStore } from '@/stores/readerContext'
import { useSystemStore } from '@/stores/system'
import type {
  IndexEntry,
  Module,
  ModulePermissions,
  Rule,
  System,
} from '@/types/domain'

/**
 * Shared seeds for specs that observe a writer through the mutation seam: the
 * saved Draft copy lives in IndexedDB and is loaded through the store, so the
 * spec never writes a per-Module content map itself.
 */

export function makePermissions(overrides: Partial<ModulePermissions> = {}): ModulePermissions {
  return {
    'module.update': false,
    'module.delete': false,
    'content.view_draft': false,
    'content.view_released': false,
    'content.edit': false,
    'content.proofread': false,
    'version.publish': false,
    'version.amend_latest': false,
    'subscription.manage': false,
    ...overrides,
  }
}

export function makeSystem(id = 'sys1'): System {
  return {
    id,
    slug: id,
    name: `System ${id}`,
    description: null,
    config: {
      global_rule_numbers: true,
      sort_rules_by: 'number',
      toc_depth: 3,
      proofread_threshold: 3,
      cover_image: null,
    },
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

export function makeModule(id = 'mod1'): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name: `Module ${id}`,
    description: null,
    config: null,
    is_core: true,
    sort_order: 0,
    draft_revision: 0,
    permissions: makePermissions({
      'content.view_draft': true,
      'content.view_released': true,
      'content.edit': true,
    }),
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

export function makeRule(id: string, overrides: Partial<Rule> = {}): Rule {
  return {
    id,
    module_id: 'mod1',
    parent_id: null,
    number: `1.${id}`,
    title: `Rule ${id}`,
    content: `old ${id}`,
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

export function makeIndexEntry(
  id: string,
  term: string,
  overrides: Partial<IndexEntry> = {},
): IndexEntry {
  return {
    id,
    module_id: 'mod1',
    parent_id: null,
    term,
    definition: 'A definition.',
    notes: null,
    relations: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

export async function resetIndexedDb(): Promise<void> {
  await closeIdb()
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('olgur-offline')
    request.onsuccess = () => resolve()
    request.onerror = () => resolve()
    request.onblocked = () => resolve()
  })
}

export function seedSystem(): void {
  const systemStore = useSystemStore()
  systemStore.currentSystem = makeSystem()
  systemStore.modulesBySystem['sys1'] = [makeModule()]
}

/** Choose the displayed content source through the saved device choice. */
export function selectSource(mode: 'draft' | 'release'): void {
  useReaderContextStore().setSourceMode('sys1', mode)
  useContentStore().initializeSourceMode()
}

interface SeedDraft {
  rules: Rule[]
  index?: IndexEntry[]
}

export async function seedDraft({ rules, index = [] }: SeedDraft): Promise<void> {
  await idbPut('draftContent', 'sys1:mod1:rules', { items: rules, cachedAt: 1 })
  await idbPut('draftContent', 'sys1:mod1:index', { items: index, cachedAt: 1 })
  await idbPut('draftContent', 'sys1:mod1:game-data', { items: [], cachedAt: 1 })
}
