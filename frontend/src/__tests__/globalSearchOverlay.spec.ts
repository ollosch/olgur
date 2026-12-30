import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { dialogStubs } from './helpers/dialogStubs'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => (await import('./helpers/fakeContentSourceMocks')).useApiMock())

vi.mock('@/lib/http', async (importOriginal) => (await import('./helpers/fakeContentSourceMocks')).httpRequestMock(importOriginal))

vi.mock('@/stores/cacheStore', async () => (await import('./helpers/fakeContentSourceMocks')).cacheStoreMock())

import GlobalSearchOverlay from '@/components/GlobalSearchOverlay.vue'
import IndexEntryResult from '@/components/systems/IndexEntryResult.vue'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useInteractionStore } from '@/stores/interaction'
import { useMembershipStore } from '@/stores/membership'
import { useShortcutStore } from '@/stores/shortcut'
import { useTerrainChartStore } from '@/tools/terrain-chart/store/terrainChart'
import { useTankToolStore } from '@/tools/tank/store/tankTool'
import { useRuleDelegation } from '@/composables/useRuleDelegation'
import {
  contentSource,
  createTestRouter,
  makeGameDatum,
  makeIndexEntry,
  makeMembership,
  makeRule,
} from './helpers/fakeContentSource'
import { makeFormationDatum } from './helpers/formationFixtures'
import {
  makeOrdnanceContent,
  makeVehicleContent,
} from './helpers/aslUnitFixtures'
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
  modules?: { id: string; name?: string; isCore?: boolean; sortOrder?: number }[]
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
    expect(result.text()).toContain('Tables')
    await result.trigger('click')

    expect(useGameDataPanelStore().tableOpen).toBe(true)
    expect(useGameDataPanelStore().selectedTableId).toBe('table-ift')
    expect(useShortcutStore().overlayOpen).toBe(false)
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
    expect(result.text()).toContain('Sequence of Play')
    await result.trigger('click')

    expect(panel.sopOpen).toBe(true)
    expect(useShortcutStore().overlayOpen).toBe(false)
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

  it('searches Index terms only in Super Search and never matches definitions', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: { core: [rule('core-1', 'core', '1.1', 'Fire')] },
      index: {
        core: [
          makeIndexEntry('idx-definition', {
            module_id: 'core',
            term: 'Movement',
            definition:
              'Alpha bravo charlie delta echo fire foxtrot golf hotel india juliet kilo lima mike november oscar',
          }),
          makeIndexEntry('idx-term', {
            module_id: 'core',
            term: 'Fire Attack',
            definition: 'Resolve an attack.',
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
            props: ['entry'],
            template: '<div data-test="index-result">{{ entry.term }}</div>',
          },
        },
      },
    })

    await wrapper.find('input').setValue('fire')

    const results = wrapper.findAll('[data-test="index-result"]')
    expect(results).toHaveLength(1)
    expect(results[0]?.text()).toBe('Fire Attack')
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

