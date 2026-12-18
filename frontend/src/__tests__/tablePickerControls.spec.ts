import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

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

import GameTable from '@/components/game-data/GameTable.vue'
import { useContentStore } from '@/stores/content'
import { useOnline } from '@/composables/useOnline'
import { contentSource, makeRule } from './helpers/fakeContentSource'
import type { TableDocument, TableGridBlock, TableModifierListBlock } from '@/types/table'

const pickerBlock: TableModifierListBlock = {
  id: 'mods',
  kind: 'modifier_list',
  title: 'Modifiers',
  columns: [
    { field: 'label', label: 'Modifier' },
    { field: 'value', label: 'DRM' },
  ],
  entries: [
    { id: 'fixed-entry', label: 'Fixed', value: '+2', picker: { type: 'fixed', value: 2 } },
    { id: 'negative-entry', label: 'Negative', value: '-1', picker: { type: 'fixed', value: -1 } },
    {
      id: 'choice-entry',
      label: 'Choice',
      value: '+1 to +3',
      picker: {
        type: 'choice',
        options: [
          { id: 'one', label: '+1', value: 1 },
          { id: 'three', label: '+3', value: 3 },
        ],
      },
    },
    {
      id: 'quantity-entry',
      label: 'Quantity',
      value: '+1 each',
      picker: { type: 'quantity', per_unit: 1 },
    },
    {
      id: 'negative-quantity-entry',
      label: 'Negative quantity',
      value: '-1 each',
      picker: { type: 'quantity', per_unit: -1 },
    },
    {
      id: 'lookup-entry',
      label: 'Lookup',
      value: 'T +1 / ST +2 / NT +3',
      picker: {
        type: 'context_lookup',
        context: 'turret-type',
        values: { t: 1, st: 2, nt: 3 },
      },
    },
    { id: 'display-entry', label: 'Display only', value: '+x' },
  ],
}

const gridBlock: TableGridBlock = {
  id: 'grid',
  kind: 'grid',
  title: 'Grid',
  columns: ['range-0-6', 'range-7-12', 'range-over-54'],
  header: [
    {
      label: 'Range',
      cells: [
        { col: 'range-0-6', value: '0-6' },
        { col: 'range-7-12', value: '7-12' },
        { col: 'range-over-54', value: '> 54' },
      ],
    },
  ],
  rows: [
    {
      id: 'lookup-row',
      label: 'Lookup row',
      picker: { type: 'context_lookup', context: 'range-band' },
      cells: [0, -1, 3],
    },
    { id: 'display-row', label: 'Display row', cells: [5, 5, 5] },
  ],
}

const pickerTable: TableDocument = {
  title: 'Picker fixture',
  notes: [],
  contexts: [
    {
      id: 'mode',
      label: 'Mode',
      type: 'choice',
      choices: [
        { value: 'alpha', label: 'Alpha' },
        { value: 'beta', label: 'Beta' },
      ],
    },
    {
      id: 'turret-type',
      label: 'Gun type',
      type: 'choice',
      choices: [
        { value: 't', label: 'T' },
        { value: 'st', label: 'ST' },
        { value: 'nt', label: 'NT' },
      ],
    },
    {
      id: 'range-band',
      label: 'Range (hexes)',
      type: 'choice',
      choices: [
        { value: 'range-0-6', label: '0-6', min: 0, max: 6 },
        { value: 'range-7-12', label: '7-12', min: 7, max: 12 },
        { value: 'range-over-54', label: '> 54', min: 55 },
      ],
    },
    { id: 'extra', label: 'Extra', type: 'number', min: 0, max: 10 },
  ],
  blocks: [gridBlock, pickerBlock],
}

function mountPicker(content: TableDocument = pickerTable) {
  return mount(GameTable, {
    props: { content, moduleId: 'mod1' },
    global: { plugins: [pinia] },
  })
}

let pinia: ReturnType<typeof createPinia>

beforeEach(async () => {
  pinia = createPinia()
  setActivePinia(pinia)
  contentSource.reset()
  useOnline().online.value = true
  await contentSource.seedSystem({
    modules: [{ id: 'mod1', permissions: { 'content.view_draft': true } }],
  })
  contentSource.seedDraftContent({
    moduleId: 'mod1',
    rules: [makeRule('rule-a11', { module_id: 'mod1', number: 'A.11', title: 'Ambush', content: '' })],
  })
  await useContentStore().fetchRules('sys1', 'mod1')
})

