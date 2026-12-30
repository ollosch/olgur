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

import GameTable from '@/tools/table/components/GameTable.vue'
import { useContentStore } from '@/stores/content'
import { useOnline } from '@/composables/useOnline'
import { contentSource, makeRule } from './helpers/fakeContentSource'
import type { TableDocument } from '@/tools/table/types'

const portableGrid: TableDocument = {
  title: 'Portable Grid {{L:A.11}}',
  notes: [
    { id: 'dagger', marker: '†', text: 'Grid note {{L:A.11}}.', style: 'orange' },
    { id: 'star', marker: '★', text: 'Star note.', style: 'blue' },
  ],
  blocks: [
    {
      id: 'grid',
      kind: 'grid',
      title: 'Grid {{L:A.11}}',
      columns: ['col-a', 'col-b', 'col-c'],
      header: [
        {
          id: 'group-row',
          label: '',
          cells: [{ col: 'col-a', value: 'Group', span: 2, refs: ['dagger'], style: 'orange' }],
        },
        {
          id: 'column-row',
          label: 'DR/FP',
          cells: [
            { col: 'col-a', value: 'A {{L:A.11}}' },
            { col: 'col-b', value: 'B' },
            { col: 'col-c', value: 'C' },
          ],
        },
      ],
      rows: [
        {
          id: 'row-one',
          label: 'One {{L:A.11}}',
          cells: [{ value: '1KIA', refs: ['dagger', 'star'], style: 'red' }, 2, 'plain'],
        },
        { id: 'row-two', label: 'Two', cells: ['x', 'y', 'z'] },
      ],
    },
  ],
}

let pinia: ReturnType<typeof createPinia>

function mountGrid(content: TableDocument = portableGrid) {
  return mount(GameTable, {
    props: { content, moduleId: 'mod1' },
    global: { plugins: [pinia] },
  })
}