describe('GlobalSearchOverlay — Index scope', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    localStorage.clear()
  })

  it('shows Index letter buttons and resets scope to all when closed', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [
        { id: 'core', isCore: true },
        { id: 'exp', isCore: false, sortOrder: 1 },
      ],
      membership: makeMembership('sys1', { selected_module_id: 'exp' }),
      index: {
        core: [
          makeIndexEntry('core-alpha', {
            module_id: 'core',
            term: 'Alpha',
            definition: 'Alpha core.',
          }),
          makeIndexEntry('core-able', {
            module_id: 'core',
            term: 'Able',
            definition: 'Nested entry.',
            parent_id: 'core-alpha',
          }),
        ],
        exp: [
          makeIndexEntry('exp-bravo', {
            module_id: 'exp',
            term: 'Bravo',
            definition: 'Bravo expansion.',
          }),
        ],
      },
    })

    const shortcutStore = useShortcutStore()
    shortcutStore.openSearch('index')
    const wrapper = mount(GlobalSearchOverlay, {
      global: {
        plugins: [pinia, buildRouter()],
        stubs: dialogStubs(),
      },
    })

    expect(wrapper.find('[data-test="search-scope"]').text()).toBe('Index')
    expect(
      wrapper.findAll('[data-test="index-letter"]').map((button) => button.text()),
    ).toEqual(['A', 'B'])
    expect(wrapper.text()).toContain('Select a letter or search above.')

    await wrapper.find('[data-test="index-letter"][data-letter="A"]').trigger('click')
    expect(wrapper.text()).toContain('Alpha core.')
    expect(wrapper.text()).not.toContain('Nested entry.')

    shortcutStore.overlayOpen = false
    await nextTick()
    expect(shortcutStore.searchScope).toBe('all')

    shortcutStore.overlayOpen = true
    await nextTick()
    expect(wrapper.find('[data-test="search-scope"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Type to search rules, index, tables, and tools…')
  })

  it('resets Index letter show-all when switching or clearing the selected letter', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const entries = (letter: string, label: string) =>
      Array.from({ length: 52 }, (_, index) =>
        makeIndexEntry(`${letter.toLowerCase()}-${index}`, {
          module_id: 'core',
          term: `${label} ${String(index).padStart(2, '0')}`,
          definition: `${label} definition ${index}.`,
        }),
      )
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      index: { core: [...entries('A', 'Alpha'), ...entries('B', 'Bravo')] },
    })

    useShortcutStore().openSearch('index')
    const wrapper = mount(GlobalSearchOverlay, {
      global: {
        plugins: [pinia, buildRouter()],
        stubs: {
          ...dialogStubs(),
          IndexEntryResult: {
            props: ['entry'],
            template: '<div data-test="index-result">{{ entry.term }}</div>',
          },
        },
      },
    })

    await wrapper.find('[data-test="index-letter"][data-letter="A"]').trigger('click')
    expect(wrapper.findAll('[data-test="index-result"]')).toHaveLength(50)
    expect(wrapper.find('[data-test="index-letter-more"]').text()).toContain('2 more…')

    await wrapper.find('[data-test="index-letter-more"]').trigger('click')
    expect(wrapper.findAll('[data-test="index-result"]')).toHaveLength(52)
    expect(wrapper.find('[data-test="index-letter-more"]').exists()).toBe(false)

    await wrapper.find('[data-test="index-letter"][data-letter="B"]').trigger('click')
    expect(wrapper.findAll('[data-test="index-result"]')).toHaveLength(50)
    expect(wrapper.find('[data-test="index-letter-more"]').text()).toContain('2 more…')

    await wrapper.find('[data-test="index-letter-more"]').trigger('click')
    expect(wrapper.findAll('[data-test="index-result"]')).toHaveLength(52)
    await wrapper.find('[data-test="index-letter"][data-letter="B"]').trigger('click')
    expect(wrapper.findAll('[data-test="index-result"]')).toHaveLength(0)
    expect(wrapper.text()).toContain('Select a letter or search above.')

    await wrapper.find('[data-test="index-letter"][data-letter="A"]').trigger('click')
    expect(wrapper.findAll('[data-test="index-result"]')).toHaveLength(50)
    expect(wrapper.find('[data-test="index-letter-more"]').exists()).toBe(true)
  })

  it('renders hierarchical Index results with module labels and See also sets the query', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [
        { id: 'core', name: 'Core Rules', isCore: true },
        { id: 'exp', name: 'Arracourt', isCore: false, sortOrder: 1 },
      ],
      membership: makeMembership('sys1', { selected_module_id: 'exp' }),
      index: {
        core: [
          makeIndexEntry('core-fire', {
            module_id: 'core',
            term: 'Fire',
            definition: 'Core fire.',
            relations: { see_also: ['Movement'] },
          }),
          makeIndexEntry('core-fire-child', {
            module_id: 'core',
            term: 'Fire Attack',
            definition: 'Child fire.',
            parent_id: 'core-fire',
          }),
          makeIndexEntry('core-movement', {
            module_id: 'core',
            term: 'Movement',
            definition: 'Move through terrain.',
          }),
        ],
        exp: [
          makeIndexEntry('exp-fire', {
            module_id: 'exp',
            term: 'Fire',
            definition: 'Arracourt fire.',
          }),
        ],
      },
    })

    useShortcutStore().openSearch('index')
    const wrapper = mount(GlobalSearchOverlay, {
      global: {
        plugins: [pinia, buildRouter()],
        stubs: dialogStubs(),
      },
    })

    await wrapper.find('[data-test="index-letter"][data-letter="F"]').trigger('click')
    expect(wrapper.findAllComponents(IndexEntryResult)).toHaveLength(2)
    expect(wrapper.text()).toContain('Core Rules')
    expect(wrapper.text()).toContain('Arracourt')
    expect(wrapper.text()).toContain('Core fire.')
    expect(wrapper.text()).not.toContain('Child fire.')

    const coreRoot = wrapper
      .findAllComponents(IndexEntryResult)
      .find((result) => result.props('entry').id === 'core-fire')!
    await coreRoot.find('button').trigger('click')
    expect(wrapper.findAllComponents(IndexEntryResult)).toHaveLength(3)
    expect(wrapper.text()).toContain('Child fire.')

    const seeAlso = coreRoot.findAll('button').find((button) => button.text() === 'Movement')
    await seeAlso!.trigger('click')
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('Movement')
    expect(wrapper.text()).toContain('Move through terrain.')
    expect(wrapper.findAllComponents(IndexEntryResult)).toHaveLength(1)
  })
})

