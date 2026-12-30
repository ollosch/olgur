import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import TablePicker from '@/tools/table/components/TablePicker.vue'
import { searchTables } from '@/tools/table/lib/tableSearch'
import { makeGameDatum } from './helpers/fakeContentSource'
import type { GameDatum } from '@/types/domain'

function makeTable(id: string, name: string, slug: string): GameDatum {
  return makeGameDatum(id, {
    module_id: 'core',
    type: 'table',
    slug,
    name,
    content: { title: name, notes: [], buckets: [], blocks: [] },
  })
}

const tables = [
  makeTable('t-camo', 'Camouflaged Fire', 'camouflaged-fire'),
  makeTable('t-fire-table', 'Fire Table', 'ift'),
  makeTable('t-fire', 'Fire', 'fire'),
  makeTable('t-another', 'Another Fire', 'another'),
  makeTable('t-slug', 'Slugmatcher', 'fire-slug'),
  makeTable('t-other', 'Other Chart', 'other'),
]

function mountPicker(
  props: Partial<{
    modelValue: string | null
    tables: readonly GameDatum[]
    selectedTable: GameDatum | null
    label: string
    placeholder: string
    emptyMessage: string
    noResultsMessage: string
    testId: string
  }> = {},
) {
  const pinia = createPinia()
  setActivePinia(pinia)
  return mount(TablePicker, {
    props: {
      modelValue: 't-fire-table',
      tables,
      selectedTable: null,
      ...props,
    },
    global: { plugins: [pinia] },
  })
}

function mountControlledPicker(initialValue: string | null = null) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const value = ref<string | null>(initialValue)
  const selectedTable = computed(
    () => tables.find((table) => table.id === value.value) ?? null,
  )
  const wrapper = mount(
    defineComponent({
      components: { TablePicker },
      setup: () => ({ value, selectedTable, tables }),
      template: `
        <TablePicker
          v-model="value"
          :tables="tables"
          :selected-table="selectedTable"
        />
      `,
    }),
    { global: { plugins: [pinia] } },
  )
  return { wrapper, value }
}

async function openPicker(wrapper: ReturnType<typeof mountPicker>) {
  const input = wrapper.find('[data-test="table-picker-input"]')
  await input.trigger('focus')
  await nextTick()
  return input
}

function optionNames(wrapper: ReturnType<typeof mountPicker>): string[] {
  return wrapper
    .findAll('[role="option"] [data-test="table-picker-option-name"]')
    .map((name) => name.text())
}

describe('searchTables', () => {
  it('returns all tables alphabetically for an empty query', () => {
    expect(searchTables(tables, '  ').map((table) => table.name)).toEqual([
      'Another Fire',
      'Camouflaged Fire',
      'Fire',
      'Fire Table',
      'Other Chart',
      'Slugmatcher',
    ])
  })

  it('trims, matches names/slugs case-insensitively for lowercase queries, and ranks exact, prefix, contains, then alphabetical', () => {
    expect(searchTables(tables, '  fire  ').map((table) => table.name)).toEqual([
      'Fire',
      'Fire Table',
      'Slugmatcher',
      'Another Fire',
      'Camouflaged Fire',
    ])
    expect(searchTables(tables, 'ift').map((table) => table.name)).toEqual(['Fire Table'])
    expect(searchTables(tables, 'ambush')).toEqual([])
    expect(searchTables(tables, 'f').map((table) => table.name)).toContain('Fire')
  })

  it('follows the shared case rule for uppercase and mixed-case queries', () => {
    expect(searchTables(tables, 'Fire').map((table) => table.name)).toEqual([
      'Fire',
      'Fire Table',
      'Another Fire',
      'Camouflaged Fire',
    ])
    expect(searchTables(tables, 'FIRE')).toEqual([])
    expect(searchTables(tables, 'FiRe')).toEqual([])
    expect(searchTables(tables, 'IFT')).toEqual([])
  })
})

