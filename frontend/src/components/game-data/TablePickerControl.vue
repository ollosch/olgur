<script setup lang="ts">
import { computed } from 'vue'
import {
  formatSignedInteger,
  pickerItemKey,
  setPickerItemSelected,
  updatePickerItemState,
} from '@/lib/tablePicker'
import type { TablePickerMetadata, TablePickerState } from '@/types/table'

defineOptions({ name: 'TablePickerControl' })

const props = withDefaults(
  defineProps<{
    blockId: string
    itemId: string
    picker: TablePickerMetadata
    state: TablePickerState
    contribution: number | null
    itemLabel?: string
  }>(),
  {
    itemLabel: undefined,
  },
)

const selection = computed(() => props.state.entries[pickerItemKey(props.blockId, props.itemId)])
const selected = computed(() => selection.value?.selected ?? false)
const choiceOptions = computed(() =>
  props.picker.type === 'choice' ? props.picker.options : [],
)
const selectedOptionId = computed(() => {
  const current = selection.value?.optionId
  if (current !== undefined) return current
  return choiceOptions.value[0]?.id ?? ''
})
const quantity = computed(() => selection.value?.quantity ?? 1)

function onToggle(event: Event): void {
  const checked = (event.target as HTMLInputElement).checked
  setPickerItemSelected(props.state, props.blockId, props.itemId, props.picker, checked)
}

function onChoiceChange(event: Event): void {
  const optionId = (event.target as HTMLSelectElement).value
  updatePickerItemState(props.state, props.blockId, props.itemId, { optionId })
}

function onQuantityInput(event: Event): void {
  const parsed = Number.parseInt((event.target as HTMLInputElement).value, 10)
  updatePickerItemState(props.state, props.blockId, props.itemId, {
    quantity: Number.isFinite(parsed) ? parsed : 0,
  })
}
</script>

<template>
  <span
    data-picker-control
    :data-picker-type="picker.type"
    class="inline-flex items-center gap-1.5 text-xs"
  >
    <input
      type="checkbox"
      data-picker-toggle
      :checked="selected"
      :aria-label="`Include ${itemLabel ?? itemId}`"
      class="h-3.5 w-3.5 shrink-0 accent-primary"
      @change="onToggle"
    />

    <select
      v-if="picker.type === 'choice'"
      data-picker-choice
      :disabled="!selected"
      :value="selectedOptionId"
      :aria-label="`Option for ${itemLabel ?? itemId}`"
      class="h-6 rounded border border-input bg-background px-1 text-xs text-foreground disabled:opacity-50"
      @change="onChoiceChange"
    >
      <option v-for="option in choiceOptions" :key="option.id" :value="option.id">
        {{ option.label }}
      </option>
    </select>

    <input
      v-else-if="picker.type === 'quantity'"
      type="number"
      step="1"
      min="0"
      data-picker-quantity
      :disabled="!selected"
      :value="quantity"
      :aria-label="`Quantity for ${itemLabel ?? itemId}`"
      class="h-6 w-16 rounded border border-input bg-background px-1 text-xs text-foreground disabled:opacity-50"
      @input="onQuantityInput"
    />

    <span
      v-if="selected"
      data-picker-contribution
      class="font-semibold tabular-nums text-foreground"
    >
      {{ contribution === null ? '—' : formatSignedInteger(contribution) }}
    </span>
  </span>
</template>
