import { describe, it, expect } from 'vitest'
import {
  blockHasPicker,
  cellIntegerValue,
  createTablePickerState,
  defaultContextValue,
  evaluatePickerContribution,
  formatSignedInteger,
  gridRowContribution,
  isRangeChoiceContext,
  mapNumberToChoice,
  modifierEntryContribution,
  pickerItemKey,
  rangeChoiceInputValue,
  setPickerItemSelected,
  sumGridBlock,
  sumModifierBlock,
  updatePickerItemState,
} from '@/lib/tablePicker'
import type {
  TableContextInput,
  TableDocument,
  TableGridBlock,
  TableModifierListBlock,
  TablePickerMetadata,
  TablePickerState,
} from '@/types/table'

const rangeContext: TableContextInput = {
  id: 'range-band',
  label: 'Range (hexes)',
  type: 'choice',
  choices: [
    { value: 'range-0-6', label: '0-6', min: 0, max: 6 },
    { value: 'range-7-12', label: '7-12', min: 7, max: 12 },
    { value: 'range-13-18', label: '13-18', min: 13, max: 18 },
    { value: 'range-49-54', label: '49-54', min: 49, max: 54 },
    { value: 'range-over-54', label: '> 54', min: 55 },
  ],
}

const turretContext: TableContextInput = {
  id: 'turret-type',
  label: 'Gun type',
  type: 'choice',
  choices: [
    { value: 't', label: 'T' },
    { value: 'st', label: 'ST' },
    { value: 'nt', label: 'NT' },
  ],
}

const documentWithContexts: TableDocument = {
  title: 'Picker fixture',
  notes: [],
  contexts: [turretContext, rangeContext],
  blocks: [],
}

const modifierBlock: TableModifierListBlock = {
  id: 'mods',
  kind: 'modifier_list',
  title: 'Modifiers',
  columns: [
    { field: 'label', label: 'Modifier' },
    { field: 'value', label: 'DRM' },
  ],
  entries: [
    { id: 'fixed', label: 'Fixed', value: '+2', picker: { type: 'fixed', value: 2 } },
    { id: 'negative-fixed', label: 'Negative', value: '-1', picker: { type: 'fixed', value: -1 } },
    {
      id: 'choice',
      label: 'Choice',
      value: '-2 to +2',
      picker: {
        type: 'choice',
        options: [
          { id: 'minus-two', label: '-2', value: -2 },
          { id: 'plus-two', label: '+2', value: 2 },
        ],
      },
    },
    {
      id: 'quantity',
      label: 'Quantity',
      value: '+1 each',
      picker: { type: 'quantity', per_unit: 1 },
    },
    {
      id: 'negative-quantity',
      label: 'Negative quantity',
      value: '-1 each',
      picker: { type: 'quantity', per_unit: -1 },
    },
    {
      id: 'lookup',
      label: 'Lookup',
      value: 'T +1 / ST +2 / NT +3',
      picker: {
        type: 'context_lookup',
        context: 'turret-type',
        values: { t: 1, st: 2, nt: 3 },
      },
    },
    { id: 'display-only', label: 'Display only', value: '+x' },
  ],
}

const gridBlock: TableGridBlock = {
  id: 'c4',
  kind: 'grid',
  title: 'C4',
  columns: ['range-0-6', 'range-7-12', 'range-13-18', 'range-over-54'],
  header: [{ label: 'Range', cells: [{ col: 'range-0-6', value: '0-6' }] }],
  rows: [
    {
      id: 'lookup-row',
      label: 'Lookup row',
      picker: { type: 'context_lookup', context: 'range-band' },
      cells: [0, -1, -2, 3],
    },
    {
      id: 'value-object-row',
      label: 'Value object row',
      picker: { type: 'context_lookup', context: 'range-band' },
      cells: [2, { value: 1 }, { parts: [{ key: 'red', value: 9 }] }, 'nope'],
    },
    { id: 'display-row', label: 'Display row', cells: [5, 5, 5, 5] },
  ],
}