describe('Generic grid block', () => {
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

  it('renders multi-row sparse headers with spans, typed cells, notes, styles, and rule links', () => {
    const wrapper = mountGrid()

    const block = wrapper.find('[data-table-block][data-block-id="grid"]')
    expect(block.exists()).toBe(true)
    expect(block.attributes('data-block-kind')).toBe('grid')
    expect(block.find('[data-table-block-title]').text()).toBe('Grid A.11')

    const scroll = block.find('[data-grid-scroll]')
    expect(scroll.exists()).toBe(true)
    expect(scroll.classes()).toContain('overflow-x-auto')

    const headerRows = block.findAll('thead tr[data-grid-header-row]')
    expect(headerRows).toHaveLength(2)
    expect(headerRows[0]!.find('[data-grid-header-label]').text()).toBe('')

    const groupCell = headerRows[0]!.find('th[data-grid-col="col-a"]')
    expect(groupCell.attributes('colspan')).toBe('2')
    expect(groupCell.attributes('data-grid-span')).toBe('2')
    expect(groupCell.text()).toContain('Group')
    expect(groupCell.find('[data-grid-header-value]').classes()).toContain('text-orange-400')
    expect(groupCell.find('[data-table-note-ref="dagger"]').text()).toBe('†')

    const columnHeaders = headerRows[1]!.findAll('[data-grid-header-col]')
    expect(columnHeaders.map((cell) => cell.attributes('data-grid-col'))).toEqual([
      'col-a',
      'col-b',
      'col-c',
    ])
    expect(headerRows[1]!.find('[data-grid-header-label]').text()).toBe('DR/FP')

    const rowOne = block.find('tr[data-grid-row][data-grid-row-id="row-one"]')
    expect(rowOne.find('[data-grid-row-label]').text()).toContain('One')
    const cells = rowOne.findAll('td[data-grid-cell]')
    expect(cells.map((cell) => cell.attributes('data-grid-col'))).toEqual([
      'col-a',
      'col-b',
      'col-c',
    ])
    expect(cells[0]!.text()).toContain('1KIA')
    expect(cells[0]!.find('[data-grid-cell-value]').classes()).toContain('text-red-400')
    expect(cells[1]!.text()).toBe('2')
    expect(cells[2]!.text()).toBe('plain')

    const markers = cells[0]!.findAll('[data-table-note-ref]')
    expect(markers.map((marker) => marker.attributes('data-table-note-ref'))).toEqual([
      'dagger',
      'star',
    ])
    expect(markers[0]!.text()).toBe('†')
    expect(markers[0]!.classes()).toContain('text-orange-400')
    expect(markers[1]!.text()).toBe('★')
    expect(markers[1]!.classes()).toContain('text-blue-400')

    const notes = wrapper.find('[data-table-notes]')
    expect(notes.find('[data-note-id="dagger"] [data-table-note-marker]').text()).toBe('†')
    expect(notes.find('[data-note-id="dagger"] [data-table-note-marker]').classes()).toContain(
      'text-orange-400',
    )
    expect(notes.find('[data-note-id="dagger"] [data-table-note-text]').text()).toContain(
      'Grid note',
    )

    const links = wrapper.findAll('[data-table-document] a[data-rule-number="A.11"]')
    expect(links.length).toBeGreaterThanOrEqual(4)
    for (const link of links) {
      expect(link.attributes('data-rule-state')).toBe('active')
      expect(link.element.closest('[data-rule-context="mod1"]')).not.toBeNull()
    }
    expect(wrapper.find('[data-table-document]').text()).not.toContain('{{L:')
  })

  it('aligns sparse header cells to their column positions with filler cells and spans', async () => {
    const wrapper = mountGrid({
      title: 'Sparse Grid',
      notes: [],
      blocks: [
        {
          id: 'sparse',
          kind: 'grid',
          title: 'Sparse Grid',
          columns: ['col-a', 'col-b', 'col-c', 'col-d'],
          header: [
            {
              label: '',
              cells: [
                { col: 'col-a', value: 'First' },
                { col: 'col-c', value: 'Wide', span: 2 },
              ],
            },
            {
              label: 'Gap row',
              cells: [{ col: 'col-b', value: 'Middle' }],
            },
          ],
          rows: [{ id: 'r1', label: 'Row', cells: ['1', '2', '3', '4'] }],
        },
      ],
    })

    const headerRows = wrapper.findAll('thead tr[data-grid-header-row]')

    // Gap between col-a and col-c: col-b is an empty filler, and col-c spans col-c/col-d.
    const firstRowSlots = headerRows[0]!.findAll('th[data-grid-col]')
    expect(firstRowSlots.map((slot) => slot.attributes('data-grid-col'))).toEqual([
      'col-a',
      'col-b',
      'col-c',
    ])
    expect(firstRowSlots[0]!.attributes('data-grid-header-filler')).toBeUndefined()
    expect(firstRowSlots[0]!.text()).toBe('First')
    expect(firstRowSlots[1]!.attributes('data-grid-header-filler')).toBeDefined()
    expect(firstRowSlots[1]!.attributes('aria-hidden')).toBe('true')
    expect(firstRowSlots[1]!.text()).toBe('')
    expect(firstRowSlots[2]!.attributes('data-grid-header-filler')).toBeUndefined()
    expect(firstRowSlots[2]!.attributes('colspan')).toBe('2')
    expect(firstRowSlots[2]!.text()).toBe('Wide')
    expect(
      firstRowSlots.reduce((total, slot) => total + Number(slot.attributes('colspan') ?? 1), 0),
    ).toBe(4)

    // Leading and trailing missing columns are filled too.
    const secondRowSlots = headerRows[1]!.findAll('th[data-grid-col]')
    expect(secondRowSlots.map((slot) => slot.attributes('data-grid-col'))).toEqual([
      'col-a',
      'col-b',
      'col-c',
      'col-d',
    ])
    expect(secondRowSlots.map((slot) => slot.attributes('data-grid-header-filler'))).toEqual([
      '',
      undefined,
      '',
      '',
    ])
    expect(secondRowSlots[1]!.find('[data-grid-header-col]').exists()).toBe(true)
    expect(secondRowSlots[1]!.text()).toBe('Middle')

    // Body cells stay directly aligned with their header columns by column id.
    expect(
      wrapper.findAll('tbody td[data-grid-col]').map((cell) => cell.attributes('data-grid-col')),
    ).toEqual(['col-a', 'col-b', 'col-c', 'col-d'])

    // Selecting col-b highlights its header cell and the filler slot covering col-b.
    await secondRowSlots[1]!.find('[data-grid-header-col]').trigger('click')
    expect(secondRowSlots[1]!.attributes('data-grid-col-selected')).toBe('true')
    expect(secondRowSlots[1]!.classes()).toContain('bg-primary/10')
    expect(firstRowSlots[1]!.attributes('data-grid-header-filler')).toBeDefined()
    expect(firstRowSlots[1]!.attributes('data-grid-col-selected')).toBe('true')
    expect(firstRowSlots[1]!.classes()).toContain('bg-primary/10')
    expect(firstRowSlots[2]!.attributes('data-grid-col-selected')).toBeUndefined()
    expect(secondRowSlots[0]!.attributes('data-grid-col-selected')).toBeUndefined()

    await secondRowSlots[1]!.find('[data-grid-header-col]').trigger('click')
    expect(firstRowSlots[1]!.attributes('data-grid-col-selected')).toBeUndefined()
    expect(secondRowSlots[1]!.attributes('data-grid-col-selected')).toBeUndefined()
  })

  it('toggles row and column highlighting by stable ids', async () => {
    const wrapper = mountGrid()

    const rowOneLabel = wrapper.find('[data-grid-row-label][data-grid-row-id="row-one"]')
    const rowOne = wrapper.find('tr[data-grid-row][data-grid-row-id="row-one"]')
    const rowTwo = wrapper.find('tr[data-grid-row][data-grid-row-id="row-two"]')
    const rowOneCell = rowOne.find('td[data-grid-col="col-a"]')
    const rowTwoCell = rowTwo.find('td[data-grid-col="col-a"]')

    await rowOneLabel.trigger('click')
    expect(rowOne.attributes('data-grid-row-selected')).toBe('true')
    expect(rowOneCell.attributes('data-grid-row-selected')).toBe('true')
    expect(rowOneCell.classes()).toContain('bg-primary/10')
    expect(rowTwo.attributes('data-grid-row-selected')).toBeUndefined()
    expect(rowTwoCell.classes()).not.toContain('bg-primary/10')

    await rowOneLabel.trigger('click')
    expect(rowOne.attributes('data-grid-row-selected')).toBeUndefined()
    expect(rowOneCell.classes()).not.toContain('bg-primary/10')

    const headerRows = wrapper.findAll('thead tr[data-grid-header-row]')
    const groupHeader = headerRows[0]!.find('th[data-grid-col="col-a"]')
    const columnAHeader = headerRows[1]!.find('th[data-grid-col="col-a"]')
    const columnBHeader = wrapper.find('[data-grid-header-col][data-grid-col="col-b"]')
    const columnBHeaderCell = headerRows[1]!.find('th[data-grid-col="col-b"]')
    const columnBCells = wrapper.findAll('td[data-grid-col="col-b"]')
    const columnACells = wrapper.findAll('td[data-grid-col="col-a"]')
    expect(columnBCells).toHaveLength(2)

    await columnBHeader.trigger('click')
    for (const cell of columnBCells) {
      expect(cell.attributes('data-grid-col-selected')).toBe('true')
      expect(cell.classes()).toContain('bg-primary/10')
    }
    for (const cell of columnACells) {
      expect(cell.attributes('data-grid-col-selected')).toBeUndefined()
      expect(cell.classes()).not.toContain('bg-primary/10')
    }
    expect(columnBHeaderCell.attributes('data-grid-col-selected')).toBe('true')
    expect(columnBHeaderCell.classes()).toContain('bg-primary/10')
    // The spanned header cell at col-a covers col-b, so it highlights too.
    expect(groupHeader.attributes('data-grid-col-selected')).toBe('true')
    expect(groupHeader.classes()).toContain('bg-primary/10')
    expect(columnAHeader.attributes('data-grid-col-selected')).toBeUndefined()
    expect(columnAHeader.classes()).not.toContain('bg-primary/10')

    await columnBHeader.trigger('click')
    for (const cell of columnBCells) {
      expect(cell.attributes('data-grid-col-selected')).toBeUndefined()
    }
    expect(columnBHeaderCell.attributes('data-grid-col-selected')).toBeUndefined()
    expect(groupHeader.attributes('data-grid-col-selected')).toBeUndefined()
    expect(groupHeader.classes()).not.toContain('bg-primary/10')
  })

  it('highlights the hovered row and column subtly and clears on leave without overriding click selection', async () => {
    const wrapper = mountGrid()

    const rowOne = wrapper.find('tr[data-grid-row][data-grid-row-id="row-one"]')
    const rowTwo = wrapper.find('tr[data-grid-row][data-grid-row-id="row-two"]')
    const hoveredCell = rowOne.find('td[data-grid-col="col-b"]')
    const rowOneColA = rowOne.find('td[data-grid-col="col-a"]')
    const rowOneColC = rowOne.find('td[data-grid-col="col-c"]')
    const rowTwoColA = rowTwo.find('td[data-grid-col="col-a"]')
    const rowTwoColB = rowTwo.find('td[data-grid-col="col-b"]')
    const columnHeaderRow = wrapper.findAll('thead tr[data-grid-header-row]')[1]!
    const headerColA = columnHeaderRow.find('th[data-grid-col="col-a"]')
    const headerColB = columnHeaderRow.find('th[data-grid-col="col-b"]')

    await hoveredCell.trigger('mouseenter')
    expect(hoveredCell.classes()).toContain('bg-muted/60')
    expect(hoveredCell.classes()).not.toContain('bg-primary/10')
    expect(rowOneColA.classes()).toContain('bg-muted/60')
    expect(rowOneColC.classes()).toContain('bg-muted/60')
    expect(rowTwoColB.classes()).toContain('bg-muted/60')
    expect(rowTwoColA.classes()).not.toContain('bg-muted/60')
    expect(headerColB.classes()).toContain('bg-muted/60')
    expect(headerColA.classes()).not.toContain('bg-muted/60')

    await hoveredCell.trigger('mouseleave')
    expect(hoveredCell.classes()).not.toContain('bg-muted/60')
    expect(rowOneColA.classes()).not.toContain('bg-muted/60')
    expect(rowTwoColB.classes()).not.toContain('bg-muted/60')
    expect(headerColB.classes()).not.toContain('bg-muted/60')

    // Hovering a column header cell highlights that column's body cells and
    // keeps the highlight when the pointer moves onto the inner button.
    const columnBHeaderButton = wrapper.find('[data-grid-header-col][data-grid-col="col-b"]')
    await headerColB.trigger('mouseenter')
    expect(rowOne.find('td[data-grid-col="col-b"]').classes()).toContain('bg-muted/60')
    expect(rowTwo.find('td[data-grid-col="col-b"]').classes()).toContain('bg-muted/60')
    expect(rowTwoColA.classes()).not.toContain('bg-muted/60')

    await columnBHeaderButton.trigger('mouseleave')
    expect(headerColB.classes()).toContain('bg-muted/60')
    expect(rowOne.find('td[data-grid-col="col-b"]').classes()).toContain('bg-muted/60')

    // Leaving the header cell clears the hovered column.
    await headerColB.trigger('mouseleave')
    expect(headerColB.classes()).not.toContain('bg-muted/60')
    expect(rowOne.find('td[data-grid-col="col-b"]').classes()).not.toContain('bg-muted/60')
    expect(rowTwo.find('td[data-grid-col="col-b"]').classes()).not.toContain('bg-muted/60')

    // Leaving the whole grid clears hover.
    await headerColB.trigger('mouseenter')
    await wrapper.find('[data-grid-scroll]').trigger('mouseleave')
    expect(rowOne.find('td[data-grid-col="col-b"]').classes()).not.toContain('bg-muted/60')
    expect(rowTwo.find('td[data-grid-col="col-b"]').classes()).not.toContain('bg-muted/60')

    // Click selection stays distinct and takes precedence over hover.
    await rowOne.find('[data-grid-row-label]').trigger('click')
    await hoveredCell.trigger('mouseenter')
    expect(rowOne.find('td[data-grid-col="col-b"]').classes()).toContain('bg-primary/10')
    expect(rowOne.find('td[data-grid-col="col-b"]').classes()).not.toContain('bg-muted/60')
    expect(rowOneColA.classes()).toContain('bg-primary/10')
    expect(rowTwoColB.classes()).toContain('bg-muted/60')
    expect(rowTwoColA.classes()).not.toContain('bg-muted/60')
  })

  it('makes the top header rows and left row-label column sticky in a two-axis scroll box', () => {
    const wrapper = mountGrid()

    const scroll = wrapper.find('[data-grid-scroll]')
    expect(scroll.classes()).toEqual(
      expect.arrayContaining(['overflow-auto', 'overflow-x-auto', 'max-h-[70vh]']),
    )

    const table = scroll.find('table[data-grid-table]')
    expect(table.classes()).toEqual(
      expect.arrayContaining(['border-separate', 'border-spacing-0']),
    )

    const headerRows = wrapper.findAll('thead tr[data-grid-header-row]')
    for (const headerRow of headerRows) {
      const corner = headerRow.find('th[data-grid-header-label]')
      expect(corner.classes()).toEqual(
        expect.arrayContaining(['sticky', 'top-0', 'left-0', 'z-30', 'bg-card']),
      )
    }

    const columnHeaders = wrapper.findAll('thead th[data-grid-col]')
    expect(columnHeaders.length).toBeGreaterThan(0)
    for (const headerCell of columnHeaders) {
      expect(headerCell.classes()).toEqual(
        expect.arrayContaining(['sticky', 'top-0', 'z-20', 'bg-card']),
      )
    }

    const rowOneLabelCell = wrapper.find(
      'tbody tr[data-grid-row-id="row-one"] th[scope="row"]',
    )
    expect(rowOneLabelCell.classes()).toEqual(
      expect.arrayContaining(['sticky', 'left-0', 'z-10', 'bg-card']),
    )
    expect(rowOneLabelCell.classes()).not.toContain('top-0')

    const bodyCell = wrapper.find('tbody td[data-grid-cell]')
    expect(bodyCell.classes()).not.toContain('sticky')
  })

  it('renders multi-part cells and row-level note refs/styles generically', () => {
    const wrapper = mountGrid({
      title: 'Parts Grid',
      notes: [{ id: 'bullet', marker: '•', text: 'Black TH# unless captured.', style: 'red' }],
      blocks: [
        {
          id: 'parts',
          kind: 'grid',
          title: 'Parts',
          columns: ['range-0-6', 'range-7-12'],
          header: [
            {
              label: 'Range',
              cells: [
                { col: 'range-0-6', value: '0-6' },
                { col: 'range-7-12', value: '7-12' },
              ],
            },
          ],
          rows: [
            {
              id: 'vehicle',
              label: 'Vehicle',
              refs: ['bullet'],
              style: 'blue',
              cells: [
                {
                  parts: [
                    { key: 'black', value: 9 },
                    { key: 'red', value: 8, style: 'red', refs: ['bullet'] },
                  ],
                },
                'plain',
              ],
            },
          ],
        },
      ],
    })

    const row = wrapper.find('tr[data-grid-row][data-grid-row-id="vehicle"]')
    const label = row.find('[data-grid-row-label]')
    expect(label.text()).toContain('Vehicle')
    expect(label.find('[data-rule-context]').classes()).toContain('text-blue-400')
    expect(label.find('[data-table-note-ref="bullet"]').text()).toBe('•')

    const cell = row.find('td[data-grid-col="range-0-6"]')
    const parts = cell.findAll('[data-grid-cell-part]')
    expect(parts.map((part) => part.attributes('data-grid-cell-part-key'))).toEqual(['black', 'red'])
    expect(parts[0]!.find('[data-grid-cell-value]').text()).toBe('9')
    expect(parts[0]!.find('[data-grid-cell-value]').classes()).not.toContain('text-red-400')
    expect(parts[1]!.find('[data-grid-cell-value]').text()).toBe('8')
    expect(parts[1]!.find('[data-grid-cell-value]').classes()).toContain('text-red-400')
    expect(parts[1]!.find('[data-table-note-ref="bullet"]').text()).toBe('•')

    const notes = wrapper.find('[data-table-notes]')
    expect(notes.find('[data-note-id="bullet"]').text()).toContain('Black TH# unless captured.')
  })

  it('ignores unknown note references on grid cells and headers', () => {
    const wrapper = mountGrid({
      ...portableGrid,
      blocks: [
        {
          id: 'grid',
          kind: 'grid',
          title: 'Grid',
          columns: ['a'],
          header: [
            {
              label: '',
              cells: [{ col: 'a', value: 'H', refs: ['missing'], style: 'unknown' }],
            },
          ],
          rows: [{ id: 'r1', label: 'R', cells: [{ value: 'V', refs: ['missing'] }] }],
        },
      ],
    })

    expect(
      wrapper.find('[data-grid-header-col][data-grid-col="a"] [data-table-note-ref]').exists(),
    ).toBe(false)
    expect(wrapper.find('td[data-grid-col="a"] [data-table-note-ref]').exists()).toBe(false)
    expect(wrapper.find('td[data-grid-col="a"]').classes()).not.toContain('unknown')
  })
})
