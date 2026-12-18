<script setup lang="ts">
import { reactive } from 'vue'
import {
  isRangeChoiceContext,
  mapNumberToChoice,
  rangeChoiceInputValue,
  setContextValue,
} from '@/lib/tablePicker'
import type { TableContextInput, TablePickerState } from '@/types/table'

defineOptions({ name: 'TableContextControls' })

const props = defineProps<{
  contexts: TableContextInput[]
  state: TablePickerState
}>()

const rangeInputs = reactive<Record<string, string>>({})

for (const context of props.contexts) {
  if (isRangeChoiceContext(context)) {
    rangeInputs[context.id] = String(
      rangeChoiceInputValue(context, props.state.contexts[context.id]),
    )
  }
}

function rangeInputValue(context: TableContextInput): string {
  return (
    rangeInputs[context.id] ??
    String(rangeChoiceInputValue(context, props.state.contexts[context.id]))
  )
}

function onRangeInput(context: TableContextInput, event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  rangeInputs[context.id] = raw
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed)) return
  const mapped = mapNumberToChoice(context, parsed)
  if (mapped !== null) setContextValue(props.state, context.id, mapped)
}

function onChoiceChange(context: TableContextInput, event: Event): void {
  setContextValue(props.state, context.id, (event.target as HTMLSelectElement).value)
}

function onNumberInput(context: TableContextInput, event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  const parsed = Number.parseInt(raw, 10)
  if (Number.isFinite(parsed)) setContextValue(props.state, context.id, parsed)
}

function resolvedChoiceLabel(context: TableContextInput): string {
  if (context.type !== 'choice') return ''
  const value = props.state.contexts[context.id]
  return context.choices?.find((choice) => choice.value === value)?.label ?? ''
}
</script>

<template>
  <section
    data-table-contexts
    class="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-muted/20 p-3"
  >
    <label
      v-for="context in contexts"
      :key="context.id"
      :for="`table-context-${context.id}`"
      class="flex flex-col gap-1 text-xs"
    >
      <span data-context-label class="font-medium text-muted-foreground">{{ context.label }}</span>

      <select
        v-if="context.type === 'choice' && !isRangeChoiceContext(context)"
        :id="`table-context-${context.id}`"
        data-context-input
        data-context-kind="choice"
        :data-context-id="context.id"
        :value="String(state.contexts[context.id] ?? '')"
        class="h-7 rounded border border-input bg-background px-1.5 text-xs text-foreground"
        @change="onChoiceChange(context, $event)"
      >
        <option v-for="choice in context.choices ?? []" :key="choice.value" :value="choice.value">
          {{ choice.label }}
        </option>
      </select>

      <span
        v-else-if="context.type === 'choice'"
        class="inline-flex items-center gap-1.5"
      >
        <input
          :id="`table-context-${context.id}`"
          type="number"
          step="1"
          data-context-input
          data-context-kind="range"
          :data-context-id="context.id"
          :value="rangeInputValue(context)"
          class="h-7 w-20 rounded border border-input bg-background px-1.5 text-xs text-foreground"
          @input="onRangeInput(context, $event)"
        />
        <span data-context-resolved class="text-muted-foreground">
          {{ resolvedChoiceLabel(context) }}
        </span>
      </span>

      <input
        v-else
        :id="`table-context-${context.id}`"
        type="number"
        step="1"
        data-context-input
        data-context-kind="number"
        :data-context-id="context.id"
        :min="context.min"
        :max="context.max"
        :value="state.contexts[context.id]"
        class="h-7 w-20 rounded border border-input bg-background px-1.5 text-xs text-foreground"
        @input="onNumberInput(context, $event)"
      />
    </label>
  </section>
</template>
