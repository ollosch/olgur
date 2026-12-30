import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('vue-sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

vi.mock('@/composables/useApi', async () =>
  (await import('./helpers/fakeContentSourceMocks')).useApiMock(),
)

vi.mock('@/lib/http', async (importOriginal) =>
  (await import('./helpers/fakeContentSourceMocks')).httpRequestMock(importOriginal),
)

vi.mock('@/stores/cacheStore', async () =>
  (await import('./helpers/fakeContentSourceMocks')).cacheStoreMock(),
)

import GlobalSearchOverlay from '@/components/GlobalSearchOverlay.vue'
import TablePicker from '@/tools/table/components/TablePicker.vue'
import TableSurface from '@/tools/table/components/TableSurface.vue'
import { searchTables } from '@/tools/table/lib/tableSearch'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useMembershipStore } from '@/stores/membership'
import { useOnline } from '@/composables/useOnline'
import { dialogStubs } from './helpers/dialogStubs'
import { installViewportMatchMedia } from './helpers/responsiveMedia'
import {
  contentSource,
  createTestRouter,
  makeGameDatum,
  makeMembership,
  makeRule,
} from './helpers/fakeContentSource'
import type { GameDatum } from '@/types/domain'
import type { TableDocument } from '@/tools/table/types'

function toHitContent(): TableDocument {
  return {
    title: 'C3 To Hit Table',
    notes: [{ id: 'critical-hits', text: 'C3.7 Critical Hits. {{L:C3.7}}' }],
    buckets: [{ id: 'drm', label: 'DRM', type: 'additive' }],
    blocks: [
      {
        id: 'c3-hit',
        kind: 'grid',
        title: 'C3 TO HIT TABLE',
        columns: ['range-0-6', 'range-gt-54'],
        header: [
          {
            label: 'Target Type / Range',
            cells: [
              { col: 'range-0-6', value: '0-6' },
              { col: 'range-gt-54', value: '> 54' },
            ],
          },
        ],
        rows: [
          {
            id: 'vehicle',
            label: 'Vehicle',
            cells: ['10', { value: '2', refs: ['critical-hits'] }],
          },
        ],
      },
      {
        id: 'firer-drm',
        kind: 'modifier_list',
        title: 'C5 FIRER-BASED HIT DETERMINATION DRM',
        columns: [
          { field: 'label', label: 'Case / Cause' },
          { field: 'value', label: 'DRM' },
        ],
        entries: [
          {
            id: 'pinned',
            label: 'D. Pinned Firer ({{L:C5.4}})',
            value: '+2',
            bucket: 'drm',
            amount: 2,
          },
          {
            id: 'case-a',
            label: 'A. Firer outside CA per hexspine changed',
            value: 'T +1 / ST +2 / NT +3',
            bucket: 'drm',
            manual: true,
          },
          {
            id: 'case-c',
            label: 'C. Bounding Firer',
            value: 'Case B plus [Stabilized Gun: +1] [T/ST: +2] [NT: +3]',
          },
        ],
      },
    ],
  }
}

function makeToHitDatum(id = 'table-to-hit'): GameDatum {
  return makeGameDatum(id, {
    module_id: 'mod1',
    type: 'table',
    slug: 'to-hit',
    name: 'C3 To Hit Table',
    content: toHitContent() as unknown as Record<string, unknown>,
  })
}

function makeOtherTableDatum(id: string, slug: string, name: string): GameDatum {
  return makeGameDatum(id, {
    module_id: 'mod1',
    type: 'table',
    slug,
    name,
    content: {
      title: name,
      notes: [],
      buckets: [],
      blocks: [
        {
          id: 'reference',
          kind: 'modifier_list',
          title: name,
          columns: [
            { field: 'label', label: 'Modifier' },
            { field: 'value', label: 'Value' },
          ],
          entries: [{ id: `${slug}-entry`, label: name, value: '—' }],
        },
      ],
    } as unknown as Record<string, unknown>,
  })
}

const activeTables = () => [
  makeOtherTableDatum('table-ambush', 'ambush', 'A11.4 Ambush'),
  makeOtherTableDatum('table-ift', 'ift', 'A7 Infantry Fire Table (IFT)'),
  makeToHitDatum(),
]

