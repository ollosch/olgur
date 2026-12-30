import { describe, expect, it, vi, beforeEach } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { dialogStubs } from './helpers/dialogStubs'

vi.mock('@/composables/useApi', async () =>
  (await import('./helpers/fakeContentSourceMocks')).useApiMock(),
)

vi.mock('@/lib/http', async (importOriginal) =>
  (await import('./helpers/fakeContentSourceMocks')).httpRequestMock(importOriginal),
)

vi.mock('@/stores/cacheStore', async () =>
  (await import('./helpers/fakeContentSourceMocks')).cacheStoreMock(),
)

interface MockPublishedEntry {
  id: string
  label: string
  target: { toolId: string; entryId: string }
}

interface MockPublishedGroup {
  id: string
  label: string
  entries: MockPublishedEntry[]
}

interface MockPublishedGroupFilter {
  intent?: string
}

const registryState = vi.hoisted(() => ({
  intentGroups: [] as MockPublishedGroup[],
  otherGroups: [] as MockPublishedGroup[],
  intents: [] as string[],
  publishedGroupFilters: [] as Array<MockPublishedGroupFilter | undefined>,
}))

vi.mock('@/composables/useSearchToolRegistry', async () => {
  const { BUILT_IN_SEARCH_PROVIDERS } = await import('@/lib/search')
  return {
    useSearchToolRegistry: () => ({
      providers: BUILT_IN_SEARCH_PROVIDERS,
      toolEntries: () => [
        {
          id: 'tables',
          label: 'Tables',
          names: ['Tables'],
          target: { kind: 'tool' as const, toolId: 'tables' },
        },
      ],
      publishedGroups: (filter?: MockPublishedGroupFilter): MockPublishedGroup[] => {
        registryState.publishedGroupFilters.push(filter)
        if (filter?.intent === 'units') return registryState.intentGroups
        return [...registryState.intentGroups, ...registryState.otherGroups]
      },
      availableIntents: () => registryState.intents,
      performAction: () => false,
    }),
  }
})

import GlobalSearchOverlay from '@/components/GlobalSearchOverlay.vue'
import { useMembershipStore } from '@/stores/membership'
import { useShortcutStore } from '@/stores/shortcut'
import { useContentStore } from '@/stores/content'
import {
  contentSource,
  createTestRouter,
  makeGameDatum,
  makeIndexEntry,
  makeMembership,
  makeRule,
} from './helpers/fakeContentSource'
import type { ModulePermissions } from '@/types/domain'

const draftReader: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.view_released': false,
}

function unitGroup(): MockPublishedGroup {
  return {
    id: 'tank',
    label: 'Vehicles',
    entries: [
      {
        id: 'panther',
        label: 'PzKpfw V Panther',
        target: { toolId: 'tank', entryId: 'panther' },
      },
    ],
  }
}

function otherGroup(): MockPublishedGroup {
  return {
    id: 'terrain',
    label: 'Terrain',
    entries: [
      {
        id: 'terrain-panther',
        label: 'Panther Terrain',
        target: { toolId: 'terrain-chart', entryId: 'panther-woods' },
      },
    ],
  }
}

async function seedSearch(pinia: ReturnType<typeof createPinia>): Promise<void> {
  setActivePinia(pinia)
  await contentSource.seedSystem({
    modules: [{ id: 'core', isCore: true, permissions: draftReader }],
  })
  useMembershipStore().setMembership(
    'sys1',
    makeMembership('sys1', { selected_module_id: null }),
  )
  const store = useContentStore()
  contentSource.seedDraftContent({
    moduleId: 'core',
    rules: [makeRule('rule-1', { module_id: 'core', number: '1.1', title: 'Panther Rule' })],
    index: [
      makeIndexEntry('entry-1', {
        module_id: 'core',
        term: 'Panther Entry',
        definition: 'Panther definition.',
      }),
    ],
    gameData: [
      makeGameDatum('table-1', {
        module_id: 'core',
        type: 'table',
        name: 'Panther Table',
        slug: 'panther-table',
      }),
    ],
  })
  await Promise.all([
    store.fetchRules('sys1', 'core'),
    store.fetchIndexEntries('sys1', 'core'),
    store.fetchGameData('sys1', 'core'),
  ])
}

function mountOverlay(pinia: ReturnType<typeof createPinia>) {
  return mount(GlobalSearchOverlay, {
    global: {
      plugins: [
        pinia,
        createTestRouter([{ path: '/', name: 'home', component: { template: '<div />' } }]),
      ],
      stubs: dialogStubs(),
    },
  })
}

describe('GlobalSearchOverlay — scoped provider intents', () => {
  beforeEach(() => {
    contentSource.reset()
    localStorage.clear()
    registryState.intentGroups = []
    registryState.otherGroups = []
    registryState.intents = []
    registryState.publishedGroupFilters = []
  })

  it('shows only unit-intent published groups in units scope', async () => {
    const pinia = createPinia()
    await seedSearch(pinia)
    registryState.intents = ['units']
    registryState.intentGroups = [unitGroup()]
    registryState.otherGroups = [otherGroup()]

    useShortcutStore().openSearch('units')
    const wrapper = mountOverlay(pinia)

    expect(wrapper.find('[data-test="search-scope"]').text()).toBe('Units')
    expect(wrapper.text()).toContain('Type to search units…')

    await wrapper.find('input').setValue('panther')

    expect(wrapper.findAll('p').map((p) => p.text().trim())).toEqual(['Vehicles'])
    expect(
      wrapper
        .find('[data-test="search-tool-entry-result"][data-entry-id="panther"]')
        .text(),
    ).toContain('PzKpfw V Panther')
    expect(wrapper.text()).not.toContain('Panther Terrain')
    expect(wrapper.text()).not.toContain('Panther Table')
    expect(wrapper.text()).not.toContain('Panther Entry')
    expect(wrapper.text()).not.toContain('Panther Rule')
    expect(registryState.publishedGroupFilters).toContainEqual({ intent: 'units' })
    expect(registryState.publishedGroupFilters).not.toContainEqual(undefined)

    useShortcutStore().overlayOpen = false
    await nextTick()
    expect(useShortcutStore().searchScope).toBe('all')
  })

  it('includes unit and other published groups in all scope and excludes all published groups from tables-tools', async () => {
    const pinia = createPinia()
    await seedSearch(pinia)
    registryState.intents = ['units']
    registryState.intentGroups = [unitGroup()]
    registryState.otherGroups = [otherGroup()]

    useShortcutStore().openSearch('all')
    const wrapper = mountOverlay(pinia)

    await wrapper.find('input').setValue('panther')

    expect(wrapper.findAll('[data-test="search-tool-entry-result"]')).toHaveLength(2)
    expect(wrapper.text()).toContain('PzKpfw V Panther')
    expect(wrapper.text()).toContain('Panther Terrain')
    expect(wrapper.text()).toContain('Panther Table')
    expect(wrapper.text()).toContain('Panther Entry')
    expect(wrapper.text()).toContain('Panther Rule')

    useShortcutStore().openSearch('tables-tools')
    await nextTick()

    expect(wrapper.find('[data-test="search-scope"]').text()).toBe('Tables & Tools')
    expect(wrapper.find('[data-test="search-table-result"]').text()).toContain(
      'Panther Table',
    )
    expect(wrapper.find('[data-test="search-tool-entry-result"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('PzKpfw V Panther')
    expect(wrapper.text()).not.toContain('Panther Terrain')
    expect(wrapper.text()).not.toContain('Panther Entry')
    expect(wrapper.text()).not.toContain('Panther Rule')
  })
})