describe('Generic table picker controls', () => {
  it('renders table-level choice, range, and number context inputs with defaults', () => {
    const wrapper = mountPicker()

    const controls = wrapper.find('[data-table-contexts]')
    expect(controls.exists()).toBe(true)

    const mode = controls.find('[data-context-id="mode"]')
    expect(mode.element.tagName).toBe('SELECT')
    expect((mode.element as HTMLSelectElement).value).toBe('alpha')

    const turret = controls.find('[data-context-id="turret-type"]')
    expect(turret.element.tagName).toBe('SELECT')
    expect((turret.element as HTMLSelectElement).value).toBe('t')

    const range = controls.find('[data-context-id="range-band"]')
    expect(range.element.tagName).toBe('INPUT')
    expect(range.attributes('type')).toBe('number')
    expect((range.element as HTMLInputElement).value).toBe('0')

    const extra = controls.find('[data-context-id="extra"]')
    expect(extra.element.tagName).toBe('INPUT')
    expect(extra.attributes('type')).toBe('number')
    expect((extra.element as HTMLInputElement).value).toBe('0')
  })

  it('renders inline picker controls only for picker-capable modifier entries', async () => {
    const wrapper = mountPicker()
    const block = wrapper.find('[data-table-block][data-block-id="mods"]')

    for (const entryId of [
      'fixed-entry',
      'negative-entry',
      'choice-entry',
      'quantity-entry',
      'negative-quantity-entry',
      'lookup-entry',
    ]) {
      const entry = block.find(`[data-entry-id="${entryId}"]`)
      expect(entry.find('[data-picker-control]').exists()).toBe(true)
      expect(entry.find('[data-picker-toggle]').exists()).toBe(true)
    }

    const displayEntry = block.find('[data-entry-id="display-entry"]')
    expect(displayEntry.find('[data-picker-control]').exists()).toBe(false)
    expect(displayEntry.find('input, select').exists()).toBe(false)
    expect(displayEntry.find('[data-entry-value]').text()).toBe('+x')

    expect(block.find('[data-block-picker-total] [data-picker-total-value]').text()).toBe('0')
  })

  it('toggles fixed entries and shows signed contributions and block totals', async () => {
    const wrapper = mountPicker()
    const block = wrapper.find('[data-table-block][data-block-id="mods"]')
    const total = block.find('[data-block-picker-total] [data-picker-total-value]')
    const fixed = block.find('[data-entry-id="fixed-entry"]')
    const negative = block.find('[data-entry-id="negative-entry"]')

    await fixed.find('[data-picker-toggle]').setValue(true)
    expect(fixed.find('[data-picker-contribution]').text()).toBe('+2')
    expect(total.text()).toBe('+2')

    await negative.find('[data-picker-toggle]').setValue(true)
    expect(negative.find('[data-picker-contribution]').text()).toBe('-1')
    expect(total.text()).toBe('+1')

    await fixed.find('[data-picker-toggle]').setValue(false)
    expect(fixed.find('[data-picker-contribution]').exists()).toBe(false)
    expect(total.text()).toBe('-1')

    await negative.find('[data-picker-toggle]').setValue(false)
    expect(total.text()).toBe('0')
  })

  it('updates choice entries when the selected option changes', async () => {
    const wrapper = mountPicker()
    const block = wrapper.find('[data-table-block][data-block-id="mods"]')
    const total = block.find('[data-block-picker-total] [data-picker-total-value]')
    const choice = block.find('[data-entry-id="choice-entry"]')
    const toggle = choice.find('[data-picker-toggle]')

    await toggle.setValue(true)
    expect(choice.find('[data-picker-contribution]').text()).toBe('+1')
    expect(total.text()).toBe('+1')

    const select = choice.find('select[data-picker-choice]')
    expect(select.exists()).toBe(true)
    await select.setValue('three')
    expect(choice.find('[data-picker-contribution]').text()).toBe('+3')
    expect(total.text()).toBe('+3')

    await toggle.setValue(false)
    expect(total.text()).toBe('0')
  })

  it('updates quantity entries including negative per-unit values', async () => {
    const wrapper = mountPicker()
    const block = wrapper.find('[data-table-block][data-block-id="mods"]')
    const total = block.find('[data-block-picker-total] [data-picker-total-value]')
    const quantity = block.find('[data-entry-id="quantity-entry"]')
    const negativeQuantity = block.find('[data-entry-id="negative-quantity-entry"]')

    await quantity.find('[data-picker-toggle]').setValue(true)
    expect(quantity.find('[data-picker-contribution]').text()).toBe('+1')
    expect(total.text()).toBe('+1')

    const quantityInput = quantity.find('input[data-picker-quantity]')
    expect(quantityInput.attributes('type')).toBe('number')
    expect((quantityInput.element as HTMLInputElement).value).toBe('1')
    await quantityInput.setValue('3')
    expect(quantity.find('[data-picker-contribution]').text()).toBe('+3')
    expect(total.text()).toBe('+3')

    await negativeQuantity.find('[data-picker-toggle]').setValue(true)
    expect(negativeQuantity.find('[data-picker-contribution]').text()).toBe('-1')
    expect(total.text()).toBe('+2')

    await negativeQuantity.find('input[data-picker-quantity]').setValue('2')
    expect(negativeQuantity.find('[data-picker-contribution]').text()).toBe('-2')
    expect(total.text()).toBe('+1')
  })

  it('updates context lookup entries and totals when a shared context changes', async () => {
    const wrapper = mountPicker()
    const block = wrapper.find('[data-table-block][data-block-id="mods"]')
    const total = block.find('[data-block-picker-total] [data-picker-total-value]')
    const lookup = block.find('[data-entry-id="lookup-entry"]')
    const turret = wrapper.find('[data-table-contexts] [data-context-id="turret-type"]')

    await lookup.find('[data-picker-toggle]').setValue(true)
    expect(lookup.find('[data-picker-contribution]').text()).toBe('+1')
    expect(total.text()).toBe('+1')

    await turret.setValue('st')
    expect(lookup.find('[data-picker-contribution]').text()).toBe('+2')
    expect(total.text()).toBe('+2')

    await turret.setValue('nt')
    expect(lookup.find('[data-picker-contribution]').text()).toBe('+3')
    expect(total.text()).toBe('+3')
  })

  it('supports grid-row context lookups mapped from an entered hex range', async () => {
    const wrapper = mountPicker()
    const block = wrapper.find('[data-table-block][data-block-id="grid"]')
    const total = block.find('[data-block-picker-total] [data-picker-total-value]')
    const lookupRow = block.find('tr[data-grid-row-id="lookup-row"]')
    const displayRow = block.find('tr[data-grid-row-id="display-row"]')
    const resolved = wrapper.find('[data-table-contexts] [data-context-resolved]')

    expect(displayRow.find('[data-picker-control]').exists()).toBe(false)
    expect(lookupRow.find('[data-picker-toggle]').exists()).toBe(true)
    expect(total.text()).toBe('0')

    await lookupRow.find('[data-picker-toggle]').setValue(true)
    expect(lookupRow.find('[data-picker-contribution]').text()).toBe('0')
    expect(total.text()).toBe('0')

    const range = wrapper.find('[data-table-contexts] [data-context-id="range-band"]')
    await range.setValue('8')
    expect(resolved.text()).toBe('7-12')
    expect(lookupRow.find('[data-picker-contribution]').text()).toBe('-1')
    expect(total.text()).toBe('-1')

    await range.setValue('55')
    expect(resolved.text()).toBe('> 54')
    expect(lookupRow.find('[data-picker-contribution]').text()).toBe('+3')
    expect(total.text()).toBe('+3')

    // Blank, out-of-range, and gapped inputs clear the active band and dependent values.
    for (const raw of ['', '-1', '13']) {
      await range.setValue(raw)
      expect((range.element as HTMLInputElement).value).toBe(raw)
      expect(resolved.text()).toBe('')
      expect(lookupRow.find('[data-picker-contribution]').text()).toBe('—')
      expect(total.text()).toBe('0')
    }

    await range.setValue('8')
    expect((range.element as HTMLInputElement).value).toBe('8')
    expect(resolved.text()).toBe('7-12')
    expect(lookupRow.find('[data-picker-contribution]').text()).toBe('-1')
    expect(total.text()).toBe('-1')

    // Row highlight toggling still works independently of picker selection.
    await lookupRow.find('[data-grid-row-label]').trigger('click')
    expect(lookupRow.attributes('data-grid-row-selected')).toBe('true')
  })

  it('accepts generic numeric context input values', async () => {
    const wrapper = mountPicker()
    const extra = wrapper.find('[data-table-contexts] [data-context-id="extra"]')
    await extra.setValue('5')
    expect((extra.element as HTMLInputElement).value).toBe('5')
  })
})