describe('GlobalSearchOverlay — content scopes', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    localStorage.clear()
  })

  it('restricts tables-tools to Tables, Sequence of Play, and Tools entries only', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      slug: 'asl',
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: { core: [rule('tables-rule', 'core', '1.1', 'Tables Rule')] },
      index: {
        core: [
          makeIndexEntry('tables-entry', {
            module_id: 'core',
            term: 'Tables Entry',
            definition: 'Tables definition.',
          }),
        ],
      },
      gameData: {
        core: [
          makeGameDatum('tables-data', {
            module_id: 'core',
            type: 'table',
            name: 'Tables Data',
            slug: 'tables-data',
          }),
          makeGameDatum('tables-sop', {
            module_id: 'core',
            type: 'sop',
            name: 'Tables Sequence of Play',
            slug: 'tables-sop',
            content: { title: 'Tables Sequence of Play' },
          }),
        ],
      },
    })
    useShortcutStore().openSearch('tables-tools')
    const wrapper = mountOverlay(pinia)

    expect(wrapper.find('[data-test="search-scope"]').text()).toBe('Tables & Tools')
    expect(wrapper.find('[data-test="index-letter-bar"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Type to search tables and tools…')

    await wrapper.find('input').setValue('tables')

    expect(wrapper.findAll('p').map((p) => p.text().trim())).toEqual([
      'Tables',
      'Sequence of Play',
      'Tools',
    ])
    expect(wrapper.find('[data-test="search-table-result"]').text()).toContain('Tables Data')
    expect(wrapper.find('[data-test="search-sop-result"]').text()).toContain(
      'Tables Sequence of Play',
    )
    expect(
      wrapper.find('[data-test="search-tool-result"][data-tool-id="tables"]').exists(),
    ).toBe(true)
    expect(wrapper.text()).not.toContain('Tables Rule')
    expect(wrapper.text()).not.toContain('Tables definition.')
    expect(wrapper.find('[data-test="search-tool-entry-result"]').exists()).toBe(false)

    useShortcutStore().overlayOpen = false
    await nextTick()
    expect(useShortcutStore().searchScope).toBe('all')
  })

  it('excludes published tool-entry groups from tables-tools', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      slug: 'asl',
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: { core: [rule('woods-rule', 'core', '1.1', 'Woods Rule')] },
      index: {
        core: [
          makeIndexEntry('woods-entry', {
            module_id: 'core',
            term: 'Woods Entry',
            definition: 'Woods definition.',
          }),
        ],
      },
      gameData: {
        core: [
          makeGameDatum('woods-table', {
            module_id: 'core',
            type: 'table',
            name: 'Woods Table',
            slug: 'woods-table',
          }),
        ],
      },
    })
    useShortcutStore().openSearch('tables-tools')
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('woods')

    expect(wrapper.find('[data-test="search-table-result"]').text()).toContain('Woods Table')
    expect(wrapper.text()).not.toContain('Woods Rule')
    expect(wrapper.text()).not.toContain('Woods definition.')
    expect(wrapper.find('[data-test="search-tool-entry-result"]').exists()).toBe(false)
  })

  it('shows only unit provider groups in units scope and never shows built-ins or BCS formations', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      slug: 'bcs',
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: { core: [rule('unit-rule', 'core', '1.1', 'Unit Rule')] },
      index: {
        core: [
          makeIndexEntry('unit-entry', {
            module_id: 'core',
            term: 'Unit Entry',
            definition: 'Unit definition.',
          }),
        ],
      },
      gameData: {
        core: [
          makeGameDatum('unit-table', {
            module_id: 'core',
            type: 'table',
            name: 'Unit Table',
            slug: 'unit-table',
          }),
          makeFormationDatum('formation-arracourt', { module_id: 'core' }),
        ],
      },
    })
    useShortcutStore().openSearch('units')
    const wrapper = mountOverlay(pinia)

    expect(wrapper.find('[data-test="search-scope"]').text()).toBe('Units')
    expect(wrapper.text()).toContain('No units available.')

    await wrapper.find('input').setValue('unit')

    expect(wrapper.text()).toContain('No results')
    expect(wrapper.text()).not.toContain('Unit Rule')
    expect(wrapper.text()).not.toContain('Unit Entry')
    expect(wrapper.find('[data-test="search-table-result"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="search-tool-entry-result"]').exists()).toBe(false)

    useShortcutStore().overlayOpen = false
    await nextTick()
    expect(useShortcutStore().searchScope).toBe('all')
    useShortcutStore().overlayOpen = true
    await nextTick()
    expect(wrapper.find('[data-test="search-scope"]').exists()).toBe(false)
  })

  it('resets tables-tools scope to all when the overlay closes', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
    })
    useShortcutStore().openSearch('tables-tools')
    const wrapper = mountOverlay(pinia)

    expect(wrapper.find('[data-test="search-scope"]').text()).toBe('Tables & Tools')
    useShortcutStore().overlayOpen = false
    await nextTick()
    expect(useShortcutStore().searchScope).toBe('all')
  })
})

