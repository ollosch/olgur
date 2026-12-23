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
import { useContentStore } from '@/stores/content'
import { useInteractionStore } from '@/stores/interaction'
import { useMembershipStore } from '@/stores/membership'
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
  modules?: { id: string; isCore?: boolean; sortOrder?: number }[]
  membership?: ReturnType<typeof makeMembership> | null
  rules?: Record<string, Rule[]>
  index?: Record<string, IndexEntry[]>
  gameData?: Record<string, GameDatum[]>
}

async function seedSearch(options: SeedSearchOptions = {}): Promise<void> {
  const moduleSpecs = options.modules ?? [{ id: 'mod1' }]
  await contentSource.seedSystem({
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

  it('excludes SOP and retired table game data from search results', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await seedSearch(defaultContent)
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('fire')

    const headings = wrapper.findAll('p').map((p) => p.text().trim())
    expect(headings).not.toContain('SOP')
    expect(headings).not.toContain('Tables')
    expect(wrapper.text()).not.toContain('Fire SOP')
    expect(wrapper.text()).not.toContain('Fire Table')
    expect(wrapper.text()).toContain('No results')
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
    const wrapper = mountOverlay(pinia, router)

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
    const wrapper = mountOverlay(pinia, router)

    await wrapper.find('input').setValue('broken')
    const broken = wrapper.find('a[data-rule-number="9.9"]')
    expect(broken.attributes('data-rule-disabled')).toBe('true')

    await broken.trigger('click')

    expect(push).not.toHaveBeenCalled()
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
    const wrapper = mountOverlay(pinia, router)

    await wrapper.find('input').setValue('range')
    const range = wrapper.find('a[data-rule-range="1.1-9.9"]')
    expect(range.attributes('data-rule-state')).toBe('unavailable')

    await range.trigger('click')

    expect(push).not.toHaveBeenCalled()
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
    const wrapper = mountOverlay(pinia, router)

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
