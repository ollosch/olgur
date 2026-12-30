import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useApi: vi.fn(() => contentSource.api()) }
})

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>()
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { ...actual, request: contentSource.request }
})

vi.mock('@/stores/cacheStore', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useCacheStore: vi.fn(() => contentSource.cacheStore()) }
})

import { useContentStore } from '@/stores/content'
import { useSystemStore } from '@/stores/system'
import { useMembershipStore } from '@/stores/membership'
import { useReaderContextStore } from '@/stores/readerContext'
import { useOnline } from '@/composables/useOnline'
import {
  contentSource,
  makeGameDatum,
  makeIndexEntry,
  makeMembership,
  makeRule,
} from './helpers/fakeContentSource'
import type { SeedModuleOptions } from './helpers/fakeContentSource'
import type {
  GameDatum,
  IndexEntry,
  ModulePermissions,
  Rule,
  SystemConfig,
} from '@/types/domain'
import { makeFormationRoster } from './helpers/formationFixtures'

type ContentStore = ReturnType<typeof useContentStore>

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function seedModules(
  modules: SeedModuleOptions[],
  config?: Partial<SystemConfig>,
): Promise<void> {
  await contentSource.seedSystem({ modules, config })
}

function select(moduleId: string | null): void {
  useMembershipStore().membershipsBySystem['sys1'] = makeMembership('sys1', {
    selected_module_id: moduleId,
  })
}

function displaySource(mode: 'draft' | 'release'): void {
  useReaderContextStore().setSourceMode('sys1', mode)
  useContentStore().initializeSourceMode()
}

/** Seed saved Draft content and load it through the public fetch path. */
async function loadDraftKind(
  store: ContentStore,
  moduleId: string,
  kind: 'rules' | 'index',
  items: Rule[] | IndexEntry[],
): Promise<void> {
  contentSource.seedSavedCopy({ source: 'draft', kind, moduleId, items })
  await (kind === 'rules'
    ? store.fetchRules('sys1', moduleId)
    : store.fetchIndexEntries('sys1', moduleId))
}

async function loadRules(store: ContentStore, moduleId: string, rules: Rule[]): Promise<void> {
  await loadDraftKind(store, moduleId, 'rules', rules)
}

async function loadIndex(
  store: ContentStore,
  moduleId: string,
  entries: IndexEntry[],
): Promise<void> {
  await loadDraftKind(store, moduleId, 'index', entries)
}

async function loadGameData(
  store: ContentStore,
  moduleId: string,
  items: GameDatum[],
): Promise<void> {
  contentSource.seedSavedCopy({ source: 'draft', kind: 'game-data', moduleId, items })
  await store.fetchGameData('sys1', moduleId)
}

function emptyIndexEntry(id: string, overrides: Partial<IndexEntry> = {}): IndexEntry {
  return makeIndexEntry(id, {
    definition: '',
    notes: null,
    relations: null,
    ...overrides,
  })
}

// ─────────────────────────────────────────────────────────────────────────────