describe('GlobalSearchOverlay — Tank Tool search entry', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    localStorage.clear()
  })

  interface TankUnitSeed {
    id: string
    type: 'vehicle' | 'ordnance'
    name: string
  }

  async function seedTankUnits(
    units: TankUnitSeed[],
    extras: {
      rules?: Record<string, Rule[]>
      index?: Record<string, IndexEntry[]>
      tables?: GameDatum[]
    } = {},
  ): Promise<void> {
    await seedSearch({
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      rules: extras.rules,
      index: extras.index,
      gameData: {
        core: [
          ...units.map((unit) =>
            makeGameDatum(unit.id, {
              module_id: 'core',
              type: unit.type,
              slug: unit.id,
              name: unit.name,
              content: (unit.type === 'vehicle'
                ? makeVehicleContent({ id: unit.id, name: unit.name })
                : makeOrdnanceContent({ id: unit.id, name: unit.name })) as unknown as Record<
                string,
                unknown
              >,
            }),
          ),
          ...(extras.tables ?? []),
        ],
      },
    })
  }

  async function seedTankSearch(types: Array<'vehicle' | 'ordnance'>): Promise<void> {
    await seedTankUnits(
      types.map((type, index) => ({
        id: `${type}-${index}`,
        type,
        name: type === 'vehicle' ? 'PzKpfw V Panther' : '88mm Gun',
      })),
    )
  }

  it('opens the Tank Tool from its search entry and closes the overlay', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedTankSearch(['ordnance'])
    const wrapper = mountOverlay(pinia)
    const panel = useGameDataPanelStore()
    panel.openSop()

    await wrapper.find('input').setValue('Tank')
    const result = wrapper.find('[data-test="search-tool-result"][data-tool-id="tank"]')
    expect(result.text()).toContain('Tank Tool')
    await result.trigger('click')

    expect(panel.tankToolOpen).toBe(true)
    expect(panel.sopOpen).toBe(false)
    expect(useShortcutStore().overlayOpen).toBe(false)
  })

  it('shows Vehicles and Ordnance groups in all scope and opens Reference on the chosen unit', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedTankUnits([
      { id: 'v-panther', type: 'vehicle', name: 'PzKpfw V Panther' },
      { id: 'o-bazooka', type: 'ordnance', name: 'Bazooka' },
    ])
    const wrapper = mountOverlay(pinia)
    const panel = useGameDataPanelStore()
    const tankStore = useTankToolStore()
    tankStore.setActiveView('calculator')
    tankStore.reference.searchQuery = 'tiger'
    tankStore.reference.typeFilter = 'ordnance'
    tankStore.reference.nation = 'German'

    await wrapper.find('input').setValue('panther')
    expect(wrapper.findAll('p').map((p) => p.text().trim())).toContain('Vehicles')
    expect(wrapper.text()).not.toContain('Bazooka')
    const result = wrapper.find(
      '[data-test="search-tool-entry-result"][data-entry-id="v-panther"]',
    )
    expect(result.text()).toContain('PzKpfw V Panther')
    await result.trigger('click')

    expect(panel.tankToolOpen).toBe(true)
    expect(tankStore.activeView).toBe('reference')
    expect(tankStore.reference).toEqual({
      searchQuery: '',
      typeFilter: null,
      nation: null,
      selectedUnitId: 'v-panther',
    })
    expect(useShortcutStore().overlayOpen).toBe(false)
  })

  it('shows only Vehicles and Ordnance groups in units scope', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedTankUnits(
      [
        { id: 'v-panther', type: 'vehicle', name: 'PzKpfw V Panther' },
        { id: 'o-bazooka', type: 'ordnance', name: 'Bazooka' },
      ],
      {
        rules: { core: [rule('rule-panther', 'core', '1.1', 'Panther Rule')] },
        index: {
          core: [
            makeIndexEntry('idx-panther', {
              module_id: 'core',
              term: 'Panther Entry',
              definition: 'Panther definition.',
            }),
          ],
        },
        tables: [
          makeGameDatum('table-panther', {
            module_id: 'core',
            type: 'table',
            name: 'Panther Table',
            slug: 'panther-table',
          }),
        ],
      },
    )
    useShortcutStore().openSearch('units')
    const wrapper = mountOverlay(pinia)

    expect(wrapper.find('[data-test="search-scope"]').text()).toBe('Units')
    expect(wrapper.text()).toContain('Type to search units…')

    await wrapper.find('input').setValue('panther')
    expect(wrapper.findAll('p').map((p) => p.text().trim())).toEqual(['Vehicles'])
    expect(
      wrapper
        .find('[data-test="search-tool-entry-result"][data-entry-id="v-panther"]')
        .text(),
    ).toContain('PzKpfw V Panther')
    expect(wrapper.text()).not.toContain('Panther Rule')
    expect(wrapper.text()).not.toContain('Panther Entry')
    expect(wrapper.text()).not.toContain('Panther Table')
    expect(wrapper.find('[data-test="search-tool-result"]').exists()).toBe(false)

    await wrapper.find('input').setValue('bazooka')
    expect(wrapper.findAll('p').map((p) => p.text().trim())).toEqual(['Ordnance'])
    const ordnance = wrapper.find(
      '[data-test="search-tool-entry-result"][data-entry-id="o-bazooka"]',
    )
    expect(ordnance.text()).toContain('Bazooka')
    await ordnance.trigger('click')

    expect(useGameDataPanelStore().tankToolOpen).toBe(true)
    expect(useTankToolStore().reference.selectedUnitId).toBe('o-bazooka')
    expect(useShortcutStore().overlayOpen).toBe(false)
  })
})

