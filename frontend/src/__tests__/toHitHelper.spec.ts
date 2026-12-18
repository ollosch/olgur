import { describe, it, expect } from 'vitest'
import { createTablePickerState, pickerItemKey, updatePickerItemState } from '@/lib/tablePicker'
import { calculateToHit, toHitHelper } from '@/lib/toHitHelper'
import type { TableDocument, TablePickerState } from '@/types/table'

const toHitFixture: TableDocument = {
  title: 'Portable To Hit',
  notes: [],
  contexts: [
    {
      id: 'target-type',
      label: 'Target type',
      type: 'choice',
      choices: [
        { value: 'vehicle', label: 'Vehicle' },
        { value: 'infantry', label: 'Infantry (Other)' },
        { value: 'area', label: 'Area (Mortar, SMOKE)' },
      ],
    },
    {
      id: 'range-band',
      label: 'Range (hexes)',
      type: 'choice',
      choices: [
        { value: 'range-0-6', label: '0-6', min: 0, max: 6 },
        { value: 'range-7-12', label: '7-12', min: 7, max: 12 },
        { value: 'range-13-18', label: '13-18', min: 13, max: 18 },
        { value: 'range-19-24', label: '19-24', min: 19, max: 24 },
      ],
    },
    {
      id: 'th-color',
      label: 'TH# colour',
      type: 'choice',
      choices: [
        { value: 'black', label: 'Black' },
        { value: 'red', label: 'Red' },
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
  ],
  blocks: [
    {
      id: 'c3-to-hit',
      kind: 'grid',
      title: 'C3',
      columns: ['range-0-6', 'range-7-12', 'range-13-18', 'range-19-24'],
      header: [{ label: 'Range', cells: [] }],
      rows: [
        {
          id: 'vehicle',
          label: 'Vehicle',
          cells: [
            { parts: [{ key: 'black', value: 10 }, { key: 'red', value: 10 }] },
            { parts: [{ key: 'black', value: 9 }, { key: 'red', value: 8 }] },
            { parts: [{ key: 'black', value: 8 }, { key: 'red', value: 7 }] },
            { parts: [{ key: 'black', value: 7 }, { key: 'red', value: 6 }] },
          ],
        },
        {
          id: 'area',
          label: 'Area',
          cells: [7, 7, 8, 8].map((value) => ({ parts: [{ key: 'red', value }] })),
        },
      ],
    },
    {
      id: 'c4-gun-ammo',
      kind: 'grid',
      title: 'C4',
      columns: ['range-0-6', 'range-7-12', 'range-13-18', 'range-19-24'],
      header: [{ label: 'Range', cells: [] }],
      rows: [
        {
          id: 'barrel-short',
          label: '* Weapon',
          picker: { type: 'context_lookup', context: 'range-band' },
          cells: [0, 0, -1, -1],
        },
        {
          id: 'smoke',
          label: 'SMOKE',
          picker: { type: 'context_lookup', context: 'range-band' },
          cells: [2, 2, 0, 0],
        },
      ],
    },
    {
      id: 'c5-firer-drm',
      kind: 'modifier_list',
      title: 'C5',
      columns: [
        { field: 'label', label: 'Modifier' },
        { field: 'value', label: 'DRM' },
      ],
      entries: [
        {
          id: 'case-a-first-hexspine',
          label: 'Case A',
          value: 'T +1 / ST +2 / NT +3',
          picker: {
            type: 'context_lookup',
            context: 'turret-type',
            values: { t: 1, st: 2, nt: 3 },
          },
        },
        {
          id: 'case-f-intensive-fire',
          label: 'Case F',
          value: '+2',
          picker: { type: 'fixed', value: 2 },
        },
        {
          id: 'case-a-additional-hexspine',
          label: 'Case A additional',
          value: '+1 each',
          picker: { type: 'quantity', per_unit: 1 },
        },
        {
          id: 'case-c4-motion-firer',
          label: 'Display only',
          value: 'lower dr ×2',
        },
      ],
    },
    {
      id: 'c6-target-drm',
      kind: 'modifier_list',
      title: 'C6',
      columns: [
        { field: 'label', label: 'Modifier' },
        { field: 'value', label: 'DRM' },
      ],
      entries: [
        {
          id: 'case-j3-ffnam',
          label: 'FFNAM',
          value: '-1',
          picker: { type: 'fixed', value: -1 },
        },
        {
          id: 'case-p-target-size',
          label: 'Target size',
          value: '-2 to +2',
          picker: {
            type: 'choice',
            options: [
              { id: 'size-minus-2', label: '-2', value: -2 },
              { id: 'size-plus-1', label: '+1', value: 1 },
              { id: 'size-plus-2', label: '+2', value: 2 },
            ],
          },
        },
      ],
    },
  ],
}

function stateFor(document: TableDocument): TablePickerState {
  return createTablePickerState(document)
}

function metricValue(document: TableDocument, state: TablePickerState, id: string): string {
  const result = toHitHelper(document, state)
  const metric = result.metrics.find((candidate) => candidate.id === id)
  if (!metric) throw new Error(`Missing metric ${id}`)
  return metric.value
}

describe('To Hit helper', () => {
  it('computes Basic TH#, C4 total, Modified TH#, DRM total, and probability from contexts and selections', () => {
    const state = stateFor(toHitFixture)

    let calculation = calculateToHit(toHitFixture, state)
    expect(calculation.basicTh).toBe(10)
    expect(calculation.c4Total).toBe(0)
    expect(calculation.modifiedTh).toBe(10)
    expect(calculation.drmTotal).toBe(0)
    expect(calculation.probability).toBeCloseTo(33 / 36)

    expect(metricValue(toHitFixture, state, 'basic-th')).toBe('10')
    expect(metricValue(toHitFixture, state, 'c4-total')).toBe('0')
    expect(metricValue(toHitFixture, state, 'modified-th')).toBe('10')
    expect(metricValue(toHitFixture, state, 'drm-total')).toBe('0')
    expect(metricValue(toHitFixture, state, 'hit-probability')).toBe('91.7%')

    state.contexts['range-band'] = 'range-13-18'
    state.contexts['th-color'] = 'red'
    state.entries[pickerItemKey('c4-gun-ammo', 'barrel-short')] = { selected: true }

    calculation = calculateToHit(toHitFixture, state)
    expect(calculation.basicTh).toBe(7)
    expect(calculation.c4Total).toBe(-1)
    expect(calculation.modifiedTh).toBe(6)
    expect(calculation.probability).toBeCloseTo(15 / 36)

    state.entries[pickerItemKey('c5-firer-drm', 'case-f-intensive-fire')] = { selected: true }
    state.entries[pickerItemKey('c6-target-drm', 'case-j3-ffnam')] = { selected: true }
    state.entries[pickerItemKey('c5-firer-drm', 'case-a-additional-hexspine')] = {
      selected: true,
      quantity: 1,
    }
    state.entries[pickerItemKey('c6-target-drm', 'case-p-target-size')] = {
      selected: true,
      optionId: 'size-plus-1',
    }

    calculation = calculateToHit(toHitFixture, state)
    // C5: 2 + 1 = 3; C6: -1 + 1 = 0; DRM = 3. Modified 6 - DRM 3 = target 3 -> 3/36.
    expect(calculation.drmTotal).toBe(3)
    expect(calculation.probability).toBeCloseTo(3 / 36)
    expect(metricValue(toHitFixture, state, 'drm-total')).toBe('+3')
    expect(metricValue(toHitFixture, state, 'hit-probability')).toBe('8.3%')

    // Display-only entries have no picker metadata and never contribute.
    expect(metricValue(toHitFixture, state, 'drm-total')).toBe('+3')
  })

  it('updates context lookup contributions and totals when a shared context changes', () => {
    const state = stateFor(toHitFixture)
    state.entries[pickerItemKey('c5-firer-drm', 'case-a-first-hexspine')] = { selected: true }
    expect(metricValue(toHitFixture, state, 'drm-total')).toBe('+1')

    state.contexts['turret-type'] = 'st'
    expect(metricValue(toHitFixture, state, 'drm-total')).toBe('+2')

    state.contexts['turret-type'] = 'nt'
    expect(metricValue(toHitFixture, state, 'drm-total')).toBe('+3')

    updatePickerItemState(state, 'c5-firer-drm', 'case-a-first-hexspine', { selected: false })
    expect(metricValue(toHitFixture, state, 'drm-total')).toBe('0')
  })

  it('handles the red-only Area row gracefully when the selected colour has no cell part', () => {
    const state = stateFor(toHitFixture)
    state.contexts['target-type'] = 'area'
    state.contexts['th-color'] = 'black'
    state.entries[pickerItemKey('c4-gun-ammo', 'smoke')] = { selected: true }

    const result = toHitHelper(toHitFixture, state)
    expect(result.available).toBe(false)
    const calculation = calculateToHit(toHitFixture, state)
    expect(calculation.basicTh).toBeNull()
    expect(calculation.c4Total).toBe(2)
    expect(calculation.modifiedTh).toBeNull()
    expect(calculation.drmTotal).toBe(0)
    expect(calculation.probability).toBeNull()
    expect(metricValue(toHitFixture, state, 'basic-th')).toBe('—')
    expect(metricValue(toHitFixture, state, 'modified-th')).toBe('—')
    expect(metricValue(toHitFixture, state, 'hit-probability')).toBe('—')

    state.contexts['th-color'] = 'red'
    const redResult = toHitHelper(toHitFixture, state)
    expect(redResult.available).toBe(true)
    expect(metricValue(toHitFixture, state, 'basic-th')).toBe('7')
    expect(metricValue(toHitFixture, state, 'modified-th')).toBe('9')
  })

  it('treats an unmatched or empty range-band context as unavailable', () => {
    const state = stateFor(toHitFixture)
    state.contexts['range-band'] = ''
    state.entries[pickerItemKey('c4-gun-ammo', 'barrel-short')] = { selected: true }

    const result = toHitHelper(toHitFixture, state)
    expect(result.available).toBe(false)
    const calculation = calculateToHit(toHitFixture, state)
    expect(calculation.basicTh).toBeNull()
    expect(calculation.c4Total).toBe(0)
    expect(calculation.modifiedTh).toBeNull()
    expect(calculation.probability).toBeNull()
    expect(metricValue(toHitFixture, state, 'basic-th')).toBe('—')
    expect(metricValue(toHitFixture, state, 'c4-total')).toBe('0')
    expect(metricValue(toHitFixture, state, 'modified-th')).toBe('—')
    expect(metricValue(toHitFixture, state, 'hit-probability')).toBe('—')
  })

  it('handles targets at or beyond the 2d6 bounds', () => {
    const state = stateFor(toHitFixture)
    state.contexts['range-band'] = 'range-19-24'
    state.contexts['th-color'] = 'red'
    // Vehicle red at 19-24 is 6; add +2 DRM so target is 4.
    state.entries[pickerItemKey('c5-firer-drm', 'case-f-intensive-fire')] = { selected: true }
    expect(metricValue(toHitFixture, state, 'hit-probability')).toBe('16.7%')

    state.entries[pickerItemKey('c5-firer-drm', 'case-f-intensive-fire')] = {
      selected: true,
    }
    state.entries[pickerItemKey('c4-gun-ammo', 'barrel-short')] = { selected: true }
    // Modified 6 - 1 = 5; DRM +2 => target 3.
    expect(metricValue(toHitFixture, state, 'hit-probability')).toBe('8.3%')

    // Push DRM past the modified TH# so target < 2.
    state.entries[pickerItemKey('c5-firer-drm', 'case-a-additional-hexspine')] = {
      selected: true,
      quantity: 5,
    }
    // target 3 - 5 = -2 => 0%
    expect(metricValue(toHitFixture, state, 'hit-probability')).toBe('0%')
  })
})
