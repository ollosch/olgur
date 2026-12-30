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
} from './helpers/fakeContentSource'
import type { GameDatum } from '@/types/domain'
import type { TableDocument } from '@/tools/table/types'

function toKillContent(): TableDocument {
  return {
    title: 'To Kill Table',
    notes: [],
    buckets: [{ id: 'modifier', label: 'Modifier total', type: 'additive' }],
    blocks: [
      {
        id: 'reference-grid',
        kind: 'grid',
        title: 'Reference',
        columns: ['column-a'],
        header: [{ label: 'Column', cells: [{ col: 'column-a', value: 'A' }] }],
        rows: [{ id: 'row-a', label: 'Row', cells: ['sample'] }],
      },
      {
        id: 'modifiers',
        kind: 'modifier_list',
        title: 'Modifiers',
        columns: [
          { field: 'label', label: 'Modifier' },
          { field: 'value', label: 'Value' },
        ],
        entries: [
          {
            id: 'literal-entry',
            label: 'Literal modifier',
            value: '+1',
            bucket: 'modifier',
            amount: 1,
          },
          {
            id: 'manual-entry',
            label: 'Manual modifier',
            value: 'Manual value',
            bucket: 'modifier',
            manual: true,
          },
          {
            id: 'passive-entry',
            label: 'Passive entry',
            value: 'Reference',
          },
        ],
      },
    ],
  }
}

