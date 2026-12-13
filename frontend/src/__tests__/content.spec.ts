import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

// ─── Mock useApi for all stores that import it ────────────────────────────────
const mockGet = vi.fn()
const mockPost = vi.fn()
const mockPut = vi.fn()
const mockDel = vi.fn()
const mockPatch = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: mockPost,
    put: mockPut,
    del: mockDel,
    patch: mockPatch,
    loading: mockLoading,
  })),
}))

import { useContentStore } from '@/stores/content'
import { useSystemStore } from '@/stores/system'
import { useMembershipStore } from '@/stores/membership'
import type { Rule, IndexEntry, Module, System, Membership } from '@/types/domain'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeSystem(id: string): System {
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

function makeModule(id: string, isCore = true): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name: `Module ${id}`,
    description: null,
    config: null,
    is_core: isCore,
    sort_order: 0,
    draft_revision: 0,
    permissions: {
      'module.update': false,
      'module.delete': false,
      'content.view_draft': true,
      'content.view_released': false,
      'content.edit': false,
      'content.proofread': false,
      'version.publish': false,
      'version.amend_latest': false,
      'subscription.manage': false,
    },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeRule(overrides: Partial<Rule> & { id: string; module_id: string }): Rule {
  return {
    number: overrides.id,
    title: 'Rule',
    content: '',
    sort_order: 0,
    parent_id: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

function makeIndexEntry(
  overrides: Partial<IndexEntry> & { id: string; module_id: string },
): IndexEntry {
  return {
    term: 'Term',
    definition: '',
    notes: null,
    relations: null,
    parent_id: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

function makeMembership(systemId: string, config?: Membership['config']): Membership {
  return {
    id: 'mem1',
    system_id: systemId,
    user_id: 'user1',
    admin: false,
    config: config ?? null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

// ─── Setup helper: seed a core module into systemStore ────────────────────────
function seedCoreModule(systemStore: ReturnType<typeof useSystemStore>, moduleId = 'mod1'): void {
  systemStore.currentSystem = makeSystem('sys1')
  systemStore.modulesBySystem['sys1'] = [makeModule(moduleId, true)]
}

// ─────────────────────────────────────────────────────────────────────────────

describe('useContentStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockPost.mockReset()
    mockPut.mockReset()
    mockDel.mockReset()
    mockPatch.mockReset()
  })

  // ── Rule tree projections ───────────────────────────────────────────────────

  describe('Rule tree projections', () => {
    it('projects childrenMap, ruleDepths, and flattenedRulesByModule from loaded rules', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedCoreModule(systemStore)
      contentStore.rulesByModule['mod1'] = [
        makeRule({ id: 'r1', module_id: 'mod1', parent_id: null, sort_order: 1 }),
        makeRule({ id: 'r1a', module_id: 'mod1', parent_id: 'r1', sort_order: 1 }),
        makeRule({ id: 'r2', module_id: 'mod1', parent_id: null, sort_order: 2 }),
      ]

      expect(contentStore.childrenMap.get(null)?.map((r) => r.id)).toEqual(['r1', 'r2'])
      expect(contentStore.childrenMap.get('r1')?.map((r) => r.id)).toEqual(['r1a'])
      expect(contentStore.ruleDepths.get('r1a')).toBe(1)
      expect(contentStore.flattenedRulesByModule.get('mod1')?.map((r) => r.id)).toEqual([
        'r1',
        'r1a',
        'r2',
      ])
    })

    it('returns empty tree maps when a Module has no rules', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedCoreModule(systemStore)
      contentStore.rulesByModule['mod1'] = []

      expect(contentStore.childrenMap.size).toBe(0)
      expect(contentStore.ruleDepths.size).toBe(0)
      expect(contentStore.flattenedRulesByModule.get('mod1')).toEqual([])
    })
  })

  // ── visibleIndexEntryIds ────────────────────────────────────────────────────

  describe('visibleIndexEntryIds', () => {
    it('hides an entry that has no definition, notes, rule_refs, or see_also', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedCoreModule(systemStore)
      contentStore.rulesByModule['mod1'] = []
      contentStore.indexEntriesByModule['mod1'] = [
        makeIndexEntry({ id: 'e1', module_id: 'mod1' }), // all fields empty / null
      ]

      expect(contentStore.visibleIndexEntryIds.has('e1')).toBe(false)
    })

    it('shows an entry that has a non-empty definition', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedCoreModule(systemStore)
      contentStore.rulesByModule['mod1'] = []
      contentStore.indexEntriesByModule['mod1'] = [
        makeIndexEntry({ id: 'e1', module_id: 'mod1', definition: 'A term that means something.' }),
      ]

      expect(contentStore.visibleIndexEntryIds.has('e1')).toBe(true)
    })

    it('shows an entry that has notes', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedCoreModule(systemStore)
      contentStore.rulesByModule['mod1'] = []
      contentStore.indexEntriesByModule['mod1'] = [
        makeIndexEntry({ id: 'e1', module_id: 'mod1', notes: 'See also the errata.' }),
      ]

      expect(contentStore.visibleIndexEntryIds.has('e1')).toBe(true)
    })

    it('shows an entry whose rule_refs include an active rule number', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedCoreModule(systemStore)
      // Seed the Rule so the reference resolves.
      contentStore.rulesByModule['mod1'] = [
        makeRule({ id: 'r1', module_id: 'mod1', number: '1.2' }),
      ]
      contentStore.indexEntriesByModule['mod1'] = [
        makeIndexEntry({ id: 'e1', module_id: 'mod1', relations: { rule_refs: ['1.2'] } }),
      ]

      expect(contentStore.visibleIndexEntryIds.has('e1')).toBe(true)
    })

    it('keeps an entry visible when its only content is broken Rule references', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedCoreModule(systemStore)
      // No rules loaded → the references are broken but must stay visibly disabled.
      contentStore.rulesByModule['mod1'] = []
      contentStore.indexEntriesByModule['mod1'] = [
        makeIndexEntry({ id: 'e1', module_id: 'mod1', relations: { rule_refs: ['9.9'] } }),
      ]

      expect(contentStore.visibleIndexEntryIds.has('e1')).toBe(true)
    })

    it('keeps a parent entry visible when at least one of its children is visible', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedCoreModule(systemStore)
      contentStore.rulesByModule['mod1'] = []
      contentStore.indexEntriesByModule['mod1'] = [
        makeIndexEntry({ id: 'parent', module_id: 'mod1' }), // empty — would normally be hidden
        makeIndexEntry({
          id: 'child',
          module_id: 'mod1',
          parent_id: 'parent',
          definition: 'Child has content.',
        }),
      ]

      expect(contentStore.visibleIndexEntryIds.has('parent')).toBe(true)
      expect(contentStore.visibleIndexEntryIds.has('child')).toBe(true)
    })

    it('hides a parent entry when all its descendants are also empty', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedCoreModule(systemStore)
      contentStore.rulesByModule['mod1'] = []
      contentStore.indexEntriesByModule['mod1'] = [
        makeIndexEntry({ id: 'parent', module_id: 'mod1' }),
        makeIndexEntry({ id: 'child', module_id: 'mod1', parent_id: 'parent' }), // also empty
      ]

      expect(contentStore.visibleIndexEntryIds.has('parent')).toBe(false)
      expect(contentStore.visibleIndexEntryIds.has('child')).toBe(false)
    })
  })

  // ── resolveRuleReference ─────────────────────────────────────────────────────

  describe('resolveRuleReference', () => {
    function seedModules(
      systemStore: ReturnType<typeof useSystemStore>,
      globalRuleNumbers: boolean,
      modules: Module[],
    ): void {
      const system = makeSystem('sys1')
      system.config!.global_rule_numbers = globalRuleNumbers
      systemStore.currentSystem = system
      systemStore.modulesBySystem['sys1'] = modules
    }

    it('resolves bare numbers system-wide when global rule numbers are enabled', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, true, [makeModule('core', true), makeModule('exp', true)])
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'r1', module_id: 'core', number: '1.2' }),
      ]
      contentStore.rulesByModule['exp'] = [makeRule({ id: 'r2', module_id: 'exp', number: '2.1' })]

      expect(contentStore.resolveRuleReference('1.2')?.id).toBe('r1')
      expect(contentStore.resolveRuleReference('2.1')?.id).toBe('r2')
      expect(contentStore.resolveRuleReference('1.2', { moduleSlug: 'core' })?.id).toBe('r1')
      expect(contentStore.resolveRuleReference('1.2', { moduleSlug: 'exp' })).toBeNull()
    })

    it('resolves bare numbers in the owning module when global rule numbers are disabled', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, false, [makeModule('a', true), makeModule('b', true)])
      contentStore.rulesByModule['a'] = [makeRule({ id: 'rA', module_id: 'a', number: '1.2' })]
      contentStore.rulesByModule['b'] = [makeRule({ id: 'rB', module_id: 'b', number: '1.2' })]

      expect(contentStore.resolveRuleReference('1.2', { moduleId: 'a' })?.id).toBe('rA')
      expect(contentStore.resolveRuleReference('1.2', { moduleId: 'b' })?.id).toBe('rB')
      expect(contentStore.resolveRuleReference('1.2', { moduleSlug: 'b' })?.id).toBe('rB')
      expect(contentStore.resolveRuleReference('1.2')).toBeNull()
    })

    it('returns null for an unknown module slug', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, true, [makeModule('core', true)])
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'r1', module_id: 'core', number: '1.2' }),
      ]

      expect(contentStore.resolveRuleReference('1.2', { moduleSlug: 'missing' })).toBeNull()
    })

    it('resolves bare numbers from loaded modules outside the active set (global)', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, true, [makeModule('core', true), makeModule('exp', false)])
      membershipStore.membershipsBySystem['sys1'] = makeMembership('sys1', {
        selected_module_id: 'core',
      })
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'r1', module_id: 'core', number: '1.2' }),
      ]
      contentStore.rulesByModule['exp'] = [
        makeRule({ id: 'r2', module_id: 'exp', number: 'O.5.1' }),
      ]

      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
      expect(contentStore.resolveRuleReference('O.5.1')?.id).toBe('r2')
    })

    it('does not pick a winner for an ambiguous bare global number', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, true, [makeModule('a', true), makeModule('b', false)])
      contentStore.rulesByModule['a'] = [makeRule({ id: 'rA', module_id: 'a', number: 'X.1' })]
      contentStore.rulesByModule['b'] = [makeRule({ id: 'rB', module_id: 'b', number: 'X.1' })]

      expect(contentStore.resolveRuleReference('X.1')).toBeNull()
      expect(contentStore.resolveRuleReference('a:X.1')?.id).toBe('rA')
      expect(contentStore.resolveRuleReference('b:X.1')?.id).toBe('rB')
    })

    it('does not change a link target when the selected module changes', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, false, [makeModule('core', true), makeModule('exp', false)])
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'rCore', module_id: 'core', number: '1.1' }),
      ]
      contentStore.rulesByModule['exp'] = [
        makeRule({ id: 'rExp', module_id: 'exp', number: 'E.1' }),
      ]

      membershipStore.membershipsBySystem['sys1'] = makeMembership('sys1', {
        selected_module_id: 'core',
      })
      expect(contentStore.resolveRuleReference('exp:E.1', { moduleId: 'core' })?.id).toBe('rExp')

      membershipStore.membershipsBySystem['sys1'] = makeMembership('sys1', {
        selected_module_id: 'exp',
      })
      expect(contentStore.resolveRuleReference('exp:E.1', { moduleId: 'core' })?.id).toBe('rExp')
    })

    it('honours a slug prefix stored on the reference itself (non-global)', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, false, [makeModule('core', true), makeModule('o', false)])
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'rCore', module_id: 'core', number: '1.2' }),
      ]
      contentStore.rulesByModule['o'] = [makeRule({ id: 'rO', module_id: 'o', number: 'O.5.1' })]

      // The prefix on the reference wins over link-context opts.
      expect(contentStore.resolveRuleReference('o:O.5.1', { moduleId: 'core' })?.id).toBe('rO')
      expect(contentStore.resolveRuleReference('o:O.5.1', { moduleSlug: 'core' })?.id).toBe('rO')
      expect(contentStore.resolveRuleReference('o:O.5.2', { moduleId: 'core' })).toBeNull()
    })
  })

  // ── resolveRuleRange ────────────────────────────────────────────────────────

  describe('resolveRuleRange', () => {
    function seedModules(
      systemStore: ReturnType<typeof useSystemStore>,
      globalRuleNumbers: boolean,
      modules: Module[],
    ): void {
      const system = makeSystem('sys1')
      system.config!.global_rule_numbers = globalRuleNumbers
      systemStore.currentSystem = system
      systemStore.modulesBySystem['sys1'] = modules
    }

    it('returns both endpoints for a navigable range', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, true, [makeModule('core', true)])
      const from = makeRule({ id: 'r1', module_id: 'core', number: '1.1' })
      const to = makeRule({ id: 'r3', module_id: 'core', number: '1.3' })
      contentStore.rulesByModule['core'] = [from, to]

      expect(contentStore.resolveRuleRange('1.1-1.3')).toEqual({ from, to })
    })

    it('returns an inactive range so its popup can still list the rules', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, true, [makeModule('core', true), makeModule('exp', false)])
      select(membershipStore, 'core')
      const from = makeRule({ id: 'e1', module_id: 'exp', number: 'E.1' })
      const to = makeRule({ id: 'e2', module_id: 'exp', number: 'E.2' })
      contentStore.rulesByModule['exp'] = [from, to]

      expect(contentStore.resolveRuleRange('E.1-E.2')).toEqual({ from, to })
      expect(contentStore.ruleReferenceState('E.1-E.2')).toBe('inactive')
    })

    it('returns null for a single reference', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, true, [makeModule('core', true)])
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'r1', module_id: 'core', number: '1.1' }),
      ]

      expect(contentStore.resolveRuleRange('1.1')).toBeNull()
    })

    it('returns null when an endpoint is missing', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, true, [makeModule('core', true)])
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'r1', module_id: 'core', number: '1.1' }),
      ]

      expect(contentStore.resolveRuleRange('1.1-9.9')).toBeNull()
    })

    it('returns null for a range spanning Modules', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, true, [makeModule('core', true), makeModule('exp', false)])
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'c1', module_id: 'core', number: 'A.1' }),
      ]
      contentStore.rulesByModule['exp'] = [makeRule({ id: 'e2', module_id: 'exp', number: 'A.2' })]

      expect(contentStore.resolveRuleRange('A.1-A.2')).toBeNull()
      expect(contentStore.ruleReferenceState('A.1-A.2')).toBe('unavailable')
    })
  })

  // ── ruleReferenceState ───────────────────────────────────────────────────────

  describe('ruleReferenceState', () => {
    function seedModules(
      systemStore: ReturnType<typeof useSystemStore>,
      globalRuleNumbers: boolean,
      modules: Module[],
    ): void {
      const system = makeSystem('sys1')
      system.config!.global_rule_numbers = globalRuleNumbers
      systemStore.currentSystem = system
      systemStore.modulesBySystem['sys1'] = modules
    }

    it('distinguishes active, inactive and broken targets', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, true, [makeModule('core', true), makeModule('exp', false)])
      select(membershipStore, 'core')
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'rCore', module_id: 'core', number: '1.1' }),
      ]
      contentStore.rulesByModule['exp'] = [
        makeRule({ id: 'rExp', module_id: 'exp', number: 'E.1' }),
      ]

      expect(contentStore.ruleReferenceState('1.1')).toBe('active')
      expect(contentStore.ruleReferenceState('E.1')).toBe('inactive')
      expect(contentStore.ruleReferenceState('9.9')).toBe('unavailable')
    })

    it('resolves bare local references in the source module and qualified references in the named module', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, false, [makeModule('core', true), makeModule('exp', false)])
      select(membershipStore, 'core')
      contentStore.rulesByModule['exp'] = [
        makeRule({ id: 'rExp', module_id: 'exp', number: 'E.1' }),
      ]

      expect(contentStore.ruleReferenceState('E.1', { moduleId: 'exp' })).toBe('inactive')
      expect(contentStore.ruleReferenceState('E.1', { moduleId: 'core' })).toBe('unavailable')
      expect(contentStore.ruleReferenceState('exp:E.1', { moduleId: 'core' })).toBe('inactive')
    })

    it('requires every endpoint of a range to resolve in the same module', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, false, [makeModule('core', true), makeModule('exp', false)])
      select(membershipStore, 'core')
      contentStore.rulesByModule['exp'] = [
        makeRule({ id: 'rExp1', module_id: 'exp', number: 'E.1' }),
        makeRule({ id: 'rExp2', module_id: 'exp', number: 'E.2' }),
      ]

      expect(contentStore.ruleReferenceState('E.1-E.2', { moduleId: 'exp' })).toBe('inactive')
      expect(contentStore.ruleReferenceState('E.1-E.9', { moduleId: 'exp' })).toBe('unavailable')
    })

    it('marks an ambiguous bare global number as ambiguous and non-navigable', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, true, [makeModule('core', true), makeModule('exp', false)])
      select(membershipStore, 'core')
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'rCore', module_id: 'core', number: 'A.1' }),
      ]
      contentStore.rulesByModule['exp'] = [
        makeRule({ id: 'rExp', module_id: 'exp', number: 'a.1' }),
      ]

      expect(contentStore.ruleReferenceState('A.1')).toBe('ambiguous')
      expect(contentStore.ruleReferenceState('a.1')).toBe('ambiguous')
      expect(contentStore.ruleReferenceState('core:A.1')).toBe('active')
      expect(contentStore.ruleReferenceState('exp:a.1')).toBe('inactive')
      expect(contentStore.resolveRuleReference('A.1')).toBeNull()
      expect(contentStore.resolveRuleReference('a.1')).toBeNull()
      expect(contentStore.resolveRuleReference('core:A.1')?.id).toBe('rCore')
      expect(contentStore.resolveRuleReference('exp:a.1')?.id).toBe('rExp')
    })

    it('keeps module-local Rule numbers case-sensitive', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, false, [makeModule('core', true), makeModule('exp', false)])
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'rCore', module_id: 'core', number: 'A.1' }),
      ]
      contentStore.rulesByModule['exp'] = [
        makeRule({ id: 'rExp', module_id: 'exp', number: 'a.1' }),
      ]

      expect(contentStore.resolveRuleReference('A.1', { moduleId: 'core' })?.id).toBe('rCore')
      expect(contentStore.resolveRuleReference('a.1', { moduleId: 'exp' })?.id).toBe('rExp')
      expect(contentStore.resolveRuleReference('a.1', { moduleId: 'core' })).toBeNull()
      expect(contentStore.resolveRuleReference('A.1', { moduleId: 'exp' })).toBeNull()
    })

    it('resolves a single global number case-insensitively', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, true, [makeModule('core', true)])
      select(membershipStore, 'core')
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'rCore', module_id: 'core', number: 'A.1' }),
      ]

      expect(contentStore.resolveRuleReference('a.1')?.id).toBe('rCore')
      expect(contentStore.ruleReferenceState('a.1')).toBe('active')
    })

    it('reports a manifest load failure instead of treating its rules as unavailable', async () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, false, [makeModule('core', true)])
      select(membershipStore, 'core')
      mockGet.mockRejectedValue({ type: 'network' })

      await contentStore.fetchManifest('sys1')

      expect(contentStore.hasContentLoadFailures).toBe(true)
      expect(contentStore.ruleReferenceState('1.1', { moduleId: 'core' })).toBe('error')
    })

    it('reports a load failure distinctly from an unavailable rule', async () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, false, [makeModule('core', true), makeModule('exp', false)])
      select(membershipStore, 'core')
      mockGet.mockRejectedValue({ type: 'network' })

      await contentStore.fetchRules('sys1', 'exp')

      expect(contentStore.hasContentLoadFailures).toBe(true)
      expect(contentStore.ruleReferenceState('E.1', { moduleId: 'exp' })).toBe('error')
      expect(contentStore.ruleReferenceState('9.9', { moduleId: 'exp' })).toBe('error')
    })
  })

  // ── hasRuleReference ─────────────────────────────────────────────────────────

  describe('hasRuleReference', () => {
    function seedModules(
      systemStore: ReturnType<typeof useSystemStore>,
      globalRuleNumbers: boolean,
      modules: Module[],
    ): void {
      const system = makeSystem('sys1')
      system.config!.global_rule_numbers = globalRuleNumbers
      systemStore.currentSystem = system
      systemStore.modulesBySystem['sys1'] = modules
    }

    it('honours a slug prefix on a single reference', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, false, [makeModule('core', true), makeModule('o', false)])
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'rCore', module_id: 'core', number: '1.2' }),
      ]
      contentStore.rulesByModule['o'] = [makeRule({ id: 'rO', module_id: 'o', number: 'O.5.1' })]

      expect(contentStore.hasRuleReference('1.2', 'core')).toBe(true)
      expect(contentStore.hasRuleReference('1.2', 'o')).toBe(false)
      expect(contentStore.hasRuleReference('o:O.5.1', 'core')).toBe(true)
      expect(contentStore.hasRuleReference('o:O.5.2', 'core')).toBe(false)
    })

    it('applies a range prefix to both endpoints and checks both', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, false, [makeModule('core', true), makeModule('o', false)])
      contentStore.rulesByModule['o'] = [
        makeRule({ id: 'rO1', module_id: 'o', number: 'O.5.1' }),
        makeRule({ id: 'rO3', module_id: 'o', number: 'O.5.3' }),
      ]

      expect(contentStore.hasRuleReference('o:O.5.1-O.5.3', 'core')).toBe(true)
      expect(contentStore.hasRuleReference('o:O.5.1-o:O.5.3', 'core')).toBe(true)
      expect(contentStore.hasRuleReference('o:O.5.1-O.5.4', 'core')).toBe(false)
    })

    it('matches bare references system-wide when rule numbers are global', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, true, [makeModule('core', true), makeModule('exp', false)])
      contentStore.rulesByModule['exp'] = [
        makeRule({ id: 'rExp', module_id: 'exp', number: 'O.5.1' }),
      ]

      expect(contentStore.hasRuleReference('O.5.1', 'core')).toBe(true)
      expect(contentStore.hasRuleReference('O.9.9', 'core')).toBe(false)
    })

    it('rejects the targets rendering disables: ambiguous and cross-Module ranges', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, true, [makeModule('core', true), makeModule('exp', false)])
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'rCore', module_id: 'core', number: 'A.1' }),
        makeRule({ id: 'rLocal', module_id: 'core', number: '1.1' }),
      ]
      contentStore.rulesByModule['exp'] = [
        makeRule({ id: 'rExp', module_id: 'exp', number: 'a.1' }),
        makeRule({ id: 'rExpLocal', module_id: 'exp', number: 'E.1' }),
      ]

      expect(contentStore.ruleReferenceState('A.1')).toBe('ambiguous')
      expect(contentStore.hasRuleReference('A.1', 'core')).toBe(false)

      expect(contentStore.ruleReferenceState('core:1.1-exp:E.1')).toBe('unavailable')
      expect(contentStore.hasRuleReference('core:1.1-exp:E.1', 'core')).toBe(false)
    })
  })

  // ── lookups across loaded modules ───────────────────────────────────────────

  describe('loaded-module lookups', () => {
    it('resolves references from non-active loaded modules', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      systemStore.currentSystem = makeSystem('sys1')
      systemStore.modulesBySystem['sys1'] = [makeModule('core', true), makeModule('exp', false)]
      membershipStore.membershipsBySystem['sys1'] = makeMembership('sys1', {
        selected_module_id: 'core',
      })
      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'r1', module_id: 'core', number: '1.2' }),
      ]
      contentStore.rulesByModule['exp'] = [
        makeRule({ id: 'r2', module_id: 'exp', number: 'O.5.1' }),
      ]

      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
      expect(contentStore.resolveRuleReference('O.5.1')?.id).toBe('r2')
      expect(contentStore.resolveRuleReference('exp:O.5.1')?.id).toBe('r2')
      expect(contentStore.ruleReferenceState('O.5.1')).toBe('inactive')
    })
  })

  // ── activeModules / singularModule / allIndexEntries (composition) ──────────

  function seedModules(systemStore: ReturnType<typeof useSystemStore>, modules: Module[]): void {
    systemStore.currentSystem = makeSystem('sys1')
    systemStore.modulesBySystem['sys1'] = modules
  }

  function select(
    membershipStore: ReturnType<typeof useMembershipStore>,
    moduleId: string | null,
  ): void {
    membershipStore.membershipsBySystem['sys1'] = makeMembership('sys1', {
      selected_module_id: moduleId,
    })
  }

  describe('coreModule', () => {
    it('does not fall back to the first module when no core is flagged', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, [
        { ...makeModule('m1', false), sort_order: 0 },
        { ...makeModule('m2', false), sort_order: 1 },
      ])

      expect(contentStore.coreModule).toBeUndefined()
      expect(contentStore.activeModules).toEqual([])
    })
  })

  describe('activeModules', () => {
    it('with no selection includes only the core module', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, [
        { ...makeModule('core', true), sort_order: 0 },
        { ...makeModule('m2', false), sort_order: 5 },
        { ...makeModule('m1', false), sort_order: 1 },
      ])

      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
    })

    it('with a selection includes core and the selected module only', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, [
        { ...makeModule('core', true), sort_order: 0 },
        { ...makeModule('m1', false), sort_order: 1 },
        { ...makeModule('m2', false), sort_order: 2 },
      ])
      select(membershipStore, 'm2')

      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core', 'm2'])
    })

    it('keeps every readable module loadable while only core is active', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, [
        { ...makeModule('core', true), sort_order: 0 },
        { ...makeModule('m2', false), sort_order: 5 },
        { ...makeModule('m1', false), sort_order: 1 },
      ])

      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
      expect(contentStore.readableModules.map((m) => m.id)).toEqual(['core', 'm1', 'm2'])
    })

    it('yields only core when the selection points at core', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, [
        { ...makeModule('core', true), sort_order: 0 },
        { ...makeModule('m1', false), sort_order: 1 },
      ])
      select(membershipStore, 'core')

      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
    })
  })

  describe('loaded-module navigation', () => {
    it('resolves an inactive rule by id and includes its children and ranges', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, [
        { ...makeModule('core', true), sort_order: 0 },
        { ...makeModule('exp', false), sort_order: 1 },
      ])
      select(membershipStore, 'core')
      systemStore.currentSystem!.config!.global_rule_numbers = false

      const parent = makeRule({
        id: 'exp-parent',
        module_id: 'exp',
        number: 'E.1',
        sort_order: 1,
      })
      const child = makeRule({
        id: 'exp-child',
        module_id: 'exp',
        parent_id: 'exp-parent',
        number: 'E.1.1',
        sort_order: 0,
      })
      contentStore.rulesByModule['core'] = []
      contentStore.rulesByModule['exp'] = [parent, child]

      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
      expect(contentStore.rulesById.get('exp-parent')).toEqual(parent)
      expect(contentStore.isRuleAvailable('exp-child')).toBe(true)
      expect(contentStore.childrenMap.get('exp-parent')?.map((r) => r.id)).toEqual(['exp-child'])
      expect(contentStore.flattenedRulesByModule.get('exp')?.map((r) => r.id)).toEqual([
        'exp-parent',
        'exp-child',
      ])
    })
  })

  describe('singularModule', () => {
    it('defaults to the core module when nothing is selected', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, [
        { ...makeModule('core', true), sort_order: 0 },
        { ...makeModule('m1', false), sort_order: 1 },
      ])

      expect(contentStore.singularModule?.id).toBe('core')
    })

    it('returns the selected module when set', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, [
        { ...makeModule('core', true), sort_order: 0 },
        { ...makeModule('m1', false), sort_order: 1 },
      ])
      select(membershipStore, 'm1')

      expect(contentStore.singularModule?.id).toBe('m1')
    })
  })

  describe('flatRootRules', () => {
    it('merges roots across the active modules in module order, then rule sort_order', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, [
        { ...makeModule('core', true), sort_order: 0 },
        { ...makeModule('m2', false), sort_order: 5 },
        { ...makeModule('m1', false), sort_order: 1 },
      ])
      select(membershipStore, 'm1')

      contentStore.rulesByModule['core'] = [
        makeRule({ id: 'c2', module_id: 'core', sort_order: 2 }),
        makeRule({ id: 'c1', module_id: 'core', sort_order: 1 }),
        makeRule({ id: 'c1-child', module_id: 'core', parent_id: 'c1' }),
      ]
      contentStore.rulesByModule['m1'] = [makeRule({ id: 'm1a', module_id: 'm1' })]
      contentStore.rulesByModule['m2'] = [makeRule({ id: 'm2a', module_id: 'm2' })]

      expect(contentStore.flatRootRules.map((r) => r.id)).toEqual(['c1', 'c2', 'm1a'])
    })
  })

  describe('globalRuleNumbers', () => {
    it('reflects the system config', () => {
      const systemStore = useSystemStore()
      const contentStore = useContentStore()

      seedModules(systemStore, [makeModule('core', true)])
      expect(contentStore.globalRuleNumbers).toBe(true)

      systemStore.currentSystem!.config!.global_rule_numbers = false
      expect(contentStore.globalRuleNumbers).toBe(false)
    })
  })

  describe('allIndexEntries', () => {
    it('includes the core module plus the singular module, deduped by id', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, [
        { ...makeModule('core', true), sort_order: 0 },
        { ...makeModule('m1', false), sort_order: 1 },
      ])
      contentStore.indexEntriesByModule['core'] = [
        makeIndexEntry({ id: 'e-core', module_id: 'core' }),
      ]
      contentStore.indexEntriesByModule['m1'] = [makeIndexEntry({ id: 'e-m1', module_id: 'm1' })]

      expect(contentStore.allIndexEntries.map((e) => e.id)).toEqual(['e-core'])

      select(membershipStore, 'm1')
      expect(contentStore.allIndexEntries.map((e) => e.id)).toEqual(['e-core', 'e-m1'])
    })

    it('does not duplicate the core module when it is also the singular module', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, [
        { ...makeModule('core', true), sort_order: 0 },
        { ...makeModule('m1', false), sort_order: 1 },
      ])
      contentStore.indexEntriesByModule['core'] = [
        makeIndexEntry({ id: 'e-core', module_id: 'core' }),
      ]

      select(membershipStore, 'core')
      expect(contentStore.allIndexEntries.map((e) => e.id)).toEqual(['e-core'])
    })
  })

  describe('indexEntriesByTerm', () => {
    it('keeps every matching entry in the active Index instead of choosing one', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, [
        { ...makeModule('core', true), sort_order: 0 },
        { ...makeModule('m1', false), sort_order: 1 },
      ])
      contentStore.indexEntriesByModule['core'] = [
        makeIndexEntry({ id: 'e-core-fire', module_id: 'core', term: 'Fire' }),
      ]
      contentStore.indexEntriesByModule['m1'] = [
        makeIndexEntry({ id: 'e-m1-fire', module_id: 'm1', term: 'Fire' }),
      ]

      expect(contentStore.indexEntriesByTerm.get('Fire')?.map((e) => e.id)).toEqual(['e-core-fire'])

      select(membershipStore, 'm1')
      expect(contentStore.indexEntriesByTerm.get('Fire')?.map((e) => e.id)).toEqual([
        'e-core-fire',
        'e-m1-fire',
      ])
    })

    it('does not add an inactive Module to the lookup when viewing its Rule', () => {
      const systemStore = useSystemStore()
      const membershipStore = useMembershipStore()
      const contentStore = useContentStore()

      seedModules(systemStore, [
        { ...makeModule('core', true), sort_order: 0 },
        { ...makeModule('m1', false), sort_order: 1 },
        { ...makeModule('m2', false), sort_order: 2 },
      ])
      select(membershipStore, 'm1')
      contentStore.indexEntriesByModule['core'] = [
        makeIndexEntry({ id: 'e-core-fire', module_id: 'core', term: 'Fire' }),
      ]
      contentStore.indexEntriesByModule['m1'] = [
        makeIndexEntry({ id: 'e-m1-fire', module_id: 'm1', term: 'Fire' }),
      ]
      contentStore.indexEntriesByModule['m2'] = [
        makeIndexEntry({ id: 'e-m2-fire', module_id: 'm2', term: 'Fire' }),
        makeIndexEntry({ id: 'e-m2-other', module_id: 'm2', term: 'Other' }),
      ]
      contentStore.rulesByModule['m2'] = [
        makeRule({ id: 'm2-rule', module_id: 'm2', number: 'X.1' }),
      ]

      expect(contentStore.indexEntriesByTerm.get('Fire')?.map((e) => e.id)).toEqual([
        'e-core-fire',
        'e-m1-fire',
      ])
      expect(contentStore.indexEntriesByTerm.has('Other')).toBe(false)
    })
  })
})
