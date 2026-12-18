import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import type { Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

vi.mock('vue-sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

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

import TableSurface from '@/components/game-data/TableSurface.vue'
import SystemView from '@/views/SystemView.vue'
import { useAuthStore } from '@/stores/auth'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useMembershipStore } from '@/stores/membership'
import { useOnline } from '@/composables/useOnline'
import { dialogStubs } from './helpers/dialogStubs'
import { installViewportMatchMedia } from './helpers/responsiveMedia'
import {
  contentSource,
  makeGameDatum,
  makeMembership,
  makeRule,
} from './helpers/fakeContentSource'
import type { GameDatum } from '@/types/domain'
import type { TableDocument } from '@/types/table'

const ambushContent: TableDocument = {
  title: 'A11.4 Ambush',
  notes: [],
  blocks: [
    {
      id: 'drm',
      kind: 'modifier_list',
      title: '< enemy dr by at least 3 (by at least 2 if non-illuminated ATTACKER at night)',
      columns: [
        { field: 'value', label: 'drm' },
        { field: 'label', label: 'Cause' },
      ],
      entries: [
        { id: 'cavalry', label: 'Cavalry, vehicle, pillbox', value: '+2' },
        { id: 'leadership', label: 'Leadership if not alone', value: '+x' },
        { id: 'concealed', label: 'Concealed', value: '-2' },
      ],
    },
  ],
}

function makeAmbushDatum(id = 'table-ambush'): GameDatum {
  return makeGameDatum(id, {
    module_id: 'core',
    type: 'table',
    slug: 'ambush',
    name: 'A11.4 Ambush',
    content: ambushContent as unknown as Record<string, unknown>,
  })
}

function mountSurface(options: { pinia?: Pinia; open?: boolean; table?: GameDatum } = {}) {
  const pinia = options.pinia ?? createPinia()
  setActivePinia(pinia)
  const open = ref(options.open ?? true)
  const table = ref(options.table ?? makeAmbushDatum())

  const wrapper = mount(
    defineComponent({
      components: { TableSurface },
      setup: () => ({ open, table }),
      template: `<TableSurface :table="table" :open="open" @close="open = false" />`,
    }),
    {
      global: {
        plugins: [pinia],
        stubs: { ...dialogStubs() },
      },
    },
  )
  return { wrapper, open, table, pinia }
}

describe('TableSurface', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('docks as a right panel above 1500px and closes from its control', async () => {
    installViewportMatchMedia(1600)
    const { wrapper, open } = mountSurface()

    const panel = wrapper.find('[data-test="table-panel"]')
    expect(panel.exists()).toBe(true)
    expect(wrapper.find('[data-test="table-modal"]').exists()).toBe(false)
    expect(panel.find('[data-test="table-panel-title"]').text()).toBe('A11.4 Ambush')
    expect(panel.text()).toContain('Cavalry, vehicle, pillbox')
    expect(panel.text()).toContain('+2')

    await panel.find('[data-test="table-panel-close"]').trigger('click')
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)
  })

  it('opens as a full-screen modal at 1500px or narrower and reports dialog close', async () => {
    installViewportMatchMedia(1200)
    const { wrapper, open } = mountSurface()

    const modal = wrapper.find('[data-test="table-modal"]')
    expect(modal.exists()).toBe(true)
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)
    expect(modal.text()).toContain('A11.4 Ambush')

    wrapper.findComponent({ name: 'Dialog' }).vm.$emit('update:open', false)
    await nextTick()
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="table-modal"]').exists()).toBe(false)
  })
})

