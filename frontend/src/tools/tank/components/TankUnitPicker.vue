<script setup lang="ts">
import { computed } from 'vue'
import { X } from '@lucide/vue'
import TankListCounterThumbnail from '@/tools/tank/components/TankListCounterThumbnail.vue'
import type {
  TankUnitPickerEmits,
  TankUnitPickerProps,
} from '@/tools/tank/components/tankUnitPicker'
import { useSearchableCombobox } from '@/composables/useSearchableCombobox'
import { formatNation, searchUnitsByName } from '@/tools/tank/lib/units'
import type { AslUnit } from '@/tools/tank/types'

interface PickerOption {
  key: string
  value: string | null
  unit: AslUnit | null
  label: string
}

const props = withDefaults(defineProps<TankUnitPickerProps>(), {
  selectedUnit: null,
  placeholder: 'Search units…',
  allowNull: false,
  nullOptionLabel: 'None',
  disabled: false,
  disabledReason: null,
  emptyMessage: 'No units available.',
  noResultsMessage: 'No units match your search.',
  testId: 'tank-unit-picker',
})

const emit = defineEmits<TankUnitPickerEmits>()

function buildPickerOptions(units: readonly AslUnit[]): PickerOption[] {
  const options: PickerOption[] = []
  if (props.allowNull) {
    options.push({
      key: '__null__',
      value: null,
      unit: null,
      label: props.nullOptionLabel,
    })
  }
  for (const unit of units) {
    options.push({
      key: unit.id,
      value: unit.id,
      unit,
      label: unit.name,
    })
  }
  return options
}

const {
  baseId,
  rootRef,
  isOpen,
  query,
  activeIndex,
  listboxId,
  activeOptionId,
  optionId,
  openList,
  closeList,
  onInput,
  onKeydown,
  chooseOption,
  onRootClick,
} = useSearchableCombobox<PickerOption>({
  options: (queryValue) => buildPickerOptions(searchUnitsByName(props.options, queryValue)),
  optionValue: (option) => option.value,
  selectedValue: () => props.modelValue,
  disabled: () => props.disabled,
  watchSource: () => props.options,
  onSelect: (option) => {
    emit('update:modelValue', option.value)
    emit('select', option.unit)
  },
})

const inputId = `${baseId}-input`
const disabledReasonId = `${baseId}-disabled-reason`

const filteredUnits = computed<AslUnit[]>(() =>
  searchUnitsByName(props.options, query.value),
)

const pickerOptions = computed<PickerOption[]>(() =>
  buildPickerOptions(filteredUnits.value),
)

const resolvedSelected = computed<AslUnit | null>(() => {
  if (props.modelValue === null) return null
  if (props.selectedUnit) return props.selectedUnit
  return props.options.find((unit) => unit.id === props.modelValue) ?? null
})

const closedLabel = computed<string>(() => {
  if (resolvedSelected.value) return resolvedSelected.value.name
  if (props.modelValue === null && props.allowNull) return props.nullOptionLabel
  return ''
})

const inputValue = computed<string>(() => (isOpen.value ? query.value : closedLabel.value))

const countLabel = computed<string>(() => {
  const count = filteredUnits.value.length
  return `${count} ${count === 1 ? 'unit' : 'units'}`
})

const showEmptyState = computed<boolean>(() => filteredUnits.value.length === 0)

const emptyStateMessage = computed<string>(() => {
  if (!showEmptyState.value) return ''
  if (props.options.length === 0) return props.emptyMessage
  return props.noResultsMessage
})

const showClearButton = computed<boolean>(
  () => !props.disabled && (props.modelValue !== null || query.value !== ''),
)

function unitMetaLabel(unit: AslUnit): string {
  const nation = formatNation(unit.nation)
  const type = unit.type.trim() || (unit.kind === 'vehicle' ? 'Vehicle' : 'Ordnance')
  return [nation, type].filter(Boolean).join(' · ')
}

function isOptionSelected(option: PickerOption): boolean {
  return option.value === props.modelValue
}

function clearSelection(): void {
  if (props.disabled) return
  const hadSelection = props.modelValue !== null
  closeList()
  if (hadSelection) {
    emit('update:modelValue', null)
    emit('select', null)
  }
}