function makeToKillDatum(id = 'table-to-kill'): GameDatum {
  return makeGameDatum(id, {
    module_id: 'mod1',
    type: 'table',
    slug: 'to-kill',
    name: 'To Kill Table',
    content: toKillContent() as unknown as Record<string, unknown>,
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
  makeOtherTableDatum('table-a', 'table-a', 'Alpha Table'),
  makeOtherTableDatum('table-b', 'table-b', 'Beta Table'),
  makeOtherTableDatum('table-c', 'table-c', 'Gamma Table'),
  makeToKillDatum(),
]

describe('To Kill Basic Table', () => {
  beforeEach(() => {
    localStorage.clear()
    contentSource.reset()
    setActivePinia(createPinia())
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('matches the to-kill table by name and slug and opens it from the Table picker alongside other active Tables', async () => {
    const tables = activeTables()

    expect(searchTables(tables, 'to-kill').map((table) => table.slug)).toEqual(['to-kill'])
    expect(searchTables(tables, 'to kill').map((table) => table.slug)).toEqual(['to-kill'])
    expect(searchTables(tables, '').map((table) => table.name)).toEqual([
      'Alpha Table',
      'Beta Table',
      'Gamma Table',
      'To Kill Table',
    ])

    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(TablePicker, {
      props: {
        modelValue: 'table-a',
        tables,
        selectedTable: tables[0]!,
      },
      global: { plugins: [pinia] },
    })

    const input = wrapper.find('[data-test="table-picker-input"]')
    await input.trigger('focus')
    await nextTick()
    expect(wrapper.findAll('[role="option"]')).toHaveLength(4)
    expect(wrapper.find('[data-test="table-picker-count"]').text()).toBe('4 tables')

    await input.setValue('to-kill')
    await nextTick()
    const option = wrapper.find('[role="option"][data-table-slug="to-kill"]')
    expect(option.exists()).toBe(true)
    await option.trigger('click')
    await nextTick()

    expect(wrapper.emitted('update:modelValue')).toEqual([['table-to-kill']])
    expect(wrapper.emitted('select')).toEqual([[tables[3]]])
  })

  it('finds the to-kill table in global search by name or slug and opens the Table surface', async () => {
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
        makeOtherTableDatum('table-a', 'table-a', 'Alpha Table'),
        makeOtherTableDatum('table-b', 'table-b', 'Beta Table'),
        makeOtherTableDatum('table-c', 'table-c', 'Gamma Table'),
        {
          ...makeToKillDatum(),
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

    await wrapper.find('input').setValue('to kill')
    await nextTick()
    const byName = wrapper.find('[data-test="search-table-result"]')
    expect(byName.exists()).toBe(true)
    expect(byName.text()).toContain('To Kill Table')

    await wrapper.find('input').setValue('to-kill')
    await nextTick()
    const result = wrapper.find('[data-test="search-table-result"]')
    expect(result.exists()).toBe(true)
    await result.trigger('click')
    await flushPromises()

    expect(useGameDataPanelStore().tableOpen).toBe(true)
    expect(useGameDataPanelStore().selectedTableId).toBe('table-to-kill')
  })

  it('renders generic Table blocks and literal/manual additive Modifiers', async () => {
    installViewportMatchMedia(1600)
    const pinia = createPinia()
    setActivePinia(pinia)
    const table = ref(makeToKillDatum())
    const wrapper = mount(
      defineComponent({
        components: { TableSurface },
        setup: () => ({ table, tables: activeTables() }),
        template: `<TableSurface :table="table" :open="true" :tables="tables" />`,
      }),
      {
        global: {
          plugins: [pinia],
          stubs: dialogStubs(),
        },
      },
    )
    await flushPromises()

    const panel = wrapper.find('[data-test="table-panel"]')
    expect(panel.find('[data-table-title]').text()).toBe('To Kill Table')
    expect(panel.findAll('[data-table-block]').map((block) => block.attributes('data-block-id'))).toEqual([
      'reference-grid',
      'modifiers',
    ])

    const grid = panel.find('[data-table-block][data-block-id="reference-grid"]')
    expect(grid.find('tr[data-grid-row-id="row-a"] td[data-grid-col="column-a"]').text()).toBe('sample')
    expect(grid.find('[data-entry-toggle]').exists()).toBe(false)
    expect(grid.find('input').exists()).toBe(false)

    const summary = panel.find('[data-table-summary]')
    expect(summary.find('[data-bucket-id="modifier"] [data-bucket-total]').text()).toBe('0')
    const live = panel.find('[data-table-summary-live]')
    expect(live.attributes('aria-live')).toBe('polite')

    const modifiers = panel.find('[data-table-block][data-block-id="modifiers"]')
    const literal = modifiers.find('[data-entry-id="literal-entry"]')
    const literalToggle = literal.find('[data-entry-toggle]')
    expect(literalToggle.attributes('aria-pressed')).toBe('false')
    expect(literalToggle.attributes('aria-label')).toContain('Literal modifier')
    expect(literalToggle.attributes('aria-label')).toContain('+1')

    await literalToggle.trigger('click')
    expect(literalToggle.attributes('aria-pressed')).toBe('true')
    expect(summary.find('[data-bucket-id="modifier"] [data-bucket-total]').text()).toBe('+1')
    expect(live.text()).toContain('Modifier total +1')

    await literalToggle.trigger('click')
    expect(literalToggle.attributes('aria-pressed')).toBe('false')
    expect(summary.find('[data-bucket-id="modifier"] [data-bucket-total]').text()).toBe('0')

    const manual = modifiers.find('[data-entry-id="manual-entry"]')
    expect(manual.find('[data-entry-toggle]').exists()).toBe(false)
    const manualInput = manual.find('[data-entry-manual-input]')
    expect(manualInput.attributes('type')).toBe('number')
    expect(manualInput.attributes('step')).toBe('1')
    expect(manualInput.attributes('aria-label')).toContain('Manual modifier')
    expect(manualInput.attributes('aria-label')).toContain('Modifier total')

    await manualInput.setValue('2')
    expect(summary.find('[data-bucket-id="modifier"] [data-bucket-total]').text()).toBe('+2')
    await manualInput.setValue('-5')
    expect(summary.find('[data-bucket-id="modifier"] [data-bucket-total]').text()).toBe('-5')
    await manualInput.setValue('0')
    expect(summary.find('[data-bucket-id="modifier"] [data-bucket-total]').text()).toBe('0')

    const passive = modifiers.find('[data-entry-id="passive-entry"]')
    expect(passive.find('[data-entry-toggle]').exists()).toBe(false)
    expect(passive.find('input').exists()).toBe(false)

    await literalToggle.trigger('click')
    await manualInput.setValue('2')
    expect(summary.find('[data-bucket-id="modifier"] [data-bucket-total]').text()).toBe('+3')
    await summary.find('[data-table-clear]').trigger('click')
    expect(summary.find('[data-bucket-id="modifier"] [data-bucket-total]').text()).toBe('0')
    expect((manualInput.element as HTMLInputElement).value).toBe('')
    expect(literalToggle.attributes('aria-pressed')).toBe('false')
    expect(live.text()).toContain('Modifier total 0')
  })
})