describe('SystemView minimal table surface', () => {
  beforeEach(() => {
    localStorage.clear()
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('opens the imported Ambush table from the Tables toolbar picker and closes it', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
    useMembershipStore().setMembership('sys1', makeMembership('sys1', {}))
    const permissions = {
      'content.view_draft': true,
      'content.view_released': false,
    }
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [{ id: 'core', isCore: true, sortOrder: 0, permissions }],
    })
    contentSource.seedDraftContent({
      moduleId: 'core',
      rules: [makeRule('core-1', { module_id: 'core', number: '1.1', title: 'Rule 1.1', content: '' })],
      gameData: [makeAmbushDatum()],
    })

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        {
          path: '/systems/:systemId',
          name: 'system',
          component: SystemView,
          children: [
            {
              path: 'rule/:ruleId',
              name: 'system-rule',
              component: { template: '<div />' },
            },
          ],
        },
      ],
    })
    await router.push('/systems/sys1')
    await router.isReady()

    const wrapper = mount(
      defineComponent({
        template: '<router-view />',
      }),
      {
        global: {
          plugins: [pinia, router],
          stubs: {
            ...dialogStubs(),
            LeftPanelContent: true,
            VersionStatusBadge: true,
          },
        },
      },
    )
    await flushPromises()

    expect(useContentStore().activeTables.map((table) => table.slug)).toEqual(['ambush'])
    expect(wrapper.find('[data-test="tables-toc"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="table-open"]').exists()).toBe(false)

    const button = wrapper.find('[data-test="tables-toolbar-button"]')
    expect(button.exists()).toBe(true)
    expect(button.attributes('title')).toBe('Tables')

    await button.trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="table-picker-dialog"]').exists()).toBe(true)
    await wrapper.find('[data-test="table-picker-search"]').setValue('amb')
    await wrapper.find('[data-test="table-picker-item"][data-table-slug="ambush"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-test="table-picker-dialog"]').exists()).toBe(false)
    expect(useGameDataPanelStore().openTableId).toBe('table-ambush')
    const panel = wrapper.find('[data-test="table-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.find('[data-table-title]').text()).toBe('A11.4 Ambush')
    expect(panel.text()).toContain('Cavalry, vehicle, pillbox')
    expect(panel.text()).toContain('+x')

    await panel.find('[data-test="table-panel-close"]').trigger('click')
    await flushPromises()
    expect(useGameDataPanelStore().openTableId).toBeNull()
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('uses one shared tool surface and replaces SOP with a table and back', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().user = {
      id: 'user1',
      name: 'Test User',
      email: 'test@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
    useMembershipStore().setMembership('sys1', makeMembership('sys1', {}))
    const permissions = {
      'content.view_draft': true,
      'content.view_released': false,
    }
    const sopDatum = makeGameDatum('sop-1', {
      module_id: 'core',
      type: 'sop',
      slug: 'asop',
      name: 'Portable Sequence of Play',
      content: { title: 'Portable Sequence of Play', phases: [] },
    })
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [{ id: 'core', isCore: true, sortOrder: 0, permissions }],
    })
    contentSource.seedDraftContent({
      moduleId: 'core',
      rules: [makeRule('core-1', { module_id: 'core', number: '1.1', title: 'Rule 1.1', content: '' })],
      gameData: [sopDatum, makeAmbushDatum()],
    })

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        {
          path: '/systems/:systemId',
          name: 'system',
          component: SystemView,
          children: [
            {
              path: 'rule/:ruleId',
              name: 'system-rule',
              component: { template: '<div />' },
            },
          ],
        },
      ],
    })
    await router.push('/systems/sys1')
    await router.isReady()

    const wrapper = mount(
      defineComponent({
        template: '<router-view />',
      }),
      {
        global: {
          plugins: [pinia, router],
          stubs: {
            ...dialogStubs(),
            LeftPanelContent: true,
            VersionStatusBadge: true,
          },
        },
      },
    )
    await flushPromises()

    const sopButton = wrapper.find('[data-test="sop-toolbar-button"]')
    expect(sopButton.exists()).toBe(true)
    await sopButton.trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-tool-surface]')).toHaveLength(1)

    await wrapper.find('[data-test="tables-toolbar-button"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-test="table-picker-item"][data-table-slug="ambush"]').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('[data-tool-surface]')).toHaveLength(1)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(true)
    expect(useGameDataPanelStore().sopOpen).toBe(false)
    expect(useGameDataPanelStore().openTableId).toBe('table-ambush')

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('[data-tool-surface]')).toHaveLength(1)
    expect(wrapper.find('[data-test="table-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(useGameDataPanelStore().openTableId).toBeNull()
    expect(useGameDataPanelStore().sopOpen).toBe(true)

    wrapper.unmount()
  })
})