describe('TablePicker', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows a plain-text selected table while closed and opens a combobox/listbox with count and safe option rows', async () => {
    const colorTable = makeTable('t-color', '[color:red]Bright[/color] <b>Table</b>', 'color')
    const wrapper = mountPicker({
      modelValue: 't-color',
      tables: [colorTable],
      selectedTable: colorTable,
    })
    const input = wrapper.find('[data-test="table-picker-input"]')

    expect(input.attributes('role')).toBe('combobox')
    expect(input.attributes('aria-expanded')).toBe('false')
    expect(input.attributes('aria-controls')).toBeDefined()
    expect((input.element as HTMLInputElement).value).toBe('Bright Table')
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)

    await input.trigger('focus')
    await nextTick()

    expect(input.attributes('aria-expanded')).toBe('true')
    const listbox = wrapper.find('[role="listbox"]')
    expect(input.attributes('aria-controls')).toBe(listbox.attributes('id'))
    expect(listbox.attributes('aria-label')).toBe('Tables options')
    expect(wrapper.find('[data-test="table-picker-count"]').text()).toBe('1 table')

    const option = wrapper.find('[role="option"]')
    expect(option.attributes('data-table-slug')).toBe('color')
    expect(option.attributes('aria-selected')).toBe('true')
    expect(option.find('[data-test="table-picker-option-slug"]').text()).toBe('color')
    const name = option.find('[data-test="table-picker-option-name"]')
    expect(name.text()).toBe('Bright <b>Table</b>')
    expect(name.find('b').exists()).toBe(false)
    expect(name.find('[data-rule-context] span').text()).toBe('Bright')
  })

  it('searches immediately as the user types and shows no-results and clear states', async () => {
    const wrapper = mountPicker()
    const input = await openPicker(wrapper as unknown as ReturnType<typeof mountPicker>)

    expect(optionNames(wrapper as unknown as ReturnType<typeof mountPicker>)).toHaveLength(6)
    expect(wrapper.find('[data-test="table-picker-count"]').text()).toBe('6 tables')

    await input.setValue('  fire  ')
    await nextTick()
    expect(optionNames(wrapper as unknown as ReturnType<typeof mountPicker>)).toEqual([
      'Fire',
      'Fire Table',
      'Slugmatcher',
      'Another Fire',
      'Camouflaged Fire',
    ])
    expect(wrapper.find('[data-test="table-picker-count"]').text()).toBe('5 tables')

    await input.setValue('  ift ')
    await nextTick()
    expect(optionNames(wrapper as unknown as ReturnType<typeof mountPicker>)).toEqual([
      'Fire Table',
    ])
    expect(wrapper.find('[data-test="table-picker-count"]').text()).toBe('1 table')

    await input.setValue('not-a-table')
    await nextTick()
    expect(wrapper.find('[data-test="table-picker-count"]').text()).toBe('0 tables')
    expect(wrapper.find('[data-test="table-picker-empty"]').text()).toBe(
      'No tables match your search.',
    )
    expect(wrapper.find('[role="option"]').exists()).toBe(false)
    expect(input.attributes('aria-activedescendant')).toBeUndefined()

    const clear = wrapper.find('[data-test="table-picker-clear"]')
    expect(clear.attributes('aria-label')).toBe('Clear Tables search')
    await clear.trigger('click')
    await nextTick()

    expect((input.element as HTMLInputElement).value).toBe('')
    expect(optionNames(wrapper as unknown as ReturnType<typeof mountPicker>)).toHaveLength(6)
    expect(wrapper.find('[data-test="table-picker-clear"]').exists()).toBe(false)
    expect(wrapper.find('[role="listbox"]').exists()).toBe(true)
  })

  it('supports keyboard navigation with ARIA activedescendant and selects the active table', async () => {
    const { wrapper, value } = mountControlledPicker(null)
    const picker = wrapper.findComponent(TablePicker)
    const input = wrapper.find('[data-test="table-picker-input"]')

    expect(input.attributes('aria-expanded')).toBe('false')
    await input.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()

    expect(input.attributes('aria-expanded')).toBe('true')
    const options = wrapper.findAll('[role="option"]')
    expect(options).toHaveLength(6)
    expect(options[0]!.attributes('aria-selected')).toBe('false')
    expect(input.attributes('aria-activedescendant')).toBe(options[0]!.attributes('id'))

    await input.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    const secondSelections = wrapper.findAll('[role="option"]')
    expect(secondSelections[1]!.attributes('aria-selected')).toBe('false')
    expect(secondSelections[0]!.attributes('aria-selected')).toBe('false')
    expect(input.attributes('aria-activedescendant')).toBe(
      secondSelections[1]!.attributes('id'),
    )

    await input.trigger('keydown', { key: 'ArrowUp' })
    await input.trigger('keydown', { key: 'ArrowUp' })
    await nextTick()
    const lastSelection = wrapper.findAll('[role="option"]')
    expect(lastSelection[5]!.attributes('aria-selected')).toBe('false')
    expect(input.attributes('aria-activedescendant')).toBe(
      lastSelection[5]!.attributes('id'),
    )

    await input.trigger('keydown', { key: 'Enter' })
    await nextTick()

    expect(value.value).toBe('t-slug')
    expect(picker.emitted('update:modelValue')).toEqual([['t-slug']])
    expect(picker.emitted('select')).toEqual([[tables[4]]])
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
    expect((input.element as HTMLInputElement).value).toBe('Slugmatcher')
  })

  it('marks only the selected table aria-selected while keyboard highlight moves independently', async () => {
    const { wrapper } = mountControlledPicker('t-fire-table')
    const input = wrapper.find('[data-test="table-picker-input"]')
    await input.trigger('focus')
    await nextTick()

    const initial = wrapper.findAll('[role="option"]')
    const selectedIndex = initial.findIndex(
      (option) => option.attributes('data-table-id') === 't-fire-table',
    )
    expect(selectedIndex).toBeGreaterThanOrEqual(0)
    expect(initial[selectedIndex]!.attributes('aria-selected')).toBe('true')
    expect(input.attributes('aria-activedescendant')).toBe(
      initial[selectedIndex]!.attributes('id'),
    )
    expect(initial.filter((option) => option.attributes('aria-selected') === 'true')).toHaveLength(
      1,
    )

    await input.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    const moved = wrapper.findAll('[role="option"]')
    const activeIndex = (selectedIndex + 1) % moved.length
    expect(moved[selectedIndex]!.attributes('aria-selected')).toBe('true')
    expect(moved[activeIndex]!.attributes('aria-selected')).toBe('false')
    expect(input.attributes('aria-activedescendant')).toBe(moved[activeIndex]!.attributes('id'))
  })

  it('closes on Escape, Tab, and outside click without changing the selection', async () => {
    const { wrapper, value } = mountControlledPicker('t-fire-table')
    const input = wrapper.find('[data-test="table-picker-input"]')

    await input.trigger('focus')
    await nextTick()
    expect(wrapper.find('[role="listbox"]').exists()).toBe(true)
    await input.trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
    expect(value.value).toBe('t-fire-table')

    await input.trigger('focus')
    await nextTick()
    await input.setValue('fire')
    await nextTick()
    await input.trigger('keydown', { key: 'Tab' })
    await nextTick()
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
    expect(value.value).toBe('t-fire-table')
    expect((input.element as HTMLInputElement).value).toBe('Fire Table')

    await input.trigger('focus')
    await nextTick()
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
    expect(input.attributes('aria-expanded')).toBe('false')
  })

  it('selects a result without unmounting and keeps the selected table visible while closed even if absent from options', async () => {
    const { wrapper, value } = mountControlledPicker('t-fire-table')
    const input = wrapper.find('[data-test="table-picker-input"]')

    await input.trigger('focus')
    await input.setValue('camo')
    await nextTick()
    const option = wrapper.find('[role="option"]')
    expect(option.text()).toContain('Camouflaged Fire')
    await option.trigger('click')
    await nextTick()

    expect(value.value).toBe('t-camo')
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
    expect((input.element as HTMLInputElement).value).toBe('Camouflaged Fire')

    const selectedGone = makeTable('missing', 'Selected Gone', 'gone')
    const absent = mountPicker({
      modelValue: selectedGone.id,
      tables: [tables[0]!],
      selectedTable: selectedGone,
    })
    const absentInput = absent.find('[data-test="table-picker-input"]')
    expect((absentInput.element as HTMLInputElement).value).toBe('Selected Gone')
    await absentInput.trigger('focus')
    await nextTick()
    expect(absent.findAll('[role="option"]')).toHaveLength(1)
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()
    expect((absentInput.element as HTMLInputElement).value).toBe('Selected Gone')
  })

  it('renders an empty state when there are no tables available', async () => {
    const wrapper = mountPicker({
      modelValue: null,
      tables: [],
      selectedTable: null,
      emptyMessage: 'No tables available.',
    })
    await openPicker(wrapper)

    expect(wrapper.find('[data-test="table-picker-count"]').text()).toBe('0 tables')
    expect(wrapper.find('[data-test="table-picker-empty"]').text()).toBe('No tables available.')
  })
})
