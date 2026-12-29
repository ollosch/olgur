import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { dialogStubs } from './helpers/dialogStubs'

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

import GlobalSearchOverlay from '@/components/GlobalSearchOverlay.vue'
import { search } from '@/lib/search'
import { assembleSearchInput, hydrateSearchGroups } from '@/lib/searchResults'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useInteractionStore } from '@/stores/interaction'
import { useMembershipStore } from '@/stores/membership'
import { useShortcutStore } from '@/stores/shortcut'
import { useTerrainChartStore } from '@/stores/terrainChart'
import { useRuleDelegation } from '@/composables/useRuleDelegation'
import {
  contentSource,
  createTestRouter,
  makeGameDatum,
  makeIndexEntry,
  makeMembership,
  makeRule,
} from './helpers/fakeContentSource'
import type { GameDatum, IndexEntry, ModulePermissions, Rule } from '@/types/domain'

const draftReader: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.view_released': false,
}

function rule(
  id: string,
  moduleId: string,
  number: string,
  title: string,
  content = '',
): Rule {
  return makeRule(id, { module_id: moduleId, number, title, content })
}

function buildRouter() {
  return createTestRouter([
    { path: '/', name: 'home', component: { template: '<div />' } },
    { path: '/systems/:systemId', name: 'system', component: { template: '<div />' } },
    {
      path: '/systems/:systemId/rule/:ruleId',
      name: 'system-rule',
      component: { template: '<div />' },
    },
  ])
}

interface SeedSearchOptions {
  slug?: string
  modules?: { id: string; isCore?: boolean; sortOrder?: number }[]
  membership?: ReturnType<typeof makeMembership> | null
  rules?: Record<string, Rule[]>
  index?: Record<string, IndexEntry[]>
  gameData?: Record<string, GameDatum[]>
}

async function seedSearch(options: SeedSearchOptions = {}): Promise<void> {
  const moduleSpecs = options.modules ?? [{ id: 'mod1' }]
  await contentSource.seedSystem({
    slug: options.slug,
    modules: moduleSpecs.map((module) => ({ ...module, permissions: draftReader })),
  })
  if (options.membership) useMembershipStore().setMembership('sys1', options.membership)

  const store = useContentStore()
  const moduleIds = new Set([
    ...moduleSpecs.map((module) => module.id),
    ...Object.keys(options.rules ?? {}),
    ...Object.keys(options.index ?? {}),
    ...Object.keys(options.gameData ?? {}),
  ])
  for (const moduleId of moduleIds) {
    contentSource.seedDraftContent({
      moduleId,
      rules: options.rules?.[moduleId] ?? [],
      index: options.index?.[moduleId] ?? [],
      gameData: options.gameData?.[moduleId] ?? [],
    })
    await Promise.all([
      store.fetchRules('sys1', moduleId),
      store.fetchIndexEntries('sys1', moduleId),
      store.fetchGameData('sys1', moduleId),
    ])
  }
}

function mountOverlay(
  pinia: ReturnType<typeof createPinia>,
  router = buildRouter(),
  attachTo?: HTMLElement,
) {
  return mount(GlobalSearchOverlay, {
    attachTo,
    global: {
      plugins: [pinia, router],
      stubs: { ...dialogStubs(), IndexEntryResult: true },
    },
  })
}

function routerNavigation(router: ReturnType<typeof buildRouter>) {
  const systemId = (router.currentRoute.value.params['systemId'] as string | undefined) ?? 'sys1'
  return {
    navigateRule: (selected: Rule): void => {
      void router.push({ name: 'system-rule', params: { systemId, ruleId: selected.id } })
    },
    navigateRange: (from: Rule, to: Rule): void => {
      void router.push({
        name: 'system-rule',
        params: { systemId, ruleId: from.id },
        query: { to: to.id },
      })
    },
  }
}

const defaultContent: SeedSearchOptions = {
  modules: [{ id: 'mod1' }],
  gameData: {
    mod1: [
      makeGameDatum('t1', { type: 'table', name: 'Fire Table' }),
      makeGameDatum('sop1', { type: 'sop', name: 'Fire SOP' }),
    ],
  },
}

// ─────────────────────────────────────────────────────────────────────────────

