/**
 * Generic Table content contract rendered by `GameTable`.
 *
 * A Table is passive content: a display title, top-level notes, and ordered
 * blocks. Presentation styles and note references are presentation-only; note
 * markers are never embedded in display strings.
 */

export type TableScalar = string | number

export interface TableNote {
  id: string
  marker?: string
  text?: string
  style?: string
}

export interface TableContextChoice {
  value: string
  label: string
  min?: number
  max?: number
}

export interface TableContextInput {
  id: string
  label: string
  type: 'choice' | 'number'
  choices?: TableContextChoice[]
  min?: number
  max?: number
}

export interface TablePickerChoiceOption {
  id: string
  label: string
  value: number
}

export type TablePickerMetadata =
  | { type: 'fixed'; value: number }
  | { type: 'choice'; options: TablePickerChoiceOption[] }
  | { type: 'quantity'; per_unit: number }
  | { type: 'context_lookup'; context: string; values?: Record<string, number> }

export interface TableModifierColumn {
  field: 'label' | 'value'
  label: string
}

export interface TableModifierEntry {
  id: string
  label: string
  value: TableScalar
  refs?: string[]
  style?: string
  picker?: TablePickerMetadata
}

export interface TableModifierListBlock {
  id: string
  kind: 'modifier_list'
  title: string
  columns: TableModifierColumn[]
  entries: TableModifierEntry[]
}

export interface TableGridCellObject {
  value: TableScalar
  style?: string
  refs?: string[]
}

export interface TableGridCellPart {
  key: string
  value: TableScalar
  style?: string
  refs?: string[]
}

export interface TableGridCellPartsObject {
  parts: TableGridCellPart[]
}

export type TableGridCell = TableScalar | TableGridCellObject | TableGridCellPartsObject

export interface TableGridHeaderCell {
  col: string
  value: TableScalar
  span?: number
  style?: string
  refs?: string[]
}

export interface TableGridHeaderRow {
  id?: string
  label: TableScalar
  cells: TableGridHeaderCell[]
}

export interface TableGridRow {
  id: string
  label: TableScalar
  refs?: string[]
  style?: string
  picker?: TablePickerMetadata
  cells: TableGridCell[]
}

export interface TableGridBlock {
  id: string
  kind: 'grid'
  title: string
  columns: string[]
  header: TableGridHeaderRow[]
  rows: TableGridRow[]
}

export type TableBlock = TableModifierListBlock | TableGridBlock

export interface TableDocument {
  title: string
  notes: TableNote[]
  contexts?: TableContextInput[]
  blocks: TableBlock[]
}

export type TableContextValue = string | number

/** Ephemeral per-item picker input (selection, choice option, or quantity). */
export interface TablePickerItemState {
  selected: boolean
  optionId?: string
  quantity?: number
}

/** Ephemeral picker state for one open Table (never persisted). */
export interface TablePickerState {
  contexts: Record<string, TableContextValue>
  entries: Record<string, TablePickerItemState>
}

/** One displayed value in a generic Table helper summary. */
export interface TableHelperMetric {
  id: string
  label: string
  value: string
  unavailable?: boolean
}

/** Result of a generic Table helper calculation over picker state. */
export interface TableHelperResult {
  title: string
  available: boolean
  metrics: TableHelperMetric[]
}

/** Registered read-only calculator layer for a Table slug. */
export interface TableHelperDefinition {
  id: string
  calculate(content: TableDocument, state: TablePickerState): TableHelperResult
}
