<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { X } from '@lucide/vue'
import RuleContent from '@/components/RuleContent.vue'
import type { TablePickerEmits, TablePickerProps } from '@/components/game-data/tablePicker'
import { searchTables } from '@/lib/tableSearch'
import type { GameDatum } from '@/types/domain'

const props = withDefaults(defineProps<TablePickerProps>(), {
  modelValue: null,
  selectedTable: null,
  label: 'Tables',
  placeholder: 'Search tables…',
  emptyMessage: 'No tables available.',
  noResultsMessage: 'No tables match your search.',
  testId: 'table-picker',
})

const emit = defineEmits<TablePickerEmits>()

const baseId = useId()
const listboxId = `${baseId}-listbox`

const rootRef = ref<HTMLElement | null>(null)
const isOpen = ref(false)
const query = ref('')
const activeIndex = ref(-1)

const filteredTables = computed<GameDatum[]>(() => searchTables(props.tables, query.value))

const resolvedSelected = computed<GameDatum | null>(() => {
  if (props.selectedTable) return props.selectedTable
  if (props.modelValue === null) return null
  return props.tables.find((table) => table.id === props.modelValue) ?? null
})

const closedLabel = computed<string>(() => resolvedSelected.value?.name ?? '')

const inputValue = computed<string>(() => (isOpen.value ? query.value : closedLabel.value))

const activeOptionId = computed<string | undefined>(() => {
  if (!isOpen.value || activeIndex.value < 0) return undefined
  if (activeIndex.value >= filteredTables.value.length) return undefined
  return optionId(activeIndex.value)
})

const countLabel = computed<string>(() => {
  const count = filteredTables.value.length
  return `${count} ${count === 1 ? 'table' : 'tables'}`
})

const showEmptyState = computed<boolean>(() => filteredTables.value.length === 0)

const emptyStateMessage = computed<string>(() => {
  if (!showEmptyState.value) return ''
  if (props.tables.length === 0) return props.emptyMessage
  return props.noResultsMessage
})

const showClearButton = computed<boolean>(() => isOpen.value && query.value !== '')

function optionId(index: number): string {
  return `${baseId}-option-${index}`
}

function initialActiveIndex(): number {
  if (filteredTables.value.length === 0) return -1
  const selectedIndex = filteredTables.value.findIndex((table) => table.id === props.modelValue)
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
  if (isOpen.value) return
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
  query.value = (event.target as HTMLInputElement).value
  isOpen.value = true
  activeIndex.value = filteredTables.value.length > 0 ? 0 : -1
  scrollActiveIntoView()
}

function moveActive(delta: 1 | -1): void {
  const count = filteredTables.value.length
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
        const count = filteredTables.value.length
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
      const table = filteredTables.value[activeIndex.value]
      if (table) {
        event.preventDefault()
        chooseTable(table)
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

function chooseTable(table: GameDatum): void {
  closeList()
  emit('update:modelValue', table.id)
  emit('select', table)
}

function clearSearch(): void {
  query.value = ''
  activeIndex.value = initialActiveIndex()
  scrollActiveIntoView()
}

function onRootClick(): void {
  if (!isOpen.value) openList()
}

onClickOutside(rootRef, () => {
  if (isOpen.value) closeList()
})

watch(
  () => props.tables,
  () => {
    if (!isOpen.value) return
    const count = filteredTables.value.length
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
    class="relative flex min-w-0 flex-1 flex-col"
  >
    <div class="relative flex min-w-0 items-center">
      <input
        :value="inputValue"
        type="text"
        role="combobox"
        autocomplete="off"
        aria-autocomplete="list"
        :aria-label="props.label"
        :aria-expanded="isOpen ? 'true' : 'false'"
        :aria-controls="listboxId"
        :aria-activedescendant="activeOptionId"
        :placeholder="isOpen ? props.placeholder : undefined"
        :data-test="`${props.testId}-input`"
        class="h-8 w-full min-w-0 rounded-md border border-input bg-background px-2 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        @focus="openList"
        @click="onRootClick"
        @input="onInput"
        @keydown="onKeydown"
      />

      <button
        v-if="showClearButton"
        type="button"
        :data-test="`${props.testId}-clear`"
        aria-label="Clear table search"
        title="Clear search"
        class="absolute right-1 flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        @mousedown.prevent
        @click="clearSearch"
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
            v-for="(table, index) in filteredTables"
            :id="optionId(index)"
            :key="table.id"
            type="button"
            role="option"
            tabindex="-1"
            :aria-selected="activeIndex === index ? 'true' : 'false'"
            :data-test="`${props.testId}-option`"
            :data-table-id="table.id"
            :data-table-slug="table.slug"
            :data-option-index="index"
            class="flex min-h-8 w-full min-w-0 items-center gap-2 px-2 py-1 text-left transition-colors"
            :class="
              activeIndex === index
                ? 'bg-primary/15 text-foreground'
                : 'text-foreground hover:bg-muted/60'
            "
            @mouseenter="activeIndex = index"
            @mousedown.prevent
            @click="chooseTable(table)"
          >
            <span class="min-w-0 flex-1">
              <span
                :data-test="`${props.testId}-option-name`"
                class="block min-w-0 truncate text-xs font-medium"
              >
                <RuleContent :content="table.name" :module-id="table.module_id" />
              </span>
              <span
                v-if="table.slug"
                :data-test="`${props.testId}-option-slug`"
                class="block truncate text-[10px] text-muted-foreground"
              >
                {{ table.slug }}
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
  </div>
</template>