describe('GlobalSearchOverlay — results', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
  })

  it('includes active Table and SOP game data with Tables and Sequence of Play groups', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      ...defaultContent,
      modules: [{ id: 'mod1', isCore: true }],
    })
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('fire')

    const headings = wrapper.findAll('p').map((p) => p.text().trim())
    expect(headings).toContain('Tables')
    expect(headings).toContain('Sequence of Play')
    expect(wrapper.text()).toContain('Fire SOP')
    expect(wrapper.text()).toContain('Fire Table')
    expect(wrapper.text()).not.toContain('No results')
  })

  it('finds an active Table by name or slug and opens it in the tool surface', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      gameData: {
        core: [
          makeGameDatum('table-ambush', {
            module_id: 'core',
            type: 'table',
            name: 'A11.4 Ambush',
            slug: 'ambush',
          }),
        ],
      },
    })
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('a11')
    expect(wrapper.find('[data-test="search-table-result"]').text()).toContain('A11.4 Ambush')

    await wrapper.find('input').setValue('ambush')
    const result = wrapper.find('[data-test="search-table-result"]')
    expect(result.exists()).toBe(true)
    await result.trigger('click')

    expect(useGameDataPanelStore().tableOpen).toBe(true)
    expect(useGameDataPanelStore().selectedTableId).toBe('table-ambush')
    expect(useShortcutStore().overlayOpen).toBe(false)
  })

  it('selects a Table result with Enter', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      gameData: {
        core: [
          makeGameDatum('table-ift', {
            module_id: 'core',
            type: 'table',
            name: 'Infantry Fire Table',
            slug: 'ift',
          }),
        ],
      },
    })
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('ift')
    await wrapper.find('[data-test="search-table-result"]').trigger('keydown', { key: 'Enter' })

    expect(useGameDataPanelStore().tableOpen).toBe(true)
    expect(useGameDataPanelStore().selectedTableId).toBe('table-ift')
    expect(useShortcutStore().overlayOpen).toBe(false)
  })

  it('resolves a selected-Module Table override in search results', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [
        { id: 'core', isCore: true },
        { id: 'exp', isCore: false, sortOrder: 1 },
      ],
      membership: makeMembership('sys1', { selected_module_id: 'exp' }),
      gameData: {
        core: [
          makeGameDatum('core-ift', {
            module_id: 'core',
            type: 'table',
            name: 'Core IFT',
            slug: 'ift',
          }),
        ],
        exp: [
          makeGameDatum('exp-ift', {
            module_id: 'exp',
            type: 'table',
            name: 'Expansion IFT',
            slug: 'ift',
          }),
        ],
      },
    })
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('ift')

    expect(wrapper.text()).toContain('Expansion IFT')
    expect(wrapper.text()).not.toContain('Core IFT')
    await wrapper.find('[data-test="search-table-result"]').trigger('click')
    expect(useGameDataPanelStore().tableOpen).toBe(true)
    expect(useGameDataPanelStore().selectedTableId).toBe('exp-ift')
  })

  it('finds the active SOP and opens the SOP surface, clearing any open Table', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      gameData: {
        core: [
          makeGameDatum('sop-1', {
            module_id: 'core',
            type: 'sop',
            slug: 'asop',
            name: 'Advanced Sequence of Play',
            content: { title: 'Advanced Sequence of Play' },
          }),
        ],
      },
    })
    useGameDataPanelStore().openTable('table-prior')
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('advanced')
    const result = wrapper.find('[data-test="search-sop-result"]')
    expect(result.text()).toContain('Advanced Sequence of Play')
    await result.trigger('click')

    expect(useGameDataPanelStore().sopOpen).toBe(true)
    expect(useGameDataPanelStore().tableOpen).toBe(false)
    expect(useGameDataPanelStore().selectedTableId).toBe('table-prior')
    expect(useShortcutStore().overlayOpen).toBe(false)
  })

  it('does not expose tool results without matching toolbar entries', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
    })
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('tables')
    expect(wrapper.find('[data-test="search-tool-result"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('No results')

    await wrapper.find('input').setValue('sequence of play')
    expect(wrapper.find('[data-test="search-tool-result"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('No results')
  })

  it('opens the Table surface from the Tables tool result like the toolbar button', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      gameData: {
        core: [
          makeGameDatum('table-ift', {
            module_id: 'core',
            type: 'table',
            name: 'Infantry Fire Table',
            slug: 'ift',
          }),
        ],
      },
    })
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('tables')
    const result = wrapper.find('[data-test="search-tool-result"][data-tool-id="tables"]')
    expect(result.exists()).toBe(true)
    expect(result.text()).toContain('Tables')
    await result.trigger('click')

    expect(useGameDataPanelStore().tableOpen).toBe(true)
    expect(useGameDataPanelStore().selectedTableId).toBe('table-ift')
    expect('tablePickerOpen' in useGameDataPanelStore()).toBe(false)
    expect(useShortcutStore().overlayOpen).toBe(false)

    await wrapper.find('input').setValue('sequence')
    expect(wrapper.find('[data-test="search-tool-result"]').exists()).toBe(false)
  })

  it('toggles SOP from the Sequence of Play tool result', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      gameData: {
        core: [
          makeGameDatum('sop-1', {
            module_id: 'core',
            type: 'sop',
            slug: 'asop',
            name: 'Advanced Sequence of Play',
            content: { title: 'Advanced Sequence of Play' },
          }),
        ],
      },
    })
    const wrapper = mountOverlay(pinia)
    const panel = useGameDataPanelStore()

    await wrapper.find('input').setValue('sequence')
    const result = wrapper.find('[data-test="search-tool-result"][data-tool-id="sop"]')
    expect(result.exists()).toBe(true)
    expect(result.text()).toContain('Sequence of Play')
    await result.trigger('click')

    expect(panel.sopOpen).toBe(true)
    expect(useShortcutStore().overlayOpen).toBe(false)

    await wrapper.find('input').setValue('tables')
    expect(wrapper.find('[data-test="search-tool-result"]').exists()).toBe(false)
  })

  it('groups results in fixed kind order with empty groups omitted', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: { core: [rule('table-rule', 'core', '1.1', 'Table Rule')] },
      index: {
        core: [
          makeIndexEntry('table-entry', {
            module_id: 'core',
            term: 'Table Entry',
            definition: 'A table entry definition.',
          }),
        ],
      },
      gameData: {
        core: [
          makeGameDatum('table-data', {
            module_id: 'core',
            type: 'table',
            name: 'Table Data',
            slug: 'table-data',
          }),
          makeGameDatum('table-sop', {
            module_id: 'core',
            type: 'sop',
            slug: 'table-sop',
            name: 'Table Sequence of Play',
            content: { title: 'Table Sequence of Play' },
          }),
        ],
      },
    })
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('table')

    expect(wrapper.findAll('p').map((p) => p.text().trim())).toEqual([
      'Tables',
      'Sequence of Play',
      'Tools',
      'Index entries',
      'Rules',
    ])
  })

  it('caps Table results at the shared limit and expands show-all', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      gameData: {
        core: Array.from({ length: 12 }, (_, index) =>
          makeGameDatum(`table-${index}`, {
            module_id: 'core',
            type: 'table',
            name: `Fire Table ${String(index).padStart(2, '0')}`,
            slug: `fire-table-${index}`,
          }),
        ),
      },
    })
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('fire')
    expect(wrapper.findAll('[data-test="search-table-result"]')).toHaveLength(10)
    expect(wrapper.text()).toContain('2 more…')

    const more = wrapper.findAll('button').find((button) => button.text().includes('2 more…'))
    await more!.trigger('click')
    expect(wrapper.findAll('[data-test="search-table-result"]')).toHaveLength(12)
    expect(wrapper.text()).not.toContain('2 more…')
  })

  it('excludes Table and SOP game data from inactive Modules', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [
        { id: 'core', isCore: true },
        { id: 'exp', isCore: false, sortOrder: 1 },
      ],
      membership: makeMembership('sys1', { selected_module_id: null }),
      gameData: {
        exp: [
          makeGameDatum('hidden-table', {
            module_id: 'exp',
            type: 'table',
            name: 'Hidden Table',
            slug: 'hidden-table',
          }),
          makeGameDatum('hidden-sop', {
            module_id: 'exp',
            type: 'sop',
            name: 'Hidden SOP',
            slug: 'hidden-sop',
          }),
        ],
      },
    })
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('hidden')

    expect(wrapper.text()).toContain('No results')
    expect(wrapper.find('[data-test="search-table-result"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="search-sop-result"]').exists()).toBe(false)
  })

  it('searches only Core rules when no module is selected', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const membershipStore = useMembershipStore()
    await seedSearch({
      modules: [
        { id: 'core', isCore: true },
        { id: 'exp', isCore: false, sortOrder: 1 },
      ],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: {
        core: [rule('core-1', 'core', '1.1', 'Shared Core Rule')],
        exp: [rule('exp-1', 'exp', 'E.1', 'Shared Expansion Rule')],
      },
    })

    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('shared')

    expect(wrapper.text()).toContain('Shared Core Rule')
    expect(wrapper.text()).not.toContain('Shared Expansion Rule')

    membershipStore.setMembership('sys1', makeMembership('sys1', { selected_module_id: 'exp' }))
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('Shared Core Rule')
    expect(wrapper.text()).toContain('Shared Expansion Rule')
  })

  it('selects a search result row on touch tap of its Rule-number span without opening a popup', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core' }],
      membership: makeMembership('sys1', { selected_module_id: 'core' }),
      rules: {
        core: [rule('core-1', 'core', '1.1', 'First Rule')],
      },
    })

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')
    const navigateRule = vi.fn()
    const navigateRange = vi.fn()
    const delegation = mount(
      defineComponent({
        setup() {
          useRuleDelegation({ navigateRule, navigateRange })
          return () => h('div')
        },
      }),
      { attachTo: document.body, global: { plugins: [pinia] } },
    )
    const wrapper = mountOverlay(pinia, router, document.body)

    try {
      await wrapper.find('input').setValue('first')
      const span = wrapper.find('span[data-rule-number="1.1"]')
      expect(span.exists()).toBe(true)

      const pointer = new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        pointerType: 'touch',
      })
      span.element.dispatchEvent(pointer)

      expect(pointer.defaultPrevented).toBe(false)
      expect(useInteractionStore().popupState.visible).toBe(false)

      span.element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      await nextTick()

      expect(push).toHaveBeenCalledWith({
        name: 'system-rule',
        params: { systemId: 'sys1', ruleId: 'core-1' },
      })
      expect(navigateRule).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
      delegation.unmount()
    }
  })

  it('opens an inactive Rule from a search result link without changing selection', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [
        { id: 'core', isCore: true },
        { id: 'exp', isCore: false, sortOrder: 1 },
      ],
      membership: makeMembership('sys1', { selected_module_id: 'core' }),
      rules: {
        core: [rule('core-1', 'core', '1.1', 'See {{L:exp:E.1}}')],
        exp: [rule('exp-1', 'exp', 'E.1', 'Expansion rule')],
      },
    })

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')
    const disposeNavigation = useInteractionStore().registerNavigation(routerNavigation(router))
    const wrapper = mountOverlay(pinia, router)

    try {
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
      expect(useContentStore().activeModules.map((m) => m.id)).toEqual(['core'])
    } finally {
      wrapper.unmount()
      disposeNavigation()
    }
  })

  it('does not activate the containing search result when a disabled link is clicked', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core' }],
      membership: makeMembership('sys1', { selected_module_id: 'core' }),
      rules: {
        core: [rule('core-1', 'core', '1.1', 'Broken {{L:9.9}}')],
      },
    })

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')
    const navigateRule = vi.fn()
    const navigateRange = vi.fn()
    const interactionStore = useInteractionStore()
    const disposeNavigation = interactionStore.registerNavigation({ navigateRule, navigateRange })
    const wrapper = mountOverlay(pinia, router)

    try {
      await wrapper.find('input').setValue('broken')
      const broken = wrapper.find('a[data-rule-number="9.9"]')
      expect(broken.attributes('data-rule-disabled')).toBe('true')

      await broken.trigger('click')

      expect(push).not.toHaveBeenCalled()
      expect(navigateRule).not.toHaveBeenCalled()
      expect(navigateRange).not.toHaveBeenCalled()
      expect(interactionStore.popupState.visible).toBe(true)
      expect(interactionStore.popupState.content).toEqual({
        type: 'message',
        message: 'Rule unavailable.',
      })
    } finally {
      wrapper.unmount()
      disposeNavigation()
    }
  })

  it('does not fall back to the first endpoint of an unavailable search range', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core' }],
      membership: makeMembership('sys1', { selected_module_id: 'core' }),
      rules: {
        core: [rule('core-1', 'core', '1.1', 'Range {{L:1.1-9.9}}')],
      },
    })

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')
    const navigateRule = vi.fn()
    const navigateRange = vi.fn()
    const interactionStore = useInteractionStore()
    const disposeNavigation = interactionStore.registerNavigation({ navigateRule, navigateRange })
    const wrapper = mountOverlay(pinia, router)

    try {
      await wrapper.find('input').setValue('range')
      const range = wrapper.find('a[data-rule-range="1.1-9.9"]')
      expect(range.attributes('data-rule-state')).toBe('unavailable')

      await range.trigger('click')

      expect(push).not.toHaveBeenCalled()
      expect(navigateRule).not.toHaveBeenCalled()
      expect(navigateRange).not.toHaveBeenCalled()
      expect(interactionStore.popupState.visible).toBe(true)
      expect(interactionStore.popupState.content).toEqual({
        type: 'message',
        message: 'Rule unavailable.',
      })
    } finally {
      wrapper.unmount()
      disposeNavigation()
    }
  })

  it('opens a Rule range deep link when a range link is clicked', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core' }],
      membership: makeMembership('sys1', { selected_module_id: 'core' }),
      rules: {
        core: [
          rule('core-1', 'core', '1.1', 'First {{L:1.1-1.2}}'),
          rule('core-2', 'core', '1.2', 'Second rule'),
        ],
      },
    })

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')
    const navigateRule = vi.fn()
    const navigateRange = vi.fn((from: Rule, to: Rule) => {
      void router.push({
        name: 'system-rule',
        params: { systemId: 'sys1', ruleId: from.id },
        query: { to: to.id },
      })
    })
    const disposeNavigation = useInteractionStore().registerNavigation({
      navigateRule,
      navigateRange,
    })
    const wrapper = mountOverlay(pinia, router)

    try {
      await wrapper.find('input').setValue('first')
      const range = wrapper.find('a[data-rule-range="1.1-1.2"]')
      expect(range.attributes('data-rule-state')).toBe('active')
      useShortcutStore().overlayOpen = true

      await range.trigger('click')

      expect(navigateRange).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'core-1' }),
        expect.objectContaining({ id: 'core-2' }),
      )
      expect(navigateRule).not.toHaveBeenCalled()
      expect(push).toHaveBeenCalledWith({
        name: 'system-rule',
        params: { systemId: 'sys1', ruleId: 'core-1' },
        query: { to: 'core-2' },
      })
      expect(useShortcutStore().overlayOpen).toBe(false)
    } finally {
      wrapper.unmount()
      disposeNavigation()
    }
  })

  it('searches Index definitions and passes the definition snippet to Index results', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: { core: [rule('core-1', 'core', '1.1', 'Fire')] },
      index: {
        core: [
          makeIndexEntry('idx-fire', {
            module_id: 'core',
            term: 'Movement',
            definition:
              'Alpha bravo charlie delta echo fire foxtrot golf hotel india juliet kilo lima mike november oscar',
          }),
        ],
      },
    })
    const wrapper = mount(GlobalSearchOverlay, {
      global: {
        plugins: [pinia, buildRouter()],
        stubs: {
          ...dialogStubs(),
          IndexEntryResult: {
            props: ['entry', 'snippet'],
            template: '<div data-test="index-result">{{ entry.term }}|{{ snippet ?? "" }}</div>',
          },
        },
      },
    })

    await wrapper.find('input').setValue('fire')

    const result = wrapper.find('[data-test="index-result"]')
    expect(result.text()).toContain('Movement')
    expect(result.text()).toContain('fire')
    expect(result.text()).toContain('…')
  })

  it('renders Index rows matching the shared assembly and hydration pipeline', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      index: {
        core: [
          makeIndexEntry('idx-term', {
            module_id: 'core',
            term: 'Fire',
            definition: 'Resolve an attack.',
          }),
          makeIndexEntry('idx-def', {
            module_id: 'core',
            term: 'Movement',
            definition: 'A unit may use fire while moving.',
          }),
        ],
      },
    })
    const store = useContentStore()
    const wrapper = mount(GlobalSearchOverlay, {
      global: {
        plugins: [pinia, buildRouter()],
        stubs: {
          ...dialogStubs(),
          IndexEntryResult: {
            props: ['entry', 'snippet'],
            template: '<div data-test="index-result">{{ entry.term }}|{{ snippet ?? "" }}</div>',
          },
        },
      },
    })

    await wrapper.find('input').setValue('fire')

    const expected = hydrateSearchGroups(
      search(
        assembleSearchInput({
          query: 'fire',
          rules: store.allRules,
          indexEntries: store.allIndexEntries,
          tables: store.activeTables,
          sop: store.activeSop,
          activeModuleIds: store.activeModules.map((module) => module.id),
          visibleIndexEntryIds: store.visibleIndexEntryIds,
        }),
      ),
      { rulesById: store.rulesById, indexEntriesById: store.indexEntriesById },
    ).find((group) => group.kind === 'index')
    const renderedRows = wrapper
      .findAll('[data-test="index-result"]')
      .map((node) => node.text().split('|'))

    expect(renderedRows).toEqual(
      expected?.results.map((item) => [item.result.label, item.result.snippet ?? '']),
    )
  })

  it('caps groups at the shared limit, expands a group, and resets expansion on query change', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const manyRules = [
      ...Array.from({ length: 12 }, (_, index) =>
        rule(`fire-${index}`, 'core', `1.${index}`, `Fire ${index}`),
      ),
      ...Array.from({ length: 12 }, (_, index) =>
        rule(`alpha-${index}`, 'core', `2.${index}`, `Alpha ${index}`),
      ),
    ]
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: { core: manyRules },
    })
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('fire')
    expect(wrapper.findAll('[role="button"]')).toHaveLength(10)
    expect(wrapper.text()).toContain('2 more…')

    const more = wrapper.findAll('button').find((button) => button.text().includes('2 more…'))
    await more!.trigger('click')
    expect(wrapper.findAll('[role="button"]')).toHaveLength(12)
    expect(wrapper.text()).not.toContain('2 more…')

    await wrapper.find('input').setValue('alpha')
    expect(wrapper.findAll('[role="button"]')).toHaveLength(10)
    expect(wrapper.text()).toContain('2 more…')
  })

  it('does not search retired vehicle or ordnance game data', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'mod1' }],
      gameData: {
        mod1: [
          makeGameDatum('v1', { type: 'vehicle', name: 'Panther' }),
          makeGameDatum('o1', { type: 'ordnance', name: '88mm Gun' }),
        ],
      },
    })

    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('panther')

    expect(wrapper.text()).not.toContain('Panther')
    expect(wrapper.text()).not.toContain('Units')
    expect(wrapper.text()).toContain('No results')
  })
})