</script>

<template>
  <div
    ref="rootRef"
    :data-test="props.testId"
    class="relative flex min-w-0 flex-col gap-1"
  >
    <div class="relative flex min-w-0 items-center">
      <input
        :id="inputId"
        :value="inputValue"
        type="text"
        role="combobox"
        autocomplete="off"
        aria-autocomplete="list"
        :aria-label="props.label"
        :aria-expanded="isOpen ? 'true' : 'false'"
        :aria-controls="listboxId"
        :aria-activedescendant="activeOptionId"
        :aria-describedby="props.disabled && props.disabledReason ? disabledReasonId : undefined"
        :placeholder="isOpen ? props.placeholder : undefined"
        :disabled="props.disabled"
        :title="props.disabled && props.disabledReason ? props.disabledReason : undefined"
        :data-test="`${props.testId}-input`"
        class="h-8 w-full min-w-0 rounded-md border border-input bg-background px-2 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-45"
        @focus="openList"
        @click="onRootClick"
        @input="onInput"
        @keydown="onKeydown"
      />

      <button
        v-if="showClearButton"
        type="button"
        :data-test="`${props.testId}-clear`"
        :aria-label="`Clear ${props.label}`"
        title="Clear selection"
        class="absolute right-1 flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-45"
        :disabled="props.disabled"
        @mousedown.prevent
        @click="clearSelection"
      >
        <X class="h-3.5 w-3.5" />
      </button>

      <div
        v-if="isOpen"
        class="absolute top-full left-0 z-50 mt-1 w-full min-w-56 overflow-hidden rounded-md border border-border bg-background shadow-lg"
      >
        <div
          :data-test="`${props.testId}-count`"
          aria-live="polite"
          class="border-b border-border/70 px-2 py-1 text-[10px] tabular-nums text-muted-foreground"
        >
          {{ countLabel }}
        </div>

        <div
          :id="listboxId"
          role="listbox"
          :aria-label="`${props.label} options`"
          :data-test="`${props.testId}-listbox`"
          class="max-h-64 overflow-y-auto"
        >
          <button
            v-for="(option, index) in pickerOptions"
            :id="optionId(index)"
            :key="option.key"
            type="button"
            role="option"
            tabindex="-1"
            :aria-selected="isOptionSelected(option) ? 'true' : 'false'"
            :data-test="`${props.testId}-option`"
            :data-unit-id="option.unit?.id"
            :data-unit-kind="option.unit?.kind"
            :data-null-option="option.unit === null ? 'true' : undefined"
            :data-option-index="index"
            class="flex min-h-8 w-full min-w-0 items-center gap-2 px-2 py-1 text-left transition-colors"
            :class="
              activeIndex === index
                ? 'bg-primary/15 text-foreground'
                : 'text-foreground hover:bg-muted/60'
            "
            @mouseenter="activeIndex = index"
            @mousedown.prevent
            @click="chooseOption(option)"
          >
            <TankListCounterThumbnail v-if="option.unit" :unit="option.unit" />
            <span class="min-w-0 flex-1">
              <span
                :data-test="`${props.testId}-option-name`"
                class="block truncate text-xs font-medium"
              >
                {{ option.label }}
              </span>
              <span
                v-if="option.unit"
                :data-test="`${props.testId}-option-meta`"
                class="block truncate text-[10px] text-muted-foreground"
              >
                {{ unitMetaLabel(option.unit) }}
              </span>
            </span>
          </button>

          <p
            v-if="showEmptyState"
            role="presentation"
            :data-test="`${props.testId}-empty`"
            class="px-2 py-3 text-center text-xs text-muted-foreground"
          >
            {{ emptyStateMessage }}
          </p>
        </div>
      </div>
    </div>

    <p
      v-if="props.disabled && props.disabledReason"
      :id="disabledReasonId"
      :data-test="`${props.testId}-disabled-reason`"
      class="text-[10px] leading-snug text-muted-foreground"
    >
      {{ props.disabledReason }}
    </p>
  </div>
</template>