describe('table picker state and context mapping', () => {
  it('derives default context values from the first choice or numeric minimum', () => {
    expect(defaultContextValue(turretContext)).toBe('t')
    expect(defaultContextValue(rangeContext)).toBe('range-0-6')
    expect(
      defaultContextValue({ id: 'elevation', label: 'Elevation', type: 'number', min: -2, max: 4 }),
    ).toBe(-2)
    expect(defaultContextValue({ id: 'count', label: 'Count', type: 'number' })).toBe(0)

    const state = createTablePickerState(documentWithContexts)
    expect(state.contexts).toEqual({ 'turret-type': 't', 'range-band': 'range-0-6' })
    expect(state.entries).toEqual({})
  })

  it('recognizes bounded choice contexts and maps hex numbers to matching range bands', () => {
    expect(isRangeChoiceContext(rangeContext)).toBe(true)
    expect(isRangeChoiceContext(turretContext)).toBe(false)
    expect(isRangeChoiceContext({ id: 'n', label: 'N', type: 'number' })).toBe(false)

    expect(mapNumberToChoice(rangeContext, 0)).toBe('range-0-6')
    expect(mapNumberToChoice(rangeContext, 6)).toBe('range-0-6')
    expect(mapNumberToChoice(rangeContext, 8)).toBe('range-7-12')
    expect(mapNumberToChoice(rangeContext, 12)).toBe('range-7-12')
    expect(mapNumberToChoice(rangeContext, 13)).toBe('range-13-18')
    expect(mapNumberToChoice(rangeContext, 54)).toBe('range-49-54')
    expect(mapNumberToChoice(rangeContext, 55)).toBe('range-over-54')
    expect(mapNumberToChoice(rangeContext, 100)).toBe('range-over-54')

    const gapped: TableContextInput = {
      id: 'band',
      label: 'Band',
      type: 'choice',
      choices: [
        { value: 'low', label: 'Low', min: 0, max: 2 },
        { value: 'high', label: 'High', min: 5, max: 7 },
      ],
    }
    expect(mapNumberToChoice(gapped, 3)).toBeNull()
    expect(mapNumberToChoice(turretContext, 1)).toBeNull()

    expect(rangeChoiceInputValue(rangeContext, 'range-7-12')).toBe(7)
    expect(rangeChoiceInputValue(rangeContext, 'missing')).toBe(0)
  })

  it('formats signed integers with an explicit plus for positives and a plain zero', () => {
    expect(formatSignedInteger(3)).toBe('+3')
    expect(formatSignedInteger(1)).toBe('+1')
    expect(formatSignedInteger(0)).toBe('0')
    expect(formatSignedInteger(-1)).toBe('-1')
    expect(formatSignedInteger(-12)).toBe('-12')
  })
})