describe('GlobalSearchOverlay — single navigation path with document delegation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
  })

  async function mountDocumentDelegation(pinia: ReturnType<typeof createPinia>, router: ReturnType<typeof buildRouter>) {
    const navigateRule = vi.fn((selected: Rule) => {
      void router.push({ name: 'system-rule', params: { systemId: 'sys1', ruleId: selected.id } })
    })
    const navigateRange = vi.fn((from: Rule, to: Rule) => {
      void router.push({
        name: 'system-rule',
        params: { systemId: 'sys1', ruleId: from.id },
        query: { to: to.id },
      })
    })
    const delegation = mount(
      defineComponent({
        setup() {
          useRuleDelegation({ navigateRule, navigateRange })
          return () => h('div')
        },
      }),
      { attachTo: document.body, global: { plugins: [pinia] } },
    )
    return { delegation, navigateRule, navigateRange }
  }

  it('falls back to the overlay route push for an active Rule link when no shared navigation outcome is registered', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: {
        core: [
          rule('core-1', 'core', '1.1', 'Active {{L:1.2}}'),
          rule('core-2', 'core', '1.2', 'Second rule'),
        ],
      },
    })

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')
    const wrapper = mountOverlay(pinia, router)

    try {
      await wrapper.find('input').setValue('active')
      const link = wrapper.find('a[data-rule-number="1.2"]')
      expect(link.exists()).toBe(true)
      useShortcutStore().overlayOpen = true

      await link.trigger('click')

      expect(push).toHaveBeenCalledTimes(1)
      expect(push).toHaveBeenCalledWith({
        name: 'system-rule',
        params: { systemId: 'sys1', ruleId: 'core-2' },
      })
      expect(useShortcutStore().overlayOpen).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })

  it('falls back to the overlay range deep link when no shared navigation outcome is registered', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: {
        core: [
          rule('core-1', 'core', '1.1', 'Range {{L:1.1-1.2}}'),
          rule('core-2', 'core', '1.2', 'Second rule'),
        ],
      },
    })

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')
    const wrapper = mountOverlay(pinia, router)

    try {
      await wrapper.find('input').setValue('range')
      const link = wrapper.find('a[data-rule-range="1.1-1.2"]')
      expect(link.exists()).toBe(true)
      useShortcutStore().overlayOpen = true

      await link.trigger('click')

      expect(push).toHaveBeenCalledTimes(1)
      expect(push).toHaveBeenCalledWith({
        name: 'system-rule',
        params: { systemId: 'sys1', ruleId: 'core-1' },
        query: { to: 'core-2' },
      })
      expect(useShortcutStore().overlayOpen).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })

  it('navigates an active Rule link exactly once, closes the overlay, and ignores the bubble to document delegation', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: {
        core: [
          rule('core-1', 'core', '1.1', 'Active {{L:1.2}}'),
          rule('core-2', 'core', '1.2', 'Second rule'),
        ],
      },
    })

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')
    const { delegation, navigateRule, navigateRange } = await mountDocumentDelegation(pinia, router)
    const wrapper = mountOverlay(pinia, router, document.body)

    try {
      await wrapper.find('input').setValue('active')
      const link = wrapper.find('a[data-rule-number="1.2"]')
      expect(link.exists()).toBe(true)
      useShortcutStore().overlayOpen = true

      const click = new MouseEvent('click', { bubbles: true, cancelable: true })
      link.element.dispatchEvent(click)
      await nextTick()

      expect(click.defaultPrevented).toBe(true)
      expect(navigateRule).toHaveBeenCalledTimes(1)
      expect(navigateRule).toHaveBeenCalledWith(expect.objectContaining({ id: 'core-2' }))
      expect(navigateRange).not.toHaveBeenCalled()
      expect(push).toHaveBeenCalledTimes(1)
      expect(push).toHaveBeenCalledWith({
        name: 'system-rule',
        params: { systemId: 'sys1', ruleId: 'core-2' },
      })
      expect(useShortcutStore().overlayOpen).toBe(false)
    } finally {
      wrapper.unmount()
      delegation.unmount()
    }
  })

  it('navigates an active range link exactly once with the range deep-link query and closes the overlay', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: {
        core: [
          rule('core-1', 'core', '1.1', 'Range {{L:1.1-1.2}}'),
          rule('core-2', 'core', '1.2', 'Second rule'),
        ],
      },
    })

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')
    const { delegation, navigateRule, navigateRange } = await mountDocumentDelegation(pinia, router)
    const wrapper = mountOverlay(pinia, router, document.body)

    try {
      await wrapper.find('input').setValue('range')
      const link = wrapper.find('a[data-rule-range="1.1-1.2"]')
      expect(link.exists()).toBe(true)
      useShortcutStore().overlayOpen = true

      const click = new MouseEvent('click', { bubbles: true, cancelable: true })
      link.element.dispatchEvent(click)
      await nextTick()

      expect(click.defaultPrevented).toBe(true)
      expect(navigateRange).toHaveBeenCalledTimes(1)
      expect(navigateRange).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'core-1' }),
        expect.objectContaining({ id: 'core-2' }),
      )
      expect(navigateRule).not.toHaveBeenCalled()
      expect(push).toHaveBeenCalledTimes(1)
      expect(push).toHaveBeenCalledWith({
        name: 'system-rule',
        params: { systemId: 'sys1', ruleId: 'core-1' },
        query: { to: 'core-2' },
      })
      expect(useShortcutStore().overlayOpen).toBe(false)
    } finally {
      wrapper.unmount()
      delegation.unmount()
    }
  })

  it('does not navigate or close the overlay when a disabled link is clicked with delegation attached', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: {
        core: [rule('core-1', 'core', '1.1', 'Broken {{L:9.9}}')],
      },
    })

    const router = buildRouter()
    await router.push('/systems/sys1')
    await router.isReady()
    const push = vi.spyOn(router, 'push')
    const { delegation, navigateRule, navigateRange } = await mountDocumentDelegation(pinia, router)
    const wrapper = mountOverlay(pinia, router, document.body)

    try {
      await wrapper.find('input').setValue('broken')
      const link = wrapper.find('a[data-rule-number="9.9"]')
      expect(link.exists()).toBe(true)
      expect(link.attributes('data-rule-disabled')).toBe('true')
      useShortcutStore().overlayOpen = true

      const click = new MouseEvent('click', { bubbles: true, cancelable: true })
      link.element.dispatchEvent(click)
      await nextTick()

      expect(navigateRule).not.toHaveBeenCalled()
      expect(navigateRange).not.toHaveBeenCalled()
      expect(push).not.toHaveBeenCalled()
      expect(useShortcutStore().overlayOpen).toBe(true)
      expect(useInteractionStore().popupState.visible).toBe(true)
      expect(useInteractionStore().popupState.content).toEqual({
        type: 'message',
        message: 'Rule unavailable.',
      })
    } finally {
      wrapper.unmount()
      delegation.unmount()
    }
  })
})

