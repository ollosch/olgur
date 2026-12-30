import type { GameDatum } from '@/types/domain'

/** Public props for the inline searchable Table picker. */
export interface TablePickerProps {
  /** Selected table id, or null when no table is selected yet. */
  modelValue: string | null
  /** Active tables available for selection. */
  tables: readonly GameDatum[]
  /**
   * Explicit selected table supplied by the parent so the closed control can
   * show it even when it is absent from the current option list.
   */
  selectedTable?: GameDatum | null
  /** Accessible name for the combobox and listbox. */
  label?: string
  /** Placeholder shown while the input is open and empty. */
  placeholder?: string
  /** Empty-data message when there are no tables to search. */
  emptyMessage?: string
  /** No-results message when the current search matches no table. */
  noResultsMessage?: string
  /** Prefix for data-test hooks. */
  testId?: string
}

/** Events emitted by TablePicker. */
export interface TablePickerEmits {
  (event: 'update:modelValue', value: string): void
  (event: 'select', table: GameDatum): void
}
