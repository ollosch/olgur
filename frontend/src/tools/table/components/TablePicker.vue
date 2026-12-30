<script setup lang="ts">
import { computed } from 'vue'
import { X } from '@lucide/vue'
import RuleContent from '@/components/RuleContent.vue'
import type { TablePickerEmits, TablePickerProps } from '@/tools/table/components/tablePicker'
import { useSearchableCombobox } from '@/composables/useSearchableCombobox'
import { plainRuleContentText } from '@/lib/renderContent'
import { searchTables } from '@/tools/table/lib/tableSearch'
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

const resolvedSelected = computed<GameDatum | null>(() => {
  if (props.selectedTable) return props.selectedTable
  if (props.modelValue === null) return null
  return props.tables.find((table) => table.id === props.modelValue) ?? null
})

const closedLabel = computed<string>(() =>
  plainRuleContentText(resolvedSelected.value?.name ?? ''),
)

const inputValue = computed<string>(() => (isOpen.value ? query.value : closedLabel.value))

const {
  rootRef,
  isOpen,
  query,
  activeIndex,
  listboxId,
  activeOptionId,
  optionId,
  initialActiveIndex,
  scrollActiveIntoView,
  openList,
  onInput,
  onKeydown,
  chooseOption,
  onRootClick,
} = useSearchableCombobox<GameDatum>({
  options: (queryValue) => searchTables(props.tables, queryValue),
  optionValue: (table) => table.id,
  selectedValue: () => props.modelValue,
  watchSource: () => props.tables,
  onSelect: (table) => {
    emit('update:modelValue', table.id)
    emit('select', table)
  },
})

const filteredTables = computed<GameDatum[]>(() => searchTables(props.tables, query.value))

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

function isTableSelected(table: GameDatum): boolean {
  return table.id === props.modelValue
}

function clearSearch(): void {
  query.value = ''
  activeIndex.value = initialActiveIndex()
  scrollActiveIntoView()
}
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
        :aria-label="`Clear ${props.label} search`"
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
            :aria-selected="isTableSelected(table) ? 'true' : 'false'"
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
            @click="chooseOption(table)"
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