describe('GlobalSearchOverlay — Tank Tool search entry', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    localStorage.clear()
  })

  async function seedTankSearch(types: Array<'vehicle' | 'ordnance'>): Promise<void> {
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      gameData: {
        core: types.map((type, index) =>
          makeGameDatum(`${type}-${index}`, {
            module_id: 'core',
            type,
            slug: `${type}-${index}`,
            name: type === 'vehicle' ? 'PzKpfw V Panther' : '88mm Gun',
          }),
        ),
      },
    })
  }

  it('shows the Tank Tool entry for each alias and opens it via openTankTool', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedTankSearch(['vehicle'])
    const wrapper = mountOverlay(pinia)
    const panel = useGameDataPanelStore()

    for (const query of [
      'Tank Tool',
      'Tank',
      'Tanks',
      'Vehicles',
      'Ordnance',
      'To Hit',
      'Tank Kill',
    ]) {
      await wrapper.find('input').setValue(query)
      const result = wrapper.find('[data-test="search-tool-result"][data-tool-id="tank"]')
      expect(result.exists()).toBe(true)
      expect(result.text()).toContain('Tank Tool')
    }

    panel.openSop()
    await wrapper.find('input').setValue('Tank')
    await wrapper
      .find('[data-test="search-tool-result"][data-tool-id="tank"]')
      .trigger('click')

    expect(panel.tankToolOpen).toBe(true)
    expect(panel.sopOpen).toBe(false)
    expect(useShortcutStore().overlayOpen).toBe(false)

    await wrapper.find('input').setValue('Tank')
    await wrapper
      .find('[data-test="search-tool-result"][data-tool-id="tank"]')
      .trigger('click')
    expect(panel.tankToolOpen).toBe(true)
  })

  it('shows the Tank Tool entry when only ordnance exists', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedTankSearch(['ordnance'])
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('Ordnance')
    expect(
      wrapper.find('[data-test="search-tool-result"][data-tool-id="tank"]').exists(),
    ).toBe(true)
  })

  it('hides the Tank Tool entry when no vehicles or ordnance are active', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      gameData: {
        core: [
          makeGameDatum('table-1', { module_id: 'core', type: 'table', name: 'Fire Table' }),
        ],
      },
    })
    const wrapper = mountOverlay(pinia)

    for (const query of ['Tank Tool', 'Tank', 'Vehicles', 'Ordnance', 'To Hit']) {
      await wrapper.find('input').setValue(query)
      expect(
        wrapper.find('[data-test="search-tool-result"][data-tool-id="tank"]').exists(),
      ).toBe(false)
    }
  })
})