describe('useContentStore', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
  })

  // ── Rule tree projections ───────────────────────────────────────────────────

  describe('Rule tree projections', () => {
    it('projects childrenMap, ruleDepths, and flattenedRulesByModule from loaded rules', async () => {
      await seedModules([{ id: 'mod1', permissions: { 'content.view_draft': true } }])
      const contentStore = useContentStore()
      await loadRules(contentStore, 'mod1', [
        makeRule('r1', { module_id: 'mod1', parent_id: null, sort_order: 1 }),
        makeRule('r1a', { module_id: 'mod1', parent_id: 'r1', sort_order: 1 }),
        makeRule('r2', { module_id: 'mod1', parent_id: null, sort_order: 2 }),
      ])

      expect(contentStore.childrenMap.get(null)?.map((r) => r.id)).toEqual(['r1', 'r2'])
      expect(contentStore.childrenMap.get('r1')?.map((r) => r.id)).toEqual(['r1a'])
      expect(contentStore.ruleDepths.get('r1a')).toBe(1)
      expect(contentStore.flattenedRulesByModule.get('mod1')?.map((r) => r.id)).toEqual([
        'r1',
        'r1a',
        'r2',
      ])
    })

    it('returns empty tree maps when a Module has no rules', async () => {
      await seedModules([{ id: 'mod1', permissions: { 'content.view_draft': true } }])
      const contentStore = useContentStore()
      await loadRules(contentStore, 'mod1', [])

      expect(contentStore.childrenMap.size).toBe(0)
      expect(contentStore.ruleDepths.size).toBe(0)
      expect(contentStore.flattenedRulesByModule.get('mod1')).toEqual([])
    })
  })

  // ── Rule content line breaks ────────────────────────────────────────────────

  describe('Rule content line breaks', () => {
    it('loads canonical Markdown newlines from Draft Rules as newlines', async () => {
      await seedModules([{ id: 'mod1', permissions: { 'content.view_draft': true } }])
      const contentStore = useContentStore()
      await loadRules(contentStore, 'mod1', [
        makeRule('r1', { module_id: 'mod1', content: 'line1\nline2' }),
      ])

      expect(contentStore.rulesById.get('r1')?.content).toBe('line1\nline2')
    })

    it('leaves legacy <br> text literal when loading Draft Rules', async () => {
      await seedModules([{ id: 'mod1', permissions: { 'content.view_draft': true } }])
      const contentStore = useContentStore()
      await loadRules(contentStore, 'mod1', [
        makeRule('r1', { module_id: 'mod1', content: 'line1<br>line2' }),
      ])

      expect(contentStore.rulesById.get('r1')?.content).toBe('line1<br>line2')
    })
  })

  // ── visibleIndexEntryIds ────────────────────────────────────────────────────

  describe('visibleIndexEntryIds', () => {
    async function loadEntries(entries: IndexEntry[], rules: Rule[] = []): Promise<ContentStore> {
      await seedModules([{ id: 'mod1', permissions: { 'content.view_draft': true } }])
      const contentStore = useContentStore()
      await loadRules(contentStore, 'mod1', rules)
      await loadIndex(contentStore, 'mod1', entries)
      return contentStore
    }

    it('hides an entry that has no definition, notes, rule_refs, or see_also', async () => {
      const contentStore = await loadEntries([emptyIndexEntry('e1')])

      expect(contentStore.visibleIndexEntryIds.has('e1')).toBe(false)
    })

    it('hides an entry whose definition, notes, and relations are whitespace-only', async () => {
      const contentStore = await loadEntries([
        emptyIndexEntry('e1', {
          definition: ' \n\t ',
          notes: '   ',
          relations: { rule_refs: [' ', '\t'], see_also: ['\n  '] },
        }),
      ])

      expect(contentStore.visibleIndexEntryIds.has('e1')).toBe(false)
    })

    it('shows an entry that has a non-empty definition', async () => {
      const contentStore = await loadEntries([
        emptyIndexEntry('e1', { definition: 'A term that means something.' }),
      ])

      expect(contentStore.visibleIndexEntryIds.has('e1')).toBe(true)
    })

    it('shows an entry that has notes', async () => {
      const contentStore = await loadEntries([
        emptyIndexEntry('e1', { notes: 'See also the errata.' }),
      ])

      expect(contentStore.visibleIndexEntryIds.has('e1')).toBe(true)
    })

    it('shows an entry whose rule_refs include an active rule number', async () => {
      const contentStore = await loadEntries(
        [emptyIndexEntry('e1', { relations: { rule_refs: ['1.2'], see_also: [] } })],
        [makeRule('r1', { module_id: 'mod1', number: '1.2' })],
      )

      expect(contentStore.visibleIndexEntryIds.has('e1')).toBe(true)
    })

    it('keeps an entry visible when its only content is broken Rule references', async () => {
      const contentStore = await loadEntries([
        emptyIndexEntry('e1', { relations: { rule_refs: ['9.9'], see_also: [] } }),
      ])

      expect(contentStore.visibleIndexEntryIds.has('e1')).toBe(true)
    })

    it('keeps a parent entry visible when at least one of its children is visible', async () => {
      const contentStore = await loadEntries([
        emptyIndexEntry('parent'),
        emptyIndexEntry('child', { parent_id: 'parent', definition: 'Child has content.' }),
      ])

      expect(contentStore.visibleIndexEntryIds.has('parent')).toBe(true)
      expect(contentStore.visibleIndexEntryIds.has('child')).toBe(true)
    })

    it('hides a parent entry when all its descendants are also empty', async () => {
      const contentStore = await loadEntries([
        emptyIndexEntry('parent'),
        emptyIndexEntry('child', { parent_id: 'parent' }),
      ])

      expect(contentStore.visibleIndexEntryIds.has('parent')).toBe(false)
      expect(contentStore.visibleIndexEntryIds.has('child')).toBe(false)
    })

    it('cascades visibility through whitespace-only parents to a real descendant', async () => {
      const contentStore = await loadEntries([
        emptyIndexEntry('parent', { definition: '  ' }),
        emptyIndexEntry('hidden-branch', { parent_id: 'parent', definition: '\t' }),
        emptyIndexEntry('child', { parent_id: 'parent', definition: '  ' }),
        emptyIndexEntry('grandchild', {
          parent_id: 'hidden-branch',
          definition: 'Real content.',
        }),
      ])

      expect([...contentStore.visibleIndexEntryIds].sort()).toEqual([
        'grandchild',
        'hidden-branch',
        'parent',
      ])
      expect(contentStore.visibleIndexEntryIds.has('child')).toBe(false)
    })
  })

  // ── Rule-reference wiring ───────────────────────────────────────────────────

  describe('Rule-reference wiring', () => {
    it('surfaces the resolver result for a single reference, a range, and validation', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
        { id: 'exp', isCore: false, sortOrder: 1, permissions: { 'content.view_draft': true } },
      ])
      select('core')
      const contentStore = useContentStore()
      await loadRules(contentStore, 'core', [
        makeRule('rCore', { module_id: 'core', number: '1.1' }),
      ])
      await loadRules(contentStore, 'exp', [
        makeRule('rExp1', { module_id: 'exp', number: 'E.1' }),
        makeRule('rExp2', { module_id: 'exp', number: 'E.2' }),
      ])

      // The lookup covers every loaded Module, not only the active set.
      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
      expect(contentStore.resolveRuleReference('E.1', { moduleSlug: 'exp' })?.id).toBe('rExp1')
      expect(contentStore.ruleReferenceState('E.1', { moduleSlug: 'exp' })).toBe('inactive')
      const range = contentStore.resolveRuleRange('E.1-E.2', { moduleSlug: 'exp' })
      expect(range?.from.id).toBe('rExp1')
      expect(range?.to.id).toBe('rExp2')
      expect(contentStore.ruleReferenceState('E.1', { moduleId: 'exp' })).toBe('inactive')

      // A target rendering disables is not navigable and is unavailable.
      expect(contentStore.resolveRuleRange('E.1-E.9', { moduleSlug: 'exp' })).toBeNull()
      expect(contentStore.ruleReferenceState('E.1-E.9', { moduleId: 'exp' })).toBe('unavailable')

      // Reversed ranges are unavailable, not navigable, and make no unordered slice.
      expect(contentStore.ruleReferenceState('E.2-E.1', { moduleSlug: 'exp' })).toBe('unavailable')
      expect(contentStore.resolveRuleRange('E.2-E.1', { moduleSlug: 'exp' })).toBeNull()
      expect(contentStore.ruleReferenceState('E.2-E.1', { moduleId: 'exp' })).toBe('unavailable')
      expect(contentStore.resolveRuleReference('e.1', { moduleSlug: 'exp' })?.id).toBe('rExp1')
    })

    it('reports a manifest load failure through the resolver', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
      ])
      useSystemStore().currentSystem!.config!.global_rule_numbers = false
      select('core')
      contentSource.failManifest()

      await useContentStore().fetchManifest('sys1')

      expect(useContentStore().hasContentLoadFailures).toBe(true)
      expect(useContentStore().ruleReferenceState('1.1', { moduleId: 'core' })).toBe('error')
    })

    it('reports a rules load failure through the resolver', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
        { id: 'exp', isCore: false, sortOrder: 1, permissions: { 'content.view_draft': true } },
      ])
      useSystemStore().currentSystem!.config!.global_rule_numbers = false
      select('core')
      contentSource.failDraft('exp', 'rules')

      await useContentStore().fetchRules('sys1', 'exp')

      expect(useContentStore().hasContentLoadFailures).toBe(true)
      expect(useContentStore().ruleReferenceState('E.1', { moduleId: 'exp' })).toBe('error')
      expect(useContentStore().ruleReferenceState('9.9', { moduleId: 'exp' })).toBe('error')
    })
  })

  // ── activeModules / singularModule / allIndexEntries (composition) ──────────

  describe('coreModule', () => {
    it('does not fall back to the first module when no core is flagged', async () => {
      await seedModules([
        { id: 'm1', isCore: false, sortOrder: 0 },
        { id: 'm2', isCore: false, sortOrder: 1 },
      ])

      expect(useContentStore().coreModule).toBeUndefined()
      expect(useContentStore().activeModules).toEqual([])
    })
  })

  describe('activeModules', () => {
    it('with no selection includes only the core module', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0 },
        { id: 'm2', isCore: false, sortOrder: 5 },
        { id: 'm1', isCore: false, sortOrder: 1 },
      ])

      expect(useContentStore().activeModules.map((m) => m.id)).toEqual(['core'])
    })

    it('with a selection includes core and the selected module only', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0 },
        { id: 'm1', isCore: false, sortOrder: 1 },
        { id: 'm2', isCore: false, sortOrder: 2 },
      ])
      select('m2')

      expect(useContentStore().activeModules.map((m) => m.id)).toEqual(['core', 'm2'])
    })

    it('keeps every readable module loadable while only core is active', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
        { id: 'm2', isCore: false, sortOrder: 5, permissions: { 'content.view_draft': true } },
        { id: 'm1', isCore: false, sortOrder: 1, permissions: { 'content.view_draft': true } },
      ])

      expect(useContentStore().activeModules.map((m) => m.id)).toEqual(['core'])
      expect(useContentStore().readableModules.map((m) => m.id)).toEqual(['core', 'm1', 'm2'])
    })

    it('yields only core when the selection points at core', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0 },
        { id: 'm1', isCore: false, sortOrder: 1 },
      ])
      select('core')

      expect(useContentStore().activeModules.map((m) => m.id)).toEqual(['core'])
    })
  })

  describe('loaded-module navigation', () => {
    it('resolves an inactive rule by id and includes its children and ranges', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
        { id: 'exp', isCore: false, sortOrder: 1, permissions: { 'content.view_draft': true } },
      ])
      select('core')
      useSystemStore().currentSystem!.config!.global_rule_numbers = false
      const contentStore = useContentStore()

      const parent = makeRule('exp-parent', {
        module_id: 'exp',
        number: 'E.1',
        sort_order: 1,
      })
      const child = makeRule('exp-child', {
        module_id: 'exp',
        parent_id: 'exp-parent',
        number: 'E.1.1',
        sort_order: 0,
      })
      await loadRules(contentStore, 'core', [])
      await loadRules(contentStore, 'exp', [parent, child])

      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
      expect(contentStore.rulesById.get('exp-parent')).toEqual(parent)
      expect(contentStore.rulesById.has('exp-child')).toBe(true)
      expect(contentStore.childrenMap.get('exp-parent')?.map((r) => r.id)).toEqual(['exp-child'])
      expect(contentStore.flattenedRulesByModule.get('exp')?.map((r) => r.id)).toEqual([
        'exp-parent',
        'exp-child',
      ])
    })
  })

  describe('singularModule', () => {
    it('defaults to the core module when nothing is selected', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0 },
        { id: 'm1', isCore: false, sortOrder: 1 },
      ])

      expect(useContentStore().singularModule?.id).toBe('core')
    })

    it('returns the selected module when set', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0 },
        { id: 'm1', isCore: false, sortOrder: 1 },
      ])
      select('m1')

      expect(useContentStore().singularModule?.id).toBe('m1')
    })
  })

  describe('activeSop', () => {
    async function seedSopModules(): Promise<void> {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
        { id: 'm1', isCore: false, sortOrder: 1, permissions: { 'content.view_draft': true } },
      ])
    }

    it('is null when neither the selected module nor core has a SOP', async () => {
      await seedSopModules()
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        makeGameDatum('table-1', { module_id: 'core', type: 'table' }),
      ])

      expect(contentStore.activeSop).toBeNull()
    })

    it('prefers the selected module SOP over the core SOP', async () => {
      await seedSopModules()
      select('m1')
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        makeGameDatum('core-sop', { module_id: 'core', type: 'sop', name: 'Core SOP' }),
      ])
      await loadGameData(contentStore, 'm1', [
        makeGameDatum('m1-sop', { module_id: 'm1', type: 'sop', name: 'Module SOP' }),
      ])

      expect(contentStore.activeSop?.id).toBe('m1-sop')
    })

    it('falls back to the core SOP when the selected module has none', async () => {
      await seedSopModules()
      select('m1')
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        makeGameDatum('core-sop', { module_id: 'core', type: 'sop', name: 'Core SOP' }),
      ])
      await loadGameData(contentStore, 'm1', [])

      expect(contentStore.activeSop?.id).toBe('core-sop')
    })

    it('uses the core SOP when no module is selected', async () => {
      await seedSopModules()
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        makeGameDatum('core-sop', { module_id: 'core', type: 'sop', name: 'Core SOP' }),
      ])
      await loadGameData(contentStore, 'm1', [
        makeGameDatum('m1-sop', { module_id: 'm1', type: 'sop', name: 'Module SOP' }),
      ])

      expect(contentStore.activeSop?.id).toBe('core-sop')
    })
  })

  describe('activeFormationRoster', () => {
    async function seedFormationModules(): Promise<void> {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
        { id: 'm1', isCore: false, sortOrder: 1, permissions: { 'content.view_draft': true } },
      ])
    }

    function formationDatum(id: string, moduleId: string, name: string): GameDatum {
      const roster = makeFormationRoster()
      return makeGameDatum(id, {
        module_id: moduleId,
        type: 'formation',
        slug: `formation-${id}`,
        name,
        content: { ...roster, name } as unknown as Record<string, unknown>,
      })
    }

    it('is null when neither the selected module nor core has a formation roster', async () => {
      await seedFormationModules()
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        makeGameDatum('table-1', { module_id: 'core', type: 'table' }),
      ])

      expect(contentStore.activeFormationRoster).toBeNull()
    })

    it('prefers the selected module roster over the core roster', async () => {
      await seedFormationModules()
      select('m1')
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        formationDatum('core-formation', 'core', 'Core Roster'),
      ])
      await loadGameData(contentStore, 'm1', [
        formationDatum('m1-formation', 'm1', 'Selected Roster'),
      ])

      expect(contentStore.activeFormationRoster?.moduleId).toBe('m1')
      expect(contentStore.activeFormationRoster?.datum.id).toBe('m1-formation')
      expect(contentStore.activeFormationRoster?.roster.name).toBe('Selected Roster')
    })

    it('falls back to the core roster when the selected module has none', async () => {
      await seedFormationModules()
      select('m1')
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        formationDatum('core-formation', 'core', 'Core Roster'),
      ])
      await loadGameData(contentStore, 'm1', [])

      expect(contentStore.activeFormationRoster?.moduleId).toBe('m1')
      expect(contentStore.activeFormationRoster?.datum.id).toBe('core-formation')
      expect(contentStore.activeFormationRoster?.datum.module_id).toBe('core')
      expect(contentStore.activeFormationRoster?.roster.name).toBe('Core Roster')
    })

    it('uses the core roster when no module is selected', async () => {
      await seedFormationModules()
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        formationDatum('core-formation', 'core', 'Core Roster'),
      ])
      await loadGameData(contentStore, 'm1', [
        formationDatum('m1-formation', 'm1', 'Selected Roster'),
      ])

      expect(contentStore.activeFormationRoster?.datum.id).toBe('core-formation')
    })

    it('is null when the active formation content is malformed', async () => {
      await seedFormationModules()
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        makeGameDatum('bad-formation', {
          module_id: 'core',
          type: 'formation',
          content: { id: 'arracourt' },
        }),
      ])

      expect(contentStore.activeFormationRoster).toBeNull()
    })

    it('is null when the active module has multiple formation rows', async () => {
      await seedFormationModules()
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        formationDatum('core-formation-a', 'core', 'Core Roster A'),
        formationDatum('core-formation-b', 'core', 'Core Roster B'),
      ])

      expect(contentStore.activeFormationRoster).toBeNull()
    })

    it('does not resolve a selected module with multiple formation rows and falls back to core', async () => {
      await seedFormationModules()
      select('m1')
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        formationDatum('core-formation', 'core', 'Core Roster'),
      ])
      await loadGameData(contentStore, 'm1', [
        formationDatum('m1-formation-a', 'm1', 'Selected Roster A'),
        formationDatum('m1-formation-b', 'm1', 'Selected Roster B'),
      ])

      expect(contentStore.activeFormationRoster?.moduleId).toBe('m1')
      expect(contentStore.activeFormationRoster?.datum.id).toBe('core-formation')
      expect(contentStore.activeFormationRoster?.roster.name).toBe('Core Roster')
    })

    it('scopes a core-fallback roster state to each selected module', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
        { id: 'm1', isCore: false, sortOrder: 1, permissions: { 'content.view_draft': true } },
        { id: 'm2', isCore: false, sortOrder: 2, permissions: { 'content.view_draft': true } },
      ])
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        formationDatum('core-formation', 'core', 'Core Roster'),
      ])

      select('m1')
      expect(contentStore.activeFormationRoster?.moduleId).toBe('m1')
      expect(contentStore.activeFormationRoster?.datum.module_id).toBe('core')

      select('m2')
      expect(contentStore.activeFormationRoster?.moduleId).toBe('m2')
      expect(contentStore.activeFormationRoster?.datum.module_id).toBe('core')
    })
  })

  describe('activeVehicles and activeOrdnance', () => {
    async function seedVehicleModules(): Promise<void> {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
        { id: 'm1', isCore: false, sortOrder: 1, permissions: { 'content.view_draft': true } },
        { id: 'm2', isCore: false, sortOrder: 2, permissions: { 'content.view_draft': true } },
      ])
    }

    it('projects only vehicles and ordnance from the active modules', async () => {
      await seedVehicleModules()
      select('m1')
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        makeGameDatum('core-vehicle', {
          module_id: 'core',
          type: 'vehicle',
          slug: 'panther',
          name: 'Panther',
        }),
        makeGameDatum('core-ordnance', {
          module_id: 'core',
          type: 'ordnance',
          slug: '88l',
          name: '88mm Gun',
        }),
        makeGameDatum('core-table', { module_id: 'core', type: 'table', slug: 'ift' }),
      ])
      await loadGameData(contentStore, 'm1', [
        makeGameDatum('m1-vehicle', {
          module_id: 'm1',
          type: 'vehicle',
          slug: 't34',
          name: 'T-34',
        }),
        makeGameDatum('m1-sop', { module_id: 'm1', type: 'sop', slug: 'asop' }),
      ])
      await loadGameData(contentStore, 'm2', [
        makeGameDatum('m2-vehicle', {
          module_id: 'm2',
          type: 'vehicle',
          slug: 'sherman',
          name: 'Sherman',
        }),
        makeGameDatum('m2-ordnance', {
          module_id: 'm2',
          type: 'ordnance',
          slug: 'atr',
          name: 'ATR',
        }),
      ])

      expect(contentStore.activeVehicles.map((datum) => datum.slug)).toEqual(['panther', 't34'])
      expect(contentStore.activeOrdnance.map((datum) => datum.slug)).toEqual(['88l'])
      expect(contentStore.hasTankData).toBe(true)
    })

    it('dedupes by slug with the selected module overriding core', async () => {
      await seedVehicleModules()
      select('m1')
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        makeGameDatum('core-panther', {
          module_id: 'core',
          type: 'vehicle',
          slug: 'panther',
          name: 'Core Panther',
        }),
        makeGameDatum('core-88', {
          module_id: 'core',
          type: 'ordnance',
          slug: '88l',
          name: 'Core 88',
        }),
      ])
      await loadGameData(contentStore, 'm1', [
        makeGameDatum('m1-panther', {
          module_id: 'm1',
          type: 'vehicle',
          slug: 'panther',
          name: 'Selected Panther',
        }),
        makeGameDatum('m1-88', {
          module_id: 'm1',
          type: 'ordnance',
          slug: '88l',
          name: 'Selected 88',
        }),
      ])

      expect(contentStore.activeVehicles).toHaveLength(1)
      expect(contentStore.activeVehicles[0]?.id).toBe('m1-panther')
      expect(contentStore.activeOrdnance).toHaveLength(1)
      expect(contentStore.activeOrdnance[0]?.id).toBe('m1-88')
    })

    it('uses core units when no module is selected', async () => {
      await seedVehicleModules()
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        makeGameDatum('core-vehicle', {
          module_id: 'core',
          type: 'vehicle',
          slug: 'panther',
        }),
      ])
      await loadGameData(contentStore, 'm1', [
        makeGameDatum('m1-vehicle', {
          module_id: 'm1',
          type: 'vehicle',
          slug: 't34',
        }),
      ])

      expect(contentStore.activeVehicles.map((datum) => datum.slug)).toEqual(['panther'])
      expect(contentStore.activeOrdnance).toEqual([])
      expect(contentStore.hasTankData).toBe(true)
    })

    it('reports hasTankData false when no vehicle or ordnance data is active', async () => {
      await seedVehicleModules()
      const contentStore = useContentStore()
      await loadGameData(contentStore, 'core', [
        makeGameDatum('core-table', { module_id: 'core', type: 'table', slug: 'ift' }),
      ])
      expect(contentStore.activeVehicles).toEqual([])
      expect(contentStore.activeOrdnance).toEqual([])
      expect(contentStore.hasTankData).toBe(false)
    })
  })

  describe('flatRootRules', () => {
    it('merges roots across the active modules in module order, then rule sort_order', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
        { id: 'm2', isCore: false, sortOrder: 5, permissions: { 'content.view_draft': true } },
        { id: 'm1', isCore: false, sortOrder: 1, permissions: { 'content.view_draft': true } },
      ])
      select('m1')
      const contentStore = useContentStore()

      await loadRules(contentStore, 'core', [
        makeRule('c2', { module_id: 'core', sort_order: 2 }),
        makeRule('c1', { module_id: 'core', sort_order: 1 }),
        makeRule('c1-child', { module_id: 'core', parent_id: 'c1' }),
      ])
      await loadRules(contentStore, 'm1', [makeRule('m1a', { module_id: 'm1' })])
      await loadRules(contentStore, 'm2', [makeRule('m2a', { module_id: 'm2' })])

      expect(contentStore.flatRootRules.map((r) => r.id)).toEqual(['c1', 'c2', 'm1a'])
    })

    it('reads a Module root list from the shared rule tree, independent of selection', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
        { id: 'm1', isCore: false, sortOrder: 1, permissions: { 'content.view_draft': true } },
      ])
      const contentStore = useContentStore()

      await loadRules(contentStore, 'core', [
        makeRule('c2', { module_id: 'core', sort_order: 2, number: '1.2' }),
        makeRule('c1', { module_id: 'core', sort_order: 1, number: '1.1' }),
        makeRule('c1-child', { module_id: 'core', parent_id: 'c1' }),
      ])
      await loadRules(contentStore, 'm1', [makeRule('m1a', { module_id: 'm1' })])

      expect(contentStore.rootRulesFor('core').map((r) => r.number)).toEqual(['1.1', '1.2'])
      expect(contentStore.rootRulesFor('m1').map((r) => r.id)).toEqual(['m1a'])
      expect(contentStore.rootRulesFor('missing')).toEqual([])
    })
  })

  describe('globalRuleNumbers', () => {
    it('reflects the system config', async () => {
      await seedModules([{ id: 'core', isCore: true, sortOrder: 0 }])
      expect(useContentStore().globalRuleNumbers).toBe(true)

      useSystemStore().currentSystem!.config!.global_rule_numbers = false
      expect(useContentStore().globalRuleNumbers).toBe(false)
    })
  })

  describe('allIndexEntries', () => {
    it('includes the core module plus the singular module, deduped by id', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
        { id: 'm1', isCore: false, sortOrder: 1, permissions: { 'content.view_draft': true } },
      ])
      const contentStore = useContentStore()
      await loadIndex(contentStore, 'core', [makeIndexEntry('e-core', { module_id: 'core' })])
      await loadIndex(contentStore, 'm1', [makeIndexEntry('e-m1', { module_id: 'm1' })])

      expect(contentStore.allIndexEntries.map((e) => e.id)).toEqual(['e-core'])

      select('m1')
      expect(contentStore.allIndexEntries.map((e) => e.id)).toEqual(['e-core', 'e-m1'])
    })

    it('does not duplicate the core module when it is also the singular module', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
        { id: 'm1', isCore: false, sortOrder: 1 },
      ])
      const contentStore = useContentStore()
      await loadIndex(contentStore, 'core', [makeIndexEntry('e-core', { module_id: 'core' })])

      select('core')
      expect(contentStore.allIndexEntries.map((e) => e.id)).toEqual(['e-core'])
    })
  })

  describe('indexEntriesByTerm', () => {
    it('keeps every matching entry in the active Index instead of choosing one', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
        { id: 'm1', isCore: false, sortOrder: 1, permissions: { 'content.view_draft': true } },
      ])
      const contentStore = useContentStore()
      await loadIndex(contentStore, 'core', [
        makeIndexEntry('e-core-fire', { module_id: 'core', term: 'Fire' }),
      ])
      await loadIndex(contentStore, 'm1', [
        makeIndexEntry('e-m1-fire', { module_id: 'm1', term: 'Fire' }),
      ])

      expect(contentStore.indexEntriesByTerm.get('Fire')?.map((e) => e.id)).toEqual(['e-core-fire'])

      select('m1')
      expect(contentStore.indexEntriesByTerm.get('Fire')?.map((e) => e.id)).toEqual([
        'e-core-fire',
        'e-m1-fire',
      ])
    })

    it('does not add an inactive Module to the lookup when viewing its Rule', async () => {
      await seedModules([
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_draft': true } },
        { id: 'm1', isCore: false, sortOrder: 1, permissions: { 'content.view_draft': true } },
        { id: 'm2', isCore: false, sortOrder: 2, permissions: { 'content.view_draft': true } },
      ])
      select('m1')
      const contentStore = useContentStore()
      await loadIndex(contentStore, 'core', [
        makeIndexEntry('e-core-fire', { module_id: 'core', term: 'Fire' }),
      ])
      await loadIndex(contentStore, 'm1', [
        makeIndexEntry('e-m1-fire', { module_id: 'm1', term: 'Fire' }),
      ])
      await loadIndex(contentStore, 'm2', [
        makeIndexEntry('e-m2-fire', { module_id: 'm2', term: 'Fire' }),
        makeIndexEntry('e-m2-other', { module_id: 'm2', term: 'Other' }),
      ])
      await loadRules(contentStore, 'm2', [
        makeRule('m2-rule', { module_id: 'm2', number: 'X.1' }),
      ])

      expect(contentStore.indexEntriesByTerm.get('Fire')?.map((e) => e.id)).toEqual([
        'e-core-fire',
        'e-m1-fire',
      ])
      expect(contentStore.indexEntriesByTerm.has('Other')).toBe(false)
    })
  })

  // ── Authoring capabilities ─────────────────────────────────────────────────
  //
  // Every authoring control asks one of these reads. The conjunction of
  // permission, read-only state, and displayed source is pinned here so
  // component specs only prove that they consume the read.

  describe('authoring capabilities', () => {
    beforeEach(() => {
      useOnline().online.value = true
    })

    async function seedModule(
      permissions: Partial<ModulePermissions> = {},
      systemManage = false,
    ): Promise<void> {
      await contentSource.seedSystem({
        permissions: { 'system.manage': systemManage },
        modules: [
          {
            id: 'mod1',
            permissions: { 'content.view_draft': true, ...permissions },
          },
        ],
      })
    }

    async function seedManifest(): Promise<void> {
      contentSource.seedManifest({ moduleId: 'mod1' })
      await useContentStore().fetchManifest('sys1')
    }

    describe('canEditContent', () => {
      it('grants editing when content.edit is granted in a connected Draft session', async () => {
        await seedModule({ 'content.edit': true })

        expect(useContentStore().canEditContent('mod1')).toBe(true)
      })

      it('denies editing when content.edit is not granted', async () => {
        await seedModule({ 'content.edit': false })

        expect(useContentStore().canEditContent('mod1')).toBe(false)
      })

      it('denies editing while Released content is displayed', async () => {
        await seedModule({ 'content.edit': true, 'content.view_released': true })
        displaySource('release')

        expect(useContentStore().canEditContent('mod1')).toBe(false)
      })

      it('denies editing while offline', async () => {
        await seedModule({ 'content.edit': true })
        useOnline().online.value = false

        expect(useContentStore().canEditContent('mod1')).toBe(false)
      })

      it('denies editing for a signed-out device reader', async () => {
        await seedModule({ 'content.edit': true })
        useContentStore().setLocalReader(true)

        expect(useContentStore().canEditContent('mod1')).toBe(false)
      })

      it('denies editing a saved Draft the account cannot verify', async () => {
        await seedModule({
          'content.edit': true,
          'content.view_draft': false,
          'content.view_released': true,
        })
        useContentStore().cachedDraftModuleIds = new Set(['mod1'])
        displaySource('draft')

        expect(useContentStore().effectiveViewMode).toBe('draft')
        expect(useContentStore().draftAccessUnverified).toBe(true)
        expect(useContentStore().canEditContent('mod1')).toBe(false)
      })
    })

    describe('canDeleteContent', () => {
      it('authorizes deletion with content.edit, matching the backend policy', async () => {
        await seedModule({ 'content.edit': true, 'module.delete': false })

        expect(useContentStore().canDeleteContent('mod1')).toBe(true)
      })

      it('denies deletion without content.edit', async () => {
        await seedModule({ 'content.edit': false })

        expect(useContentStore().canDeleteContent('mod1')).toBe(false)
      })

      it('denies deletion while Released content is displayed', async () => {
        await seedModule({ 'content.edit': true, 'content.view_released': true })
        displaySource('release')

        expect(useContentStore().canDeleteContent('mod1')).toBe(false)
      })
    })

    describe('canProofread', () => {
      it('grants proofreading when content.proofread is granted in Draft view', async () => {
        await seedModule({ 'content.proofread': true })

        expect(useContentStore().canProofread('mod1')).toBe(true)
      })

      it('denies proofreading without content.proofread', async () => {
        await seedModule({ 'content.proofread': false })

        expect(useContentStore().canProofread('mod1')).toBe(false)
      })

      it('grants proofreading while Released content is displayed', async () => {
        await seedModule({ 'content.proofread': true, 'content.view_released': true })
        displaySource('release')

        expect(useContentStore().canProofread('mod1')).toBe(true)
      })

      it('denies proofreading while offline', async () => {
        await seedModule({ 'content.proofread': true })
        useOnline().online.value = false

        expect(useContentStore().canProofread('mod1')).toBe(false)
      })
    })

    describe('canProofreadAnyModule and canProofreadSystem', () => {
      it('offers the system proofread surface in either displayed source', async () => {
        await seedModule({ 'content.proofread': true, 'content.view_released': true })
        const contentStore = useContentStore()

        expect(contentStore.canProofreadAnyModule).toBe(true)
        expect(contentStore.canProofreadSystem).toBe(true)

        displaySource('release')

        expect(contentStore.canProofreadAnyModule).toBe(true)
        expect(contentStore.canProofreadSystem).toBe(true)
      })

      it('denies both reads when no Module grants content.proofread', async () => {
        await seedModule({ 'content.proofread': false })

        expect(useContentStore().canProofreadAnyModule).toBe(false)
        expect(useContentStore().canProofreadSystem).toBe(false)
      })

      it('denies both reads while offline', async () => {
        await seedModule({ 'content.proofread': true })
        useOnline().online.value = false

        expect(useContentStore().canProofreadAnyModule).toBe(false)
        expect(useContentStore().canProofreadSystem).toBe(false)
      })
    })

    describe('canAmendLatestRelease', () => {
      it('grants the Released-view back-edit with amend permission and released content', async () => {
        await seedModule({ 'version.amend_latest': true, 'content.view_released': true })
        await seedManifest()
        displaySource('release')

        expect(useContentStore().canAmendLatestRelease('mod1')).toBe(true)
      })

      it('denies it while Draft is displayed', async () => {
        await seedModule({ 'version.amend_latest': true })
        await seedManifest()

        expect(useContentStore().canAmendLatestRelease('mod1')).toBe(false)
      })

      it('denies it without a released snapshot', async () => {
        await seedModule({ 'version.amend_latest': true, 'content.view_released': true })
        displaySource('release')

        expect(useContentStore().canAmendLatestRelease('mod1')).toBe(false)
      })

      it('denies it without version.amend_latest', async () => {
        await seedModule({ 'version.amend_latest': false, 'content.view_released': true })
        await seedManifest()
        displaySource('release')

        expect(useContentStore().canAmendLatestRelease('mod1')).toBe(false)
      })

      it('denies it while offline', async () => {
        await seedModule({ 'version.amend_latest': true, 'content.view_released': true })
        await seedManifest()
        displaySource('release')
        useOnline().online.value = false

        expect(useContentStore().canAmendLatestRelease('mod1')).toBe(false)
      })
    })

    describe('canPropagateToRelease', () => {
      it('grants Draft-to-Released propagation with amend permission and released content', async () => {
        await seedModule({ 'version.amend_latest': true })
        await seedManifest()

        expect(useContentStore().canPropagateToRelease('mod1')).toBe(true)
      })

      it('denies it while Released content is displayed', async () => {
        await seedModule({ 'version.amend_latest': true, 'content.view_released': true })
        await seedManifest()
        displaySource('release')

        expect(useContentStore().canPropagateToRelease('mod1')).toBe(false)
      })

      it('denies it without a released snapshot', async () => {
        await seedModule({ 'version.amend_latest': true })

        expect(useContentStore().canPropagateToRelease('mod1')).toBe(false)
      })

      it('denies it without version.amend_latest', async () => {
        await seedModule({ 'version.amend_latest': false })
        await seedManifest()

        expect(useContentStore().canPropagateToRelease('mod1')).toBe(false)
      })
    })

    describe('canManageModule', () => {
      it('grants Module management with module.update, independent of the displayed source', async () => {
        await seedModule({ 'module.update': true, 'content.view_released': true })
        displaySource('release')

        expect(useContentStore().canManageModule('mod1')).toBe(true)
      })

      it('denies Module management without module.update', async () => {
        await seedModule({ 'module.update': false })

        expect(useContentStore().canManageModule('mod1')).toBe(false)
      })

      it('denies Module management while offline', async () => {
        await seedModule({ 'module.update': true })
        useOnline().online.value = false

        expect(useContentStore().canManageModule('mod1')).toBe(false)
      })
    })

    describe('canLint', () => {
      it('grants lint to a system admin', async () => {
        await seedModule({}, true)

        expect(useContentStore().canLint).toBe(true)
      })

      it('grants lint to a Module editor', async () => {
        await seedModule({ 'content.edit': true })

        expect(useContentStore().canLint).toBe(true)
      })

      it('denies lint to a plain player', async () => {
        await seedModule({ 'content.edit': false })

        expect(useContentStore().canLint).toBe(false)
      })

      it('denies lint while offline', async () => {
        await seedModule({ 'content.edit': true }, true)
        useOnline().online.value = false

        expect(useContentStore().canLint).toBe(false)
      })
    })
  })

  describe('draft change reclassification', () => {
    it('PATCHes one pending draft change through the store', async () => {
      await seedModules([{ id: 'mod1', permissions: { 'content.view_draft': true } }])
      contentSource.respondTo(
        'patch',
        '/systems/sys1/modules/mod1/draft-changes/change1',
        { ok: true, data: { data: { id: 'change1', classification: 'typo' } } },
      )

      const result = await useContentStore().reclassifyDraftChange(
        'sys1',
        'mod1',
        'change1',
        'typo',
      )

      expect(contentSource.writes('patch')).toEqual([
        {
          method: 'patch',
          url: '/systems/sys1/modules/mod1/draft-changes/change1',
          body: { classification: 'typo' },
        },
      ])
      expect(result).toEqual({ ok: true, data: { id: 'change1', classification: 'typo' } })
    })

    it('returns the validation failure instead of throwing', async () => {
      await seedModules([{ id: 'mod1', permissions: { 'content.view_draft': true } }])
      contentSource.respondTo('patch', '/systems/sys1/modules/mod1/draft-changes/change1', {
        ok: false,
        errors: { classification: 'Invalid classification.' },
      })

      const result = await useContentStore().reclassifyDraftChange(
        'sys1',
        'mod1',
        'change1',
        'typo',
      )

      expect(result).toEqual({ ok: false, errors: { classification: 'Invalid classification.' } })
    })
  })

  describe('incremental Released adoption', () => {
    it('adopts only the changed Module and preserves unchanged content identity', async () => {
      useOnline().online.value = true
      await seedModules([
        {
          id: 'core',
          isCore: true,
          sortOrder: 0,
          permissions: { 'content.view_released': true },
        },
        {
          id: 'exp',
          isCore: false,
          sortOrder: 1,
          permissions: { 'content.view_released': true },
        },
      ])
      contentSource.seedManifest([
        { moduleId: 'core', versionId: 'v1' },
        { moduleId: 'exp', versionId: 'v1' },
      ])
      const store = useContentStore()
      await store.fetchManifest('sys1')
      for (const moduleId of ['core', 'exp']) {
        contentSource.seedSavedCopy({
          source: 'release',
          kind: 'rules',
          moduleId,
          versionId: 'v1',
          items: [makeRule(`${moduleId}-old`, { module_id: moduleId, title: 'Old Rule' })],
        })
        contentSource.seedSavedCopy({
          source: 'release',
          kind: 'index',
          moduleId,
          versionId: 'v1',
          items: [],
        })
        contentSource.seedSavedCopy({
          source: 'release',
          kind: 'game-data',
          moduleId,
          versionId: 'v1',
          items: [],
        })
      }
      await store.fetchMissingModules('sys1', store.readableModules)
      const expRules = store.rulesByModule['exp']
      const expIndex = store.indexEntriesByModule['exp']
      const expGameData = store.gameDataByModule['exp']

      contentSource.seedManifest([
        { moduleId: 'core', versionId: 'v2' },
        { moduleId: 'exp', versionId: 'v1' },
      ])
      await store.fetchManifest('sys1')
      contentSource.seedSyncOutcome('pinned', {
        changedModuleIds: ['core'],
        onSync: () => {
          contentSource.seedCachedManifest({ moduleId: 'core', versionId: 'v2' })
          contentSource.seedSavedCopy({
            source: 'release',
            kind: 'rules',
            moduleId: 'core',
            versionId: 'v2',
            items: [makeRule('core-new', { module_id: 'core', title: 'New Rule' })],
          })
          contentSource.seedSavedCopy({
            source: 'release',
            kind: 'index',
            moduleId: 'core',
            versionId: 'v2',
            items: [],
          })
          contentSource.seedSavedCopy({
            source: 'release',
            kind: 'game-data',
            moduleId: 'core',
            versionId: 'v2',
            items: [],
          })
        },
      })

      await store.syncOfflineCopy('sys1')
      await store.reloadReleasedContent('sys1')

      expect(store.rulesByModule['core']?.map((rule) => rule.title)).toEqual(['New Rule'])
      expect(store.rulesByModule['exp']).toBe(expRules)
      expect(store.indexEntriesByModule['exp']).toBe(expIndex)
      expect(store.gameDataByModule['exp']).toBe(expGameData)
    })
  })

  describe('content write guards', () => {
    it('returns each write form error without requesting while the reader is read-only', async () => {
      await seedModules([{ id: 'mod1', permissions: { 'content.view_draft': true } }])
      const store = useContentStore()
      store.setLocalReader(true)

      const ruleResult = await store.updateRule('sys1', 'mod1', 'r1', {
        number: '1',
        title: 'Title',
        content: 'Content',
        parent_id: null,
        sort_order: 0,
      })
      const indexResult = await store.updateIndexEntry('sys1', 'mod1', 'e1', {
        term: 'Term',
        definition: 'Definition',
      })
      const deleteResult = await store.deleteRule('sys1', 'mod1', 'r1', 'recursive')

      expect(ruleResult).toEqual({
        ok: false,
        errors: { form: 'Sign in and reconnect to save changes.' },
      })
      expect(indexResult).toEqual({
        ok: false,
        errors: { form: 'Sign in and reconnect to edit this content.' },
      })
      expect(deleteResult).toEqual({
        ok: false,
        errors: { form: 'Sign in and reconnect to delete this content.' },
      })
      expect(contentSource.writes()).toEqual([])
    })
  })
})
