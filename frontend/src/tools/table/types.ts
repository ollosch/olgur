/**
 * Generic Table content contract rendered by `GameTable`.
 *
 * A Table is passive reference content: a display title, top-level notes, and
 * ordered blocks. Presentation styles and note references are presentation-only;
 * note markers are never embedded in display strings.
 */

export type TableScalar = string | number

export interface TableNote {
  id: string
  marker?: string
  text?: string
  style?: string
}

export interface TableModifierColumn {
  field: 'label' | 'value'
  label: string
}

export type TableBucketType = 'additive' | 'multiplicative'

export interface TableBucket {
  id: string
  label: string
  type: TableBucketType
}

export interface TableFactor {
  numerator: number
  denominator: number
}

export interface TableModifierEntry {
  id: string
  label: string
  value: TableScalar
  refs?: string[]
  style?: string
  bucket?: string
  amount?: number
  manual?: boolean
  factor?: TableFactor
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
  buckets: TableBucket[]
  blocks: TableBlock[]
}