describe('GlobalSearchOverlay — Terrain Effects Chart search provider', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    localStorage.clear()
  })

  it('renders the Terrain group with chart/rule snippets and expands show-all independently', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      slug: 'asl',
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: { core: [rule('core-2', 'core', '2.0', 'Rule Two')] },
    })
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('2.')

    expect(wrapper.findAll('p').map((p) => p.text().trim())).toEqual(['Terrain', 'Rules'])
    expect(wrapper.findAll('[data-test="search-tool-entry-result"]')).toHaveLength(10)
    expect(wrapper.text()).toContain('4 more…')
    const firstTerrain = wrapper.find('[data-test="search-tool-entry-result"]')
    expect(firstTerrain.text()).toMatch(/[BFG] · .+ · /)

    const more = wrapper.findAll('button').find((button) => button.text().includes('4 more…'))
    await more!.trigger('click')
    expect(wrapper.findAll('[data-test="search-tool-entry-result"]')).toHaveLength(14)
    expect(wrapper.text()).not.toContain('4 more…')
    expect(wrapper.findAll('[data-test="search-rule-result"], [role="button"]')).toHaveLength(15)

    await wrapper.find('input').setValue('woods')
    expect(wrapper.findAll('[data-test="search-tool-entry-result"]')).toHaveLength(3)
  })

  it('selecting a Terrain result opens the TEC tool with the target row and closes the overlay', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      slug: 'asl',
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
    })
    const wrapper = mountOverlay(pinia)
    const panel = useGameDataPanelStore()
    const terrainStore = useTerrainChartStore()
    terrainStore.setSearchQuery('old search')

    await wrapper.find('input').setValue('woods')
    const result = wrapper.find(
      '[data-test="search-tool-entry-result"][data-entry-id="b-woods"]',
    )
    expect(result.exists()).toBe(true)
    expect(result.text()).toContain('Woods')
    expect(result.text()).toContain('B · 13. · Woods')
    await result.trigger('click')

    expect(panel.terrainChartOpen).toBe(true)
    expect(terrainStore.selectedRowId).toBe('b-woods')
    expect(terrainStore.searchQuery).toBe('')
    expect(useShortcutStore().overlayOpen).toBe(false)
  })

  it('shows the Terrain Effects Chart tool entry for all aliases and opens it publicly', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      slug: 'asl',
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
    })
    const wrapper = mountOverlay(pinia)
    const panel = useGameDataPanelStore()
    const terrainStore = useTerrainChartStore()

    for (const query of ['Terrain', 'TEC', 'Terrain Chart', 'Terrain Effects Chart']) {
      await wrapper.find('input').setValue(query)
      const result = wrapper.find(
        '[data-test="search-tool-result"][data-tool-id="terrain-chart"]',
      )
      expect(result.exists()).toBe(true)
      expect(result.text()).toContain('Terrain Effects Chart')
    }

    terrainStore.setTargetRow('b-woods')
    await wrapper.find('input').setValue('TEC')
    await wrapper
      .find('[data-test="search-tool-result"][data-tool-id="terrain-chart"]')
      .trigger('click')

    expect(panel.terrainChartOpen).toBe(true)
    expect(terrainStore.selectedRowId).toBeNull()
    expect(useShortcutStore().overlayOpen).toBe(false)
  })

  it('hides the TEC tool entry and Terrain results on non-ASL systems', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      slug: 'not-asl',
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
    })
    const wrapper = mountOverlay(pinia)

    for (const query of ['woods', 'TEC', 'Terrain Effects Chart']) {
      await wrapper.find('input').setValue(query)
      expect(
        wrapper.find('[data-test="search-tool-result"][data-tool-id="terrain-chart"]').exists(),
      ).toBe(false)
      expect(wrapper.find('[data-test="search-tool-entry-result"]').exists()).toBe(false)
      expect(wrapper.findAll('p').map((p) => p.text().trim())).not.toContain('Terrain')
    }
  })
})
