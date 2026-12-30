import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

vi.mock('@/composables/useApi', async () => (await import('./helpers/fakeContentSourceMocks')).useApiMock())

vi.mock('@/lib/http', async (importOriginal) => (await import('./helpers/fakeContentSourceMocks')).httpRequestMock(importOriginal))

vi.mock('@/stores/cacheStore', async () => (await import('./helpers/fakeContentSourceMocks')).cacheStoreMock())

import GameTable from '@/tools/table/components/GameTable.vue'
import { useContentStore } from '@/stores/content'
import { useOnline } from '@/composables/useOnline'
import { contentSource, makeRule } from './helpers/fakeContentSource'
import type { TableDocument } from '@/tools/table/types'

let pinia: ReturnType<typeof createPinia>

function mountTable(content: TableDocument) {
  return mount(GameTable, {
    props: { content, moduleId: 'mod1' },
    global: { plugins: [pinia] },
  })
}

function additiveTable(): TableDocument {
  return {
    title: 'Additive Table',
    notes: [{ id: 'note', marker: '†', text: 'A note {{L:A.11}}.', style: 'orange' }],
    buckets: [{ id: 'drm', label: 'DRM', type: 'additive' }],
    blocks: [
      {
        id: 'mods',
        kind: 'modifier_list',
        title: 'Modifiers',
        columns: [
          { field: 'value', label: 'Mod' },
          { field: 'label', label: 'Cause' },
        ],
        entries: [
          {
            id: 'active',
            label: 'Active {{L:A.11}}',
            value: '+2',
            bucket: 'drm',
            amount: 2,
            refs: ['note'],
            style: 'orange',
          },
          { id: 'passive', label: 'Variable', value: '+x' },
          {
            id: 'penalty',
            label: 'Penalty',
            value: '-1',
            bucket: 'drm',
            amount: -1,
          },
        ],
      },
    ],
  }
}

function multiplicativeTable(): TableDocument {
  return {
    title: 'Multiplicative Table',
    notes: [],
    buckets: [{ id: 'fp', label: 'FP', type: 'multiplicative' }],
    blocks: [
      {
        id: 'fp-mods',
        kind: 'modifier_list',
        title: 'FP Modifiers',
        columns: [
          { field: 'label', label: 'Modifier' },
          { field: 'value', label: 'FP' },
        ],
        entries: [
          {
            id: 'half-a',
            label: 'Half A',
            value: '×1/2',
            bucket: 'fp',
            factor: { numerator: 1, denominator: 2 },
          },
          {
            id: 'half-b',
            label: 'Half B',
            value: '×1/2',
            bucket: 'fp',
            factor: { numerator: 1, denominator: 2 },
          },
          {
            id: 'double',
            label: 'Double',
            value: '×2',
            bucket: 'fp',
            factor: { numerator: 2, denominator: 1 },
          },
          {
            id: 'third',
            label: 'Third',
            value: '×1/3',
            bucket: 'fp',
            factor: { numerator: 1, denominator: 3 },
          },
        ],
      },
    ],
  }
}

function manualTable(): TableDocument {
  return {
    title: 'Manual Table',
    notes: [],
    buckets: [
      { id: 'drm', label: 'DRM', type: 'additive' },
      { id: 'fp', label: 'FP', type: 'multiplicative' },
    ],
    blocks: [
      {
        id: 'mods',
        kind: 'modifier_list',
        title: 'Modifiers',
        columns: [
          { field: 'label', label: 'Modifier' },
          { field: 'value', label: 'Value' },
        ],
        entries: [
          {
            id: 'literal',
            label: 'Literal',
            value: '+1',
            bucket: 'drm',
            amount: 1,
          },
          {
            id: 'case-a',
            label: 'Case A {{L:A.11}}',
            value: 'T +1 / ST +2 / NT +3',
            bucket: 'drm',
            manual: true,
          },
          {
            id: 'other',
            label: 'Other manual',
            value: '0 - 9',
            bucket: 'drm',
            manual: true,
          },
          {
            id: 'half',
            label: 'Half',
            value: '×1/2',
            bucket: 'fp',
            factor: { numerator: 1, denominator: 2 },
          },
        ],
      },
    ],
  }
}

