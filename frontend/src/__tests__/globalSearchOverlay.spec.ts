import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { dialogStubs } from './helpers/dialogStubs'

// ─── Mock useApi for all stores that import it ────────────────────────────────
const mockGet = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
    patch: vi.fn(),
    loading: mockLoading,
  })),
}))

import GlobalSearchOverlay from '@/components/GlobalSearchOverlay.vue'
import { useSystemStore } from '@/stores/system'
import { useContentStore } from '@/stores/content'
import { useShortcutStore } from '@/stores/shortcut'
import { useMembershipStore } from '@/stores/membership'
import type { GameDatum, Membership, System, Module, Rule } from '@/types/domain'

// ─── Fixture helpers ──────────────────────────────────────────────────────────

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

function makeModule(id: string, isCore: boolean): Module {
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

function makeDatum(id: string, type: GameDatum['type'], name: string, moduleId: string): GameDatum {
  return {
    id,
    module_id: moduleId,
    type,
    slug: id,
    name,
    content: {},
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeRule(id: string, moduleId: string, number: string, title: string): Rule {
  return {
    id,
    module_id: moduleId,
    parent_id: null,
    number,
    title,
    content: '',
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeMembership(selectedModuleId: string | null): Membership {
  return {
    id: 'mem1',
    system_id: 'sys1',
    user_id: 'user1',
    admin: false,
    config: { selected_module_id: selectedModuleId },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function seedContent() {
  const systemStore = useSystemStore()
  const contentStore = useContentStore()

  systemStore.currentSystem = makeSystem('sys1')
  systemStore.modulesBySystem['sys1'] = [makeModule('mod1', true)]

  contentStore.rulesByModule['mod1'] = []
  contentStore.indexEntriesByModule['mod1'] = []
  contentStore.gameDataByModule['mod1'] = [
    makeDatum('t1', 'table', 'Fire Table', 'mod1'),
    makeDatum('sop1', 'sop', 'Fire SOP', 'mod1'),
  ]
}

function buildRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/systems/:systemId', name: 'system', component: { template: '<div />' } },
      {
        path: '/systems/:systemId/rule/:ruleId',
        name: 'system-rule',
        component: { template: '<div />' },
      },
      {
        path: '/systems/:systemId/game-data/:gameDatumId',
        name: 'system-game-datum',
        component: { template: '<div />' },
      },
    ],
  })
}

function mountOverlay() {
  const pinia = createPinia()
  setActivePinia(pinia)
  seedContent()
  return mount(GlobalSearchOverlay, {
    global: {
      plugins: [pinia, buildRouter()],
      stubs: {
        ...dialogStubs(),
        IndexEntryResult: true,
      },
    },
  })
}

// ─────────────────────────────────────────────────────────────────────────────

describe('GlobalSearchOverlay — results', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
  })

  it('renders SOP results but no retired table results', async () => {
    const wrapper = mountOverlay()

    await wrapper.find('input').setValue('fire')

    const headings = wrapper.findAll('p').map((p) => p.text().trim())
    expect(headings).toContain('SOP')
    expect(headings).not.toContain('Tables')
    expect(wrapper.text()).toContain('Fire SOP')
    expect(wrapper.text()).not.toContain('Fire Table')
  })

  it('searches only Core rules when no module is selected', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const systemStore = useSystemStore()
    const membershipStore = useMembershipStore()
    const contentStore = useContentStore()

    systemStore.currentSystem = makeSystem('sys1')
    systemStore.modulesBySystem['sys1'] = [
      makeModule('core', true),
      { ...makeModule('exp', false), sort_order: 1 },
    ]
    membershipStore.setMembership('sys1', makeMembership(null))
    const coreRule = makeRule('core-1', 'core', '1.1', 'Shared Core Rule')
    const expRule = makeRule('exp-1', 'exp', 'E.1', 'Shared Expansion Rule')
    contentStore.rulesByModule['core'] = [coreRule]
    contentStore.rulesByModule['exp'] = [expRule]

    const wrapper = mount(GlobalSearchOverlay, {
      global: {
        plugins: [pinia, buildRouter()],
        stubs: { ...dialogStubs(), IndexEntryResult: true },
      },
    })

    await wrapper.find('input').setValue('shared')

    expect(wrapper.text()).toContain('Shared Core Rule')
    expect(wrapper.text()).not.toContain('Shared Expansion Rule')

    membershipStore.setMembership('sys1', makeMembership('exp'))
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('Shared Core Rule')
    expect(wrapper.text()).toContain('Shared Expansion Rule')
  })

  it('opens an inactive Rule from a search result link without changing selection', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const systemStore = useSystemStore()
    const membershipStore = useMembershipStore()
    const contentStore = useContentStore()

    systemStore.currentSystem = makeSystem('sys1')
    systemStore.modulesBySystem['sys1'] = [
      makeModule('core', true),
      { ...makeModule('exp', false), sort_order: 1 },
    ]
    membershipStore.setMembership('sys1', makeMembership('core'))
    contentStore.rulesByModule['core'] = [makeRule('core-1', 'core', '1.1', 'See {{L:exp:E.1}}')]
    contentStore.rulesByModule['exp'] = [makeRule('exp-1', 'exp', 'E.1', 'Expansion rule')]

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')
    const wrapper = mount(GlobalSearchOverlay, {
      global: {
        plugins: [pinia, router],
        stubs: { ...dialogStubs(), IndexEntryResult: true },
      },
    })

    await wrapper.find('input').setValue('see')
    expect(wrapper.find('span[data-rule-number="1.1"]').attributes('data-rule-context')).toBe(
      'core',
    )
    const inactive = wrapper.find('a[data-rule-number="E.1"]')
    expect(inactive.attributes('data-rule-state')).toBe('inactive')

    await inactive.trigger('click')

    expect(push).toHaveBeenCalledWith({
      name: 'system-rule',
      params: { systemId: 'sys1', ruleId: 'exp-1' },
    })
    expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
  })

  it('does not activate the containing search result when a disabled link is clicked', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const systemStore = useSystemStore()
    const membershipStore = useMembershipStore()
    const contentStore = useContentStore()

    systemStore.currentSystem = makeSystem('sys1')
    systemStore.modulesBySystem['sys1'] = [makeModule('core', true)]
    membershipStore.setMembership('sys1', makeMembership('core'))
    contentStore.rulesByModule['core'] = [makeRule('core-1', 'core', '1.1', 'Broken {{L:9.9}}')]

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')
    const wrapper = mount(GlobalSearchOverlay, {
      global: {
        plugins: [pinia, router],
        stubs: { ...dialogStubs(), IndexEntryResult: true },
      },
    })

    await wrapper.find('input').setValue('broken')
    const broken = wrapper.find('a[data-rule-number="9.9"]')
    expect(broken.attributes('data-rule-disabled')).toBe('true')

    await broken.trigger('click')

    expect(push).not.toHaveBeenCalled()
  })

  it('does not fall back to the first endpoint of an unavailable search range', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const systemStore = useSystemStore()
    const membershipStore = useMembershipStore()
    const contentStore = useContentStore()

    systemStore.currentSystem = makeSystem('sys1')
    systemStore.modulesBySystem['sys1'] = [makeModule('core', true)]
    membershipStore.setMembership('sys1', makeMembership('core'))
    contentStore.rulesByModule['core'] = [makeRule('core-1', 'core', '1.1', 'Range {{L:1.1-9.9}}')]

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')
    const wrapper = mount(GlobalSearchOverlay, {
      global: {
        plugins: [pinia, router],
        stubs: { ...dialogStubs(), IndexEntryResult: true },
      },
    })

    await wrapper.find('input').setValue('range')
    const range = wrapper.find('a[data-rule-range="1.1-9.9"]')
    expect(range.attributes('data-rule-state')).toBe('unavailable')

    await range.trigger('click')

    expect(push).not.toHaveBeenCalled()
  })

  it('opens a Rule range deep link when a range link is clicked', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const systemStore = useSystemStore()
    const membershipStore = useMembershipStore()
    const contentStore = useContentStore()

    systemStore.currentSystem = makeSystem('sys1')
    systemStore.modulesBySystem['sys1'] = [makeModule('core', true)]
    membershipStore.setMembership('sys1', makeMembership('core'))
    contentStore.rulesByModule['core'] = [
      makeRule('core-1', 'core', '1.1', 'First {{L:1.1-1.2}}'),
      makeRule('core-2', 'core', '1.2', 'Second rule'),
    ]

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')
    const wrapper = mount(GlobalSearchOverlay, {
      global: {
        plugins: [pinia, router],
        stubs: { ...dialogStubs(), IndexEntryResult: true },
      },
    })

    await wrapper.find('input').setValue('first')
    const range = wrapper.find('a[data-rule-range="1.1-1.2"]')
    expect(range.attributes('data-rule-state')).toBe('active')

    await range.trigger('click')

    expect(push).toHaveBeenCalledWith({
      name: 'system-rule',
      params: { systemId: 'sys1', ruleId: 'core-1' },
      query: { to: 'core-2' },
    })
  })

  it('opens the SOP deep link when a SOP result is clicked', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    seedContent()
    const shortcutStore = useShortcutStore()
    shortcutStore.overlayOpen = true

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')

    const wrapper = mount(GlobalSearchOverlay, {
      global: {
        plugins: [pinia, router],
        stubs: { ...dialogStubs(), IndexEntryResult: true },
      },
    })

    await wrapper.find('input').setValue('fire')

    const sopRow = wrapper.findAll('[role="button"]').find((b) => b.text().includes('Fire SOP'))
    expect(sopRow).toBeTruthy()

    await sopRow!.trigger('click')

    expect(push).toHaveBeenCalledWith({
      name: 'system-game-datum',
      params: { systemId: 'sys1', gameDatumId: 'sop1' },
    })
    expect(shortcutStore.overlayOpen).toBe(false)
  })

  it('does not search retired vehicle or ordnance game data', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    seedContent()
    const contentStore = useContentStore()
    contentStore.gameDataByModule['mod1'] = [
      makeDatum('v1', 'vehicle', 'Panther', 'mod1'),
      makeDatum('o1', 'ordnance', '88mm Gun', 'mod1'),
    ]

    const wrapper = mount(GlobalSearchOverlay, {
      global: {
        plugins: [pinia, buildRouter()],
        stubs: { ...dialogStubs(), IndexEntryResult: true },
      },
    })

    await wrapper.find('input').setValue('panther')

    expect(wrapper.text()).not.toContain('Panther')
    expect(wrapper.text()).not.toContain('Units')
    expect(wrapper.text()).toContain('No results')
  })
})