describe('picker contribution evaluation', () => {
  it('evaluates fixed, choice, quantity, and modifier context lookup contributions', () => {
    const contexts = { 'turret-type': 't' }

    expect(evaluatePickerContribution({ type: 'fixed', value: 2 }, contexts, { selected: true })).toBe(
      2,
    )
    expect(
      evaluatePickerContribution(
        { type: 'fixed', value: -1 },
        contexts,
        { selected: true },
      ),
    ).toBe(-1)

    const choice: TablePickerMetadata = {
      type: 'choice',
      options: [
        { id: 'first', label: 'First', value: 1 },
        { id: 'second', label: 'Second', value: 4 },
      ],
    }
    expect(
      evaluatePickerContribution(choice, contexts, { selected: true, optionId: 'second' }),
    ).toBe(4)
    expect(evaluatePickerContribution(choice, contexts, { selected: true })).toBe(1)

    expect(
      evaluatePickerContribution({ type: 'quantity', per_unit: 2 }, contexts, {
        selected: true,
        quantity: 3,
      }),
    ).toBe(6)
    expect(
      evaluatePickerContribution({ type: 'quantity', per_unit: -1 }, contexts, {
        selected: true,
        quantity: 2,
      }),
    ).toBe(-2)
    expect(evaluatePickerContribution({ type: 'quantity', per_unit: 2 }, contexts, { selected: true })).toBe(
      2,
    )

    const lookup: TablePickerMetadata = {
      type: 'context_lookup',
      context: 'turret-type',
      values: { t: 1, st: 2, nt: 3 },
    }
    expect(evaluatePickerContribution(lookup, contexts, { selected: true })).toBe(1)
    expect(evaluatePickerContribution(lookup, { 'turret-type': 'st' }, { selected: true })).toBe(2)
    expect(evaluatePickerContribution(lookup, { 'turret-type': 'nt' }, { selected: true })).toBe(3)
    expect(evaluatePickerContribution(lookup, {}, { selected: true })).toBeNull()
    expect(evaluatePickerContribution(lookup, { 'turret-type': 'missing' }, { selected: true })).toBeNull()

    const gridLookup: TablePickerMetadata = { type: 'context_lookup', context: 'range-band' }
    expect(
      evaluatePickerContribution(gridLookup, { 'range-band': 'range-7-12' }, { selected: true }, (active) =>
        active === 'range-7-12' ? -1 : null,
      ),
    ).toBe(-1)
    expect(
      evaluatePickerContribution(gridLookup, { 'range-band': 'range-7-12' }, { selected: true }),
    ).toBeNull()
  })

  it('reads integer values from grid cells and looks up grid rows by active context column', () => {
    expect(cellIntegerValue(3)).toBe(3)
    expect(cellIntegerValue({ value: -2, style: 'red' })).toBe(-2)
    expect(cellIntegerValue({ value: '3' })).toBeNull()
    expect(cellIntegerValue({ parts: [{ key: 'red', value: 9 }] })).toBeNull()
    expect(cellIntegerValue(1.5)).toBeNull()

    const state: TablePickerState = {
      contexts: { 'range-band': 'range-13-18' },
      entries: {
        [pickerItemKey('c4', 'lookup-row')]: { selected: true },
        [pickerItemKey('c4', 'value-object-row')]: { selected: true },
      },
    }

    const lookupRow = gridBlock.rows[0]!
    expect(gridRowContribution(gridBlock, lookupRow, state)).toBe(-2)

    state.contexts['range-band'] = 'range-over-54'
    expect(gridRowContribution(gridBlock, lookupRow, state)).toBe(3)

    const valueObjectRow = gridBlock.rows[1]!
    expect(gridRowContribution(gridBlock, valueObjectRow, state)).toBeNull()
    state.contexts['range-band'] = 'range-0-6'
    expect(gridRowContribution(gridBlock, valueObjectRow, state)).toBe(2)
    state.contexts['range-band'] = 'range-7-12'
    expect(gridRowContribution(gridBlock, valueObjectRow, state)).toBe(1)

    state.entries[pickerItemKey('c4', 'lookup-row')] = { selected: false }
    expect(gridRowContribution(gridBlock, lookupRow, state)).toBeNull()
    expect(gridRowContribution(gridBlock, gridBlock.rows[2]!, state)).toBeNull()
  })

  it('tracks selection updates and defaults for choice and quantity pickers', () => {
    const state: TablePickerState = { contexts: { 'turret-type': 't' }, entries: {} }

    setPickerItemSelected(state, 'mods', 'fixed', { type: 'fixed', value: 2 }, true)
    expect(state.entries[pickerItemKey('mods', 'fixed')]).toEqual({ selected: true })

    setPickerItemSelected(
      state,
      'mods',
      'choice',
      { type: 'choice', options: [{ id: 'first', label: 'First', value: 1 }] },
      true,
    )
    expect(state.entries[pickerItemKey('mods', 'choice')]).toEqual({
      selected: true,
      optionId: 'first',
    })

    setPickerItemSelected(state, 'mods', 'quantity', { type: 'quantity', per_unit: 1 }, true)
    expect(state.entries[pickerItemKey('mods', 'quantity')]).toEqual({
      selected: true,
      quantity: 1,
    })

    updatePickerItemState(state, 'mods', 'choice', { optionId: 'second' })
    expect(state.entries[pickerItemKey('mods', 'choice')]).toEqual({
      selected: true,
      optionId: 'second',
    })
    updatePickerItemState(state, 'mods', 'quantity', { quantity: 4 })
    expect(state.entries[pickerItemKey('mods', 'quantity')]).toEqual({
      selected: true,
      quantity: 4,
    })

    setPickerItemSelected(state, 'mods', 'quantity', { type: 'quantity', per_unit: 1 }, false)
    expect(state.entries[pickerItemKey('mods', 'quantity')]?.selected).toBe(false)
  })

  it('sums selected picker entries and grid rows, ignoring display-only content', () => {
    const block: TableModifierListBlock = {
      ...modifierBlock,
      entries: [
        ...modifierBlock.entries,
        {
          id: 'context-change',
          label: 'Context lookup',
          value: 'T +1 / ST +2 / NT +3',
          picker: {
            type: 'context_lookup',
            context: 'turret-type',
            values: { t: 1, st: 2, nt: 3 },
          },
        },
      ],
    }
    const state: TablePickerState = {
      contexts: { 'turret-type': 't', 'range-band': 'range-13-18' },
      entries: {
        [pickerItemKey('mods', 'fixed')]: { selected: true },
        [pickerItemKey('mods', 'negative-fixed')]: { selected: true },
        [pickerItemKey('mods', 'choice')]: { selected: true, optionId: 'plus-two' },
        [pickerItemKey('mods', 'quantity')]: { selected: true, quantity: 3 },
        [pickerItemKey('mods', 'negative-quantity')]: { selected: true, quantity: 2 },
        [pickerItemKey('mods', 'context-change')]: { selected: true },
        [pickerItemKey('mods', 'lookup')]: { selected: true },
      },
    }

    // 2 - 1 + 2 + 3 - 2 + 1 + 1 = 6
    expect(sumModifierBlock(block, state)).toBe(6)
    expect(blockHasPicker(block)).toBe(true)

    state.contexts['turret-type'] = 'st'
    // Both turret lookups change from +1 to +2: total 8
    expect(sumModifierBlock(block, state)).toBe(8)

    state.entries[pickerItemKey('mods', 'context-change')] = { selected: false }
    expect(sumModifierBlock(block, state)).toBe(6)

    const gridState: TablePickerState = {
      contexts: { 'range-band': 'range-13-18' },
      entries: {
        [pickerItemKey('c4', 'lookup-row')]: { selected: true },
        [pickerItemKey('c4', 'value-object-row')]: { selected: true },
      },
    }
    expect(sumGridBlock(gridBlock, gridState)).toBe(-2)
    expect(blockHasPicker(gridBlock)).toBe(true)

    gridState.contexts['range-band'] = 'range-0-6'
    expect(sumGridBlock(gridBlock, gridState)).toBe(2)

    expect(modifierEntryContribution('mods', block.entries[6]!, state)).toBeNull()
    expect(gridRowContribution(gridBlock, gridBlock.rows[2]!, gridState)).toBeNull()
  })
})