function multiBucketTable(): TableDocument {
  return {
    title: 'Multiple Buckets',
    notes: [],
    buckets: [
      { id: 'a', label: 'Bucket A', type: 'additive' },
      { id: 'b', label: 'Bucket B', type: 'additive' },
      { id: 'm1', label: 'Bucket M1', type: 'multiplicative' },
      { id: 'm2', label: 'Bucket M2', type: 'multiplicative' },
    ],
    blocks: [
      {
        id: 'mods',
        kind: 'modifier_list',
        title: 'Modifiers',
        columns: [
          { field: 'label', label: 'Modifier' },
          { field: 'value', label: 'Value' },
        ],
        entries: [
          { id: 'add-a', label: 'Add A', value: '+3', bucket: 'a', amount: 3 },
          { id: 'add-b', label: 'Add B', value: '-2', bucket: 'b', amount: -2 },
          {
            id: 'mul-1',
            label: 'Mul 1',
            value: '×1/2',
            bucket: 'm1',
            factor: { numerator: 1, denominator: 2 },
          },
          {
            id: 'mul-2',
            label: 'Mul 2',
            value: '×3',
            bucket: 'm2',
            factor: { numerator: 3, denominator: 1 },
          },
        ],
      },
    ],
  }
}

describe('Basic Table modifier controls', () => {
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

  it('toggles literal additive modifiers, keeps passive rows passive, and resets with Clear', async () => {
    const wrapper = mountTable(additiveTable())

    const summary = wrapper.find('[data-table-summary]')
    expect(summary.exists()).toBe(true)
    expect(summary.find('[data-bucket-id="drm"] [data-bucket-label]').text()).toBe('DRM')
    expect(summary.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('0')

    const live = wrapper.find('[data-table-summary-live]')
    expect(live.attributes('aria-live')).toBe('polite')
    expect(live.text()).toContain('DRM 0')

    const activeButton = wrapper.find('[data-entry-id="active"] [data-entry-toggle]')
    const penaltyButton = wrapper.find('[data-entry-id="penalty"] [data-entry-toggle]')
    expect(activeButton.attributes('aria-pressed')).toBe('false')
    expect(activeButton.attributes('aria-label')).toContain('Active')
    expect(activeButton.attributes('aria-label')).toContain('+2')
    expect(penaltyButton.attributes('aria-label')).toContain('Penalty')
    expect(penaltyButton.attributes('aria-label')).toContain('-1')
    expect(activeButton.classes()).not.toContain('bg-primary/15')

    const passiveRow = wrapper.find('[data-entry-id="passive"]')
    expect(passiveRow.find('[data-entry-toggle]').exists()).toBe(false)
    expect(passiveRow.find('input').exists()).toBe(false)
    expect(passiveRow.find('[data-entry-label]').text()).toContain('Variable')
    expect(passiveRow.find('[data-entry-value]').text()).toBe('+x')

    // Rule links in interactive entry labels stay working and are not nested in a button.
    const entryLink = wrapper.find('[data-entry-id="active"] a[data-rule-number="A.11"]')
    expect(entryLink.exists()).toBe(true)
    expect(entryLink.element.closest('button')).toBeNull()
    expect(wrapper.find('[data-entry-id="active"] [data-table-note-ref="note"]').text()).toBe('†')

    await activeButton.trigger('click')
    expect(activeButton.attributes('aria-pressed')).toBe('true')
    expect(activeButton.classes()).toContain('bg-primary/15')
    expect(summary.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('+2')
    expect(live.text()).toContain('DRM +2')

    await penaltyButton.trigger('click')
    expect(summary.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('+1')

    await activeButton.trigger('click')
    expect(activeButton.attributes('aria-pressed')).toBe('false')
    expect(summary.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('-1')

    await wrapper.find('[data-table-clear]').trigger('click')
    expect(activeButton.attributes('aria-pressed')).toBe('false')
    expect(penaltyButton.attributes('aria-pressed')).toBe('false')
    expect(summary.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('0')
    expect(live.text()).toContain('DRM 0')
  })

  it('multiplies and divides literal multiplicative modifiers with reduced rational totals and hides identity', async () => {
    const wrapper = mountTable(multiplicativeTable())

    const summary = wrapper.find('[data-table-summary]')
    const fpBucket = summary.find('[data-bucket-id="fp"]')
    expect(fpBucket.find('[data-bucket-label]').text()).toBe('FP')
    expect(fpBucket.find('[data-bucket-total]').exists()).toBe(false)
    expect(summary.text()).not.toContain('×1')
    const live = wrapper.find('[data-table-summary-live]')
    expect(live.text()).toContain('FP 1')
    expect(live.text()).not.toContain('×1')

    const halfA = wrapper.find('[data-entry-id="half-a"] [data-entry-toggle]')
    const halfB = wrapper.find('[data-entry-id="half-b"] [data-entry-toggle]')
    const double = wrapper.find('[data-entry-id="double"] [data-entry-toggle]')
    const third = wrapper.find('[data-entry-id="third"] [data-entry-toggle]')

    expect(halfA.attributes('aria-label')).toContain('Half A')
    expect(halfA.attributes('aria-label')).toContain('×1/2')
    expect(double.attributes('aria-label')).toContain('Double')
    expect(double.attributes('aria-label')).toContain('×2')

    await halfA.trigger('click')
    expect(halfA.attributes('aria-pressed')).toBe('true')
    expect(fpBucket.find('[data-bucket-total]').text()).toBe('×1/2')
    expect(live.text()).toContain('FP ×1/2')

    await halfB.trigger('click')
    expect(fpBucket.find('[data-bucket-total]').text()).toBe('×1/4')

    await double.trigger('click')
    expect(fpBucket.find('[data-bucket-total]').text()).toBe('×1/2')

    const beforeClear = live.text()
    expect(beforeClear).toContain('FP ×1/2')
    await wrapper.find('[data-table-clear]').trigger('click')
    expect(fpBucket.find('[data-bucket-total]').exists()).toBe(false)
    expect(live.text()).toContain('FP 1')
    expect(live.text()).not.toBe(beforeClear)

    await double.trigger('click')
    expect(fpBucket.find('[data-bucket-total]').text()).toBe('×2')
    expect(live.text()).toContain('FP ×2')

    await halfA.trigger('click')
    expect(fpBucket.find('[data-bucket-total]').exists()).toBe(false)
    expect(summary.text()).not.toContain('×1')
    expect(live.text()).toContain('FP 1')

    await third.trigger('click')
    expect(fpBucket.find('[data-bucket-total]').text()).toBe('×1/3')

    await halfA.trigger('click')
    expect(halfA.attributes('aria-pressed')).toBe('false')
    expect(fpBucket.find('[data-bucket-total]').text()).toBe('×2/3')

    await third.trigger('click')
    expect(fpBucket.find('[data-bucket-total]').text()).toBe('×2')
    expect(live.text()).toContain('FP ×2')

    await double.trigger('click')
    expect(double.attributes('aria-pressed')).toBe('false')
    expect(fpBucket.find('[data-bucket-total]').exists()).toBe(false)
    expect(live.text()).toContain('FP 1')
  })

  it('accepts signed-integer manual modifiers alongside literal modifiers and clears their inputs', async () => {
    const wrapper = mountTable(manualTable())

    const summary = wrapper.find('[data-table-summary]')
    const drmBucket = summary.find('[data-bucket-id="drm"]')
    const fpBucket = summary.find('[data-bucket-id="fp"]')
    const live = wrapper.find('[data-table-summary-live]')
    const literal = wrapper.find('[data-entry-id="literal"] [data-entry-toggle]')
    const half = wrapper.find('[data-entry-id="half"] [data-entry-toggle]')
    const caseA = wrapper.find('[data-entry-id="case-a"] [data-entry-manual-input]')
    const other = wrapper.find('[data-entry-id="other"] [data-entry-manual-input]')

    expect(caseA.attributes('type')).toBe('number')
    expect(caseA.attributes('step')).toBe('1')
    expect(caseA.attributes('aria-label')).toContain('Case A')
    expect(caseA.attributes('aria-label')).toContain('DRM')
    expect((caseA.element as HTMLInputElement).value).toBe('')
    expect(
      wrapper.find('[data-entry-id="case-a"] a[data-rule-number="A.11"]').exists(),
    ).toBe(true)
    expect(wrapper.find('[data-entry-id="case-a"] [data-entry-label] a').element.closest('button')).toBeNull()
    expect(wrapper.find('[data-entry-id="case-a"] [data-entry-value]').text()).toBe(
      'T +1 / ST +2 / NT +3',
    )

    await literal.trigger('click')
    expect(drmBucket.find('[data-bucket-total]').text()).toBe('+1')

    await caseA.setValue('3')
    expect(drmBucket.find('[data-bucket-total]').text()).toBe('+4')
    expect(live.text()).toContain('DRM +4')
    expect(wrapper.find('[data-entry-id="case-a"] [data-entry-value]').text()).toBe(
      'T +1 / ST +2 / NT +3',
    )

    await caseA.setValue('-5')
    expect(drmBucket.find('[data-bucket-total]').text()).toBe('-4')

    await caseA.setValue('0')
    expect(drmBucket.find('[data-bucket-total]').text()).toBe('+1')

    await caseA.setValue('')
    expect(drmBucket.find('[data-bucket-total]').text()).toBe('+1')

    await caseA.setValue('1.5')
    expect(drmBucket.find('[data-bucket-total]').text()).toBe('+1')

    await caseA.setValue('abc')
    expect(drmBucket.find('[data-bucket-total]').text()).toBe('+1')

    await caseA.setValue('-5')
    await other.setValue('2')
    expect(drmBucket.find('[data-bucket-total]').text()).toBe('-2')

    await half.trigger('click')
    expect(fpBucket.find('[data-bucket-total]').text()).toBe('×1/2')

    await wrapper.find('[data-table-clear]').trigger('click')
    expect(literal.attributes('aria-pressed')).toBe('false')
    expect(half.attributes('aria-pressed')).toBe('false')
    expect((caseA.element as HTMLInputElement).value).toBe('')
    expect((other.element as HTMLInputElement).value).toBe('')
    expect(drmBucket.find('[data-bucket-total]').text()).toBe('0')
    expect(fpBucket.find('[data-bucket-total]').exists()).toBe(false)
  })

  it('tracks multiple additive and multiplicative buckets independently in declared order', async () => {
    const wrapper = mountTable(multiBucketTable())

    const summary = wrapper.find('[data-table-summary]')
    expect(
      summary.findAll('[data-table-total]').map((total) => total.attributes('data-bucket-id')),
    ).toEqual(['a', 'b', 'm1', 'm2'])

    await wrapper.find('[data-entry-id="add-a"] [data-entry-toggle]').trigger('click')
    await wrapper.find('[data-entry-id="add-b"] [data-entry-toggle]').trigger('click')
    await wrapper.find('[data-entry-id="mul-1"] [data-entry-toggle]').trigger('click')
    await wrapper.find('[data-entry-id="mul-2"] [data-entry-toggle]').trigger('click')

    expect(
      summary.find('[data-bucket-id="a"] [data-bucket-total]').text(),
    ).toBe('+3')
    expect(
      summary.find('[data-bucket-id="b"] [data-bucket-total]').text(),
    ).toBe('-2')
    expect(
      summary.find('[data-bucket-id="m1"] [data-bucket-total]').text(),
    ).toBe('×1/2')
    expect(
      summary.find('[data-bucket-id="m2"] [data-bucket-total]').text(),
    ).toBe('×3')

    await summary.find('[data-table-clear]').trigger('click')
    expect(
      summary.find('[data-bucket-id="a"] [data-bucket-total]').text(),
    ).toBe('0')
    expect(
      summary.find('[data-bucket-id="b"] [data-bucket-total]').text(),
    ).toBe('0')
    expect(summary.find('[data-bucket-id="m1"] [data-bucket-total]').exists()).toBe(false)
    expect(summary.find('[data-bucket-id="m2"] [data-bucket-total]').exists()).toBe(false)
  })

  it('resets session-local selection and manual values when the displayed content changes', async () => {
    const wrapper = mountTable(manualTable())

    await wrapper.find('[data-entry-id="literal"] [data-entry-toggle]').trigger('click')
    await wrapper.find('[data-entry-id="case-a"] [data-entry-manual-input]').setValue('4')
    await wrapper.find('[data-entry-id="half"] [data-entry-toggle]').trigger('click')
    expect(wrapper.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('+5')
    expect(wrapper.find('[data-bucket-id="fp"] [data-bucket-total]').text()).toBe('×1/2')

    await wrapper.setProps({ content: { ...manualTable(), title: 'Next Table' } })

    expect(wrapper.find('[data-entry-id="literal"] [data-entry-toggle]').attributes('aria-pressed')).toBe('false')
    expect(wrapper.find('[data-entry-id="half"] [data-entry-toggle]').attributes('aria-pressed')).toBe('false')
    expect(
      (wrapper.find('[data-entry-id="case-a"] [data-entry-manual-input]').element as HTMLInputElement)
        .value,
    ).toBe('')
    expect(wrapper.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('0')
    expect(wrapper.find('[data-bucket-id="fp"] [data-bucket-total]').exists()).toBe(false)
  })

  it('keeps notes, rule links, styles, and grid highlighting working alongside modifier controls', async () => {
    const content: TableDocument = {
      title: 'Mixed Table {{L:A.11}}',
      notes: [{ id: 'dagger', marker: '†', text: 'Mixed note {{L:A.11}}.', style: 'orange' }],
      buckets: [{ id: 'drm', label: 'DRM', type: 'additive' }],
      blocks: [
        {
          id: 'mods',
          kind: 'modifier_list',
          title: 'Modifiers',
          columns: [
            { field: 'label', label: 'Modifier' },
            { field: 'value', label: 'Value' },
          ],
          entries: [
            {
              id: 'toggle',
              label: 'Toggle {{L:A.11}}',
              value: '+2',
              bucket: 'drm',
              amount: 2,
              refs: ['dagger'],
              style: 'orange',
            },
          ],
        },
        {
          id: 'grid',
          kind: 'grid',
          title: 'Grid {{L:A.11}}',
          columns: ['col-a', 'col-b'],
          header: [
            {
              label: 'Header',
              cells: [
                { col: 'col-a', value: 'A {{L:A.11}}' },
                { col: 'col-b', value: 'B' },
              ],
            },
          ],
          rows: [
            {
              id: 'row-one',
              label: 'Row {{L:A.11}}',
              cells: [
                { value: 'Cell {{L:A.11}}', style: 'red', refs: ['dagger'] },
                'Plain',
              ],
            },
          ],
        },
      ],
    }
    const wrapper = mountTable(content)

    const toggle = wrapper.find('[data-entry-id="toggle"] [data-entry-toggle]')
    expect(toggle.find('[data-entry-value]').classes()).toContain('text-orange-400')
    const labelLink = wrapper.find(
      '[data-entry-id="toggle"] [data-entry-label] a[data-rule-number="A.11"]',
    )
    expect(labelLink.exists()).toBe(true)
    expect(labelLink.element.closest('button')).toBeNull()

    const grid = wrapper.find('[data-table-block][data-block-id="grid"]')
    const gridCell = grid.find('td[data-grid-col="col-a"]')
    expect(gridCell.find('[data-entry-toggle]').exists()).toBe(false)
    expect(gridCell.find('input').exists()).toBe(false)
    expect(gridCell.find('[data-entry-value]').exists()).toBe(false)
    expect(gridCell.find('[data-grid-cell-value]').classes()).toContain('text-red-400')
    expect(gridCell.find('[data-table-note-ref="dagger"]').text()).toBe('†')
    expect(gridCell.find('a[data-rule-number="A.11"]').exists()).toBe(true)

    await grid.find('[data-grid-row-label]').trigger('click')
    expect(grid.find('tr[data-grid-row-id="row-one"]').attributes('data-grid-row-selected')).toBe('true')
    expect(gridCell.attributes('data-grid-row-selected')).toBe('true')
    expect(wrapper.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('0')

    await toggle.trigger('click')
    expect(wrapper.find('[data-bucket-id="drm"] [data-bucket-total]').text()).toBe('+2')
    expect(grid.find('tr[data-grid-row-id="row-one"]').attributes('data-grid-row-selected')).toBe('true')

    const notes = wrapper.find('[data-table-notes]')
    expect(notes.find('[data-note-id="dagger"]').text()).toContain('†')
    expect(notes.find('[data-note-id="dagger"] [data-table-note-text]').text()).toContain('Mixed note')
    const links = wrapper.findAll('[data-table-document] a[data-rule-number="A.11"]')
    expect(links.length).toBeGreaterThanOrEqual(6)
    for (const link of links) {
      expect(link.attributes('data-rule-state')).toBe('active')
      expect(link.element.closest('[data-rule-context="mod1"]')).not.toBeNull()
    }
    expect(wrapper.find('[data-table-document]').text()).not.toContain('{{L:')
  })
})