describe('GlobalSearchOverlay — Terrain Effects Chart search provider', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    localStorage.clear()
  })

  it('dispatches a Terrain result to the TEC target row, renders only its snippet, and closes the overlay', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch({
      slug: 'asl',
      modules: [{ id: 'core', isCore: true }],
      membership: makeMembership('sys1', { selected_module_id: null }),
      gameData: {
        core: [
          makeGameDatum('table-woods', {
            module_id: 'core',
            type: 'table',
            name: 'Woods Table',
            slug: 'woods-table',
          }),
        ],
      },
    })
    const wrapper = mountOverlay(pinia)
    const panel = useGameDataPanelStore()
    const terrainStore = useTerrainChartStore()
    terrainStore.setSearchQuery('old search')

    await wrapper.find('input').setValue('woods')
    const tableResult = wrapper.find('[data-test="search-table-result"]')
    expect(tableResult.text()).toContain('Woods Table')
    expect(tableResult.find('[data-test="search-result-snippet"]').exists()).toBe(false)
    const result = wrapper.find(
      '[data-test="search-tool-entry-result"][data-entry-id="b-woods"]',
    )
    expect(result.text()).toContain('Woods')
    expect(result.find('[data-test="search-result-snippet"]').text()).toBe('B · 13. · Woods')
    await result.trigger('click')

    expect(panel.terrainChartOpen).toBe(true)
    expect(terrainStore.selectedRowId).toBe('b-woods')
    expect(terrainStore.searchQuery).toBe('')
    expect(useShortcutStore().overlayOpen).toBe(false)
  })
})