describe('To Hit Basic Table', () => {
  beforeEach(() => {
    localStorage.clear()
    contentSource.reset()
    setActivePinia(createPinia())
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('matches the To Hit table by name and slug and opens it from the Table picker alongside other active Tables', async () => {
    const tables = activeTables()

    expect(searchTables(tables, 'to-hit').map((table) => table.slug)).toEqual(['to-hit'])
    expect(searchTables(tables, 'to hit').map((table) => table.slug)).toEqual(['to-hit'])
    expect(searchTables(tables, 'c3').map((table) => table.slug)).toEqual(['to-hit'])
    expect(searchTables(tables, '').map((table) => table.name)).toEqual([
      'A11.4 Ambush',
      'A7 Infantry Fire Table (IFT)',
      'C3 To Hit Table',
    ])

    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(TablePicker, {
      props: {
        modelValue: 'table-ambush',
        tables,
        selectedTable: tables[0]!,
      },
      global: { plugins: [pinia] },
    })

    const input = wrapper.find('[data-test="table-picker-input"]')
    await input.trigger('focus')
    await nextTick()
    expect(wrapper.findAll('[role="option"]')).toHaveLength(3)
    expect(wrapper.find('[data-test="table-picker-count"]').text()).toBe('3 tables')

    await input.setValue('to-hit')
    await nextTick()
    const option = wrapper.find('[role="option"][data-table-slug="to-hit"]')
    expect(option.exists()).toBe(true)
    expect(option.text()).toContain('C3 To Hit Table')
    await option.trigger('click')
    await nextTick()

    expect(wrapper.emitted('update:modelValue')).toEqual([['table-to-hit']])
    expect(wrapper.emitted('select')).toEqual([[tables[2]]])
  })

  it('finds the To Hit table in global search by name or slug and opens it in the Table surface', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await contentSource.seedSystem({
      modules: [
        {
          id: 'core',
          isCore: true,
          permissions: { 'content.view_draft': true, 'content.view_released': false },
        },
      ],
    })
    useMembershipStore().setMembership('sys1', makeMembership('sys1', { selected_module_id: null }))
    contentSource.seedDraftContent({
      moduleId: 'core',
      gameData: [
        makeOtherTableDatum('table-ambush', 'ambush', 'A11.4 Ambush'),
        makeOtherTableDatum('table-ift', 'ift', 'A7 Infantry Fire Table (IFT)'),
        {
          ...makeToHitDatum(),
          module_id: 'core',
        },
      ],
    })
    await useContentStore().fetchGameData('sys1', 'core')

    const wrapper = mount(GlobalSearchOverlay, {
      global: {
        plugins: [
          pinia,
          createTestRouter([{ path: '/', name: 'home', component: { template: '<div />' } }]),
        ],
        stubs: dialogStubs(),
      },
    })

    await wrapper.find('input').setValue('to hit')
    await nextTick()
    const byName = wrapper.find('[data-test="search-table-result"]')
    expect(byName.exists()).toBe(true)
    expect(byName.text()).toContain('C3 To Hit Table')

    await wrapper.find('input').setValue('to-hit')
    await nextTick()
    const result = wrapper.find('[data-test="search-table-result"]')
    expect(result.exists()).toBe(true)
    expect(result.text()).toContain('C3 To Hit Table')
    await result.trigger('click')
    await flushPromises()

    expect(useGameDataPanelStore().tableOpen).toBe(true)
    expect(useGameDataPanelStore().selectedTableId).toBe('table-to-hit')
  })

  it('renders To Hit grids passively with literal and manual Modifiers through the generic surface', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    await contentSource.seedSystem({
      modules: [{ id: 'mod1', isCore: true, permissions: { 'content.view_draft': true } }],
    })
    contentSource.seedDraftContent({
      moduleId: 'mod1',
      rules: [
        makeRule('rule-c3-7', { module_id: 'mod1', number: 'C3.7', title: 'Critical Hits', content: '' }),
        makeRule('rule-c5-4', { module_id: 'mod1', number: 'C5.4', title: 'Pinned Firer', content: '' }),
      ],
    })
    await useContentStore().fetchRules('sys1', 'mod1')

    const wrapper = mount(
      defineComponent({
        components: { TableSurface },
        setup: () => ({ table: ref(makeToHitDatum()), tables: activeTables() }),
        template: `<TableSurface :table="table" :open="true" :tables="tables" />`,
      }),
      {
        global: { plugins: [pinia], stubs: dialogStubs() },
      },
    )
    await flushPromises()

    const panel = wrapper.find('[data-test="table-panel"]')
    const grid = panel.find('[data-table-block][data-block-id="c3-hit"]')
    expect(grid.find('[data-entry-toggle]').exists()).toBe(false)
    expect(grid.find('input').exists()).toBe(false)
    expect(grid.find('tr[data-grid-row-id="vehicle"] td[data-grid-col="range-0-6"]').text()).toBe('10')

    const pinned = panel.find('[data-entry-id="pinned"] [data-entry-toggle]')
    expect(pinned.attributes('aria-pressed')).toBe('false')
    expect(pinned.attributes('aria-label')).toContain('Pinned Firer')
    expect(pinned.attributes('aria-label')).toContain('+2')
    const caseA = panel.find('[data-entry-id="case-a"] [data-entry-manual-input]')
    expect(caseA.attributes('type')).toBe('number')
    expect(caseA.attributes('aria-label')).toContain('Firer outside CA per hexspine changed')
    const passive = panel.find('[data-entry-id="case-c"]')
    expect(passive.find('[data-entry-toggle]').exists()).toBe(false)
    expect(passive.find('input').exists()).toBe(false)

    const summary = panel.find('[data-table-summary]')
    expect(summary.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('0')
    const live = panel.find('[data-table-summary-live]')
    expect(live.attributes('aria-live')).toBe('polite')

    await pinned.trigger('click')
    expect(summary.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('+2')
    await caseA.setValue('3')
    expect(summary.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('+5')
    expect(live.text()).toContain('DRM +5')

    await summary.find('[data-table-clear]').trigger('click')
    expect(summary.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('0')
    expect(pinned.attributes('aria-pressed')).toBe('false')
    expect((caseA.element as HTMLInputElement).value).toBe('')
    expect(panel.find('[data-note-id="critical-hits"] a[data-rule-number="C3.7"]').exists()).toBe(true)
  })
})
