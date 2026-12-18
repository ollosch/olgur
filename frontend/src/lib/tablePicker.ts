import type {
  TableBlock,
  TableContextInput,
  TableDocument,
  TableGridBlock,
  TableGridCell,
  TableGridRow,
  TableModifierEntry,
  TableModifierListBlock,
  TablePickerItemState,
  TablePickerMetadata,
  TablePickerState,
} from '@/types/table'

export type ContextLookupResolver = (activeChoice: string) => number | null

export function pickerItemKey(blockId: string, itemId: string): string {
  return `${blockId}:${itemId}`
}

export function defaultContextValue(context: TableContextInput): string | number {
  if (context.type === 'number') {
    return context.min ?? 0
  }
  return context.choices?.[0]?.value ?? ''
}

export function createTablePickerState(content: TableDocument): TablePickerState {
  const contexts: Record<string, string | number> = {}
  for (const context of content.contexts ?? []) {
    contexts[context.id] = defaultContextValue(context)
  }
  return { contexts, entries: {} }
}

export function isRangeChoiceContext(context: TableContextInput): boolean {
  if (context.type !== 'choice') return false
  return (context.choices ?? []).some(
    (choice) => choice.min !== undefined || choice.max !== undefined,
  )
}

/**
 * Maps an entered integer to the choice whose inclusive min/max bounds contain
 * it. Open-ended bounds (no min or no max) act as infinity.
 */
export function mapNumberToChoice(context: TableContextInput, value: number): string | null {
  if (!isRangeChoiceContext(context)) return null
  for (const choice of context.choices ?? []) {
    const min = choice.min ?? Number.NEGATIVE_INFINITY
    const max = choice.max ?? Number.POSITIVE_INFINITY
    if (value >= min && value <= max) {
      return choice.value
    }
  }
  return null
}

/** Initial numeric input for a bounded choice context (the active band's min). */
export function rangeChoiceInputValue(
  context: TableContextInput,
  choiceValue: string | number | undefined,
): number {
  if (context.type !== 'choice') return 0
  const choice = (context.choices ?? []).find((candidate) => candidate.value === choiceValue)
  return choice?.min ?? 0
}

export function formatSignedInteger(value: number): string {
  return value > 0 ? `+${value}` : String(value)
}

export function evaluatePickerContribution(
  picker: TablePickerMetadata,
  contexts: Record<string, string | number>,
  selection: TablePickerItemState | undefined,
  contextLookup?: ContextLookupResolver,
): number | null {
  switch (picker.type) {
    case 'fixed':
      return picker.value
    case 'choice': {
      const optionId = selection?.optionId
      const option =
        picker.options.find((candidate) => candidate.id === optionId) ?? picker.options[0]
      return option ? option.value : null
    }
    case 'quantity': {
      const quantity = selection?.quantity ?? 1
      return quantity * picker.per_unit
    }
    case 'context_lookup': {
      const active = contexts[picker.context]
      if (typeof active !== 'string') return null
      if (picker.values) {
        const value = picker.values[active]
        return typeof value === 'number' ? value : null
      }
      return contextLookup ? contextLookup(active) : null
    }
  }
}

export function selectedPickerContribution(
  state: TablePickerState,
  blockId: string,
  itemId: string,
  picker: TablePickerMetadata,
  contextLookup?: ContextLookupResolver,
): number | null {
  const selection = state.entries[pickerItemKey(blockId, itemId)]
  if (!selection?.selected) return null
  return evaluatePickerContribution(picker, state.contexts, selection, contextLookup)
}

export function cellIntegerValue(cell: TableGridCell): number | null {
  if (typeof cell === 'number') {
    return Number.isInteger(cell) ? cell : null
  }
  if (typeof cell === 'object' && 'value' in cell) {
    return typeof cell.value === 'number' && Number.isInteger(cell.value) ? cell.value : null
  }
  return null
}

export function modifierEntryContribution(
  blockId: string,
  entry: TableModifierEntry,
  state: TablePickerState,
): number | null {
  if (!entry.picker) return null
  return selectedPickerContribution(state, blockId, entry.id, entry.picker)
}

export function gridRowContribution(
  block: TableGridBlock,
  row: TableGridRow,
  state: TablePickerState,
): number | null {
  if (!row.picker) return null
  return selectedPickerContribution(state, block.id, row.id, row.picker, (activeChoice) => {
    const columnIndex = block.columns.indexOf(activeChoice)
    if (columnIndex < 0) return null
    const cell = row.cells[columnIndex]
    return cell === undefined ? null : cellIntegerValue(cell)
  })
}

export function sumModifierBlock(block: TableModifierListBlock, state: TablePickerState): number {
  let total = 0
  for (const entry of block.entries) {
    const contribution = modifierEntryContribution(block.id, entry, state)
    if (contribution !== null) total += contribution
  }
  return total
}

export function sumGridBlock(block: TableGridBlock, state: TablePickerState): number {
  let total = 0
  for (const row of block.rows) {
    const contribution = gridRowContribution(block, row, state)
    if (contribution !== null) total += contribution
  }
  return total
}

export function sumBlockPicker(block: TableBlock, state: TablePickerState): number {
  if (block.kind === 'modifier_list') return sumModifierBlock(block, state)
  return sumGridBlock(block, state)
}

export function blockHasPicker(block: TableBlock): boolean {
  if (block.kind === 'modifier_list') {
    return block.entries.some((entry) => entry.picker !== undefined)
  }
  return block.rows.some((row) => row.picker !== undefined)
}

export function setContextValue(
  state: TablePickerState,
  contextId: string,
  value: string | number,
): void {
  state.contexts[contextId] = value
}

export function updatePickerItemState(
  state: TablePickerState,
  blockId: string,
  itemId: string,
  patch: Partial<TablePickerItemState>,
): void {
  const key = pickerItemKey(blockId, itemId)
  const current: TablePickerItemState = state.entries[key] ?? { selected: false }
  state.entries[key] = { ...current, ...patch }
}

export function setPickerItemSelected(
  state: TablePickerState,
  blockId: string,
  itemId: string,
  picker: TablePickerMetadata,
  selected: boolean,
): void {
  const key = pickerItemKey(blockId, itemId)
  const current: TablePickerItemState = state.entries[key] ?? { selected: false }
  const next: TablePickerItemState = { ...current, selected }
  if (selected && picker.type === 'choice' && next.optionId === undefined) {
    next.optionId = picker.options[0]?.id
  }
  if (selected && picker.type === 'quantity' && next.quantity === undefined) {
    next.quantity = 1
  }
  state.entries[key] = next
}
