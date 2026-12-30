import type { AslUnit } from '@/tools/tank/types'

/** Picker value is a unit id, or null for no selection/manual profile. */
export type TankUnitPickerValue = string | null

/** Public props for the reusable Tank Tool searchable unit picker. */
export interface TankUnitPickerProps {
  /** Selected unit id, or null when no unit/manual profile is selected. */
  modelValue: TankUnitPickerValue
  /** Current option list supplied by the parent for this independent picker. */
  options: readonly AslUnit[]
  /**
   * Explicit selected unit supplied by the parent. Kept separate from options
   * so the closed control can show it even when it is absent from options.
   */
  selectedUnit?: AslUnit | null
  /** Accessible name for the combobox and clear action. */
  label: string
  /** Placeholder shown while the input is open and empty. */
  placeholder?: string
  /** Offer a leading null/manual option that emits a null value. */
  allowNull?: boolean
  /** Label for the optional null/manual option and its closed selection state. */
  nullOptionLabel?: string
  disabled?: boolean
  /** Visible/accessibility reason shown when the picker is disabled. */
  disabledReason?: string | null
  /** Empty-data message when there are no options to search. */
  emptyMessage?: string
  /** No-results message when the current search matches no unit names. */
  noResultsMessage?: string
  /** Prefix for data-test hooks so multiple independent pickers are distinguishable. */
  testId?: string
}

/** Events emitted by TankUnitPicker. */
export interface TankUnitPickerEmits {
  (event: 'update:modelValue', value: TankUnitPickerValue): void
  (event: 'select', unit: AslUnit | null): void
}
