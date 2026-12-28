<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { X } from '@lucide/vue'
import TankListCounterThumbnail from '@/components/tank/TankListCounterThumbnail.vue'
import type {
  TankUnitPickerEmits,
  TankUnitPickerProps,
} from '@/components/tank/tankUnitPicker'
import { formatNation, searchUnitsByName } from '@/lib/asl/units'
import type { AslUnit } from '@/types/asl'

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

const baseId = useId()
const inputId = `${baseId}-input`
const listboxId = `${baseId}-listbox`
const disabledReasonId = `${baseId}-disabled-reason`

const rootRef = ref<HTMLElement | null>(null)
const isOpen = ref(false)
const query = ref('')
const activeIndex = ref(-1)

const filteredUnits = computed<AslUnit[]>(() =>
  searchUnitsByName(props.options, query.value),
)

const pickerOptions = computed<PickerOption[]>(() => {
  const options: PickerOption[] = []
  if (props.allowNull) {
    options.push({
      key: '__null__',
      value: null,
      unit: null,
      label: props.nullOptionLabel,
    })
  }
  for (const unit of filteredUnits.value) {
    options.push({
      key: unit.id,
      value: unit.id,
      unit,
      label: unit.name,
    })
  }
  return options
})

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

const activeOptionId = computed<string | undefined>(() => {
  if (!isOpen.value || activeIndex.value < 0) return undefined
  if (activeIndex.value >= pickerOptions.value.length) return undefined
  return optionId(activeIndex.value)
})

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

function optionId(index: number): string {
  return `${baseId}-option-${index}`
}

function unitMetaLabel(unit: AslUnit): string {
  const nation = formatNation(unit.nation)
  const type = unit.type.trim() || (unit.kind === 'vehicle' ? 'Vehicle' : 'Ordnance')
  return [nation, type].filter(Boolean).join(' · ')
}

function initialActiveIndex(): number {
  const options = pickerOptions.value
  if (options.length === 0) return -1
  const selectedIndex = options.findIndex((option) => option.value === props.modelValue)
  return selectedIndex >= 0 ? selectedIndex : 0
}

function scrollActiveIntoView(): void {
  if (activeIndex.value < 0) return
  void nextTick(() => {
    const options = rootRef.value?.querySelectorAll<HTMLElement>('[role="option"]')
    options?.[activeIndex.value]?.scrollIntoView?.({ block: 'nearest' })
  })
}

function openList(): void {
  if (props.disabled || isOpen.value) return
  query.value = ''
  isOpen.value = true
  activeIndex.value = initialActiveIndex()
  scrollActiveIntoView()
}

function closeList(): void {
  isOpen.value = false
  query.value = ''
  activeIndex.value = -1
}

function onInput(event: Event): void {
  if (props.disabled) return
  query.value = (event.target as HTMLInputElement).value
  isOpen.value = true
  activeIndex.value = pickerOptions.value.length > 0 ? 0 : -1
  scrollActiveIntoView()
}

function moveActive(delta: 1 | -1): void {
  const count = pickerOptions.value.length
  if (count === 0) {
    activeIndex.value = -1
    return
  }
  if (activeIndex.value < 0) {
    activeIndex.value = delta > 0 ? 0 : count - 1
  } else {
    activeIndex.value = (activeIndex.value + delta + count) % count
  }
  scrollActiveIntoView()
}

function onKeydown(event: KeyboardEvent): void {
  if (props.disabled) return
  switch (event.key) {
    case 'ArrowDown': {
      event.preventDefault()
      if (!isOpen.value) {
        openList()
      } else {
        moveActive(1)
      }
      break
    }
    case 'ArrowUp': {
      event.preventDefault()
      if (!isOpen.value) {
        openList()
        const count = pickerOptions.value.length
        activeIndex.value = count > 0 ? count - 1 : -1
        scrollActiveIntoView()
      } else {
        moveActive(-1)
      }
      break
    }
    case 'Enter': {
      if (!isOpen.value) {
        event.preventDefault()
        openList()
        break
      }
      const option = pickerOptions.value[activeIndex.value]
      if (option) {
        event.preventDefault()
        chooseOption(option)
      }
      break
    }
    case 'Escape': {
      if (isOpen.value) {
        event.preventDefault()
        event.stopPropagation()
        closeList()
      }
      break
    }
    case 'Tab': {
      if (isOpen.value) closeList()
      break
    }
  }
}

function chooseOption(option: PickerOption): void {
  closeList()
  emit('update:modelValue', option.value)
  emit('select', option.unit)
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

function onRootClick(): void {
  if (!isOpen.value) openList()
}

onClickOutside(rootRef, () => {
  if (isOpen.value) closeList()
})

watch(
  () => props.disabled,
  (disabled) => {
    if (disabled) closeList()
  },
)

watch(
  () => props.options,
  () => {
    if (!isOpen.value) return
    const count = pickerOptions.value.length
    if (count === 0) {
      activeIndex.value = -1
    } else if (activeIndex.value >= count || activeIndex.value < 0) {
      activeIndex.value = 0
    }
  },
)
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
            :aria-selected="activeIndex === index ? 'true' : 'false'"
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
