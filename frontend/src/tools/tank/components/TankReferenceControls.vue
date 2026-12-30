<script setup lang="ts">
import { computed } from 'vue'
import { refDebounced } from '@vueuse/core'
import { X } from '@lucide/vue'
import { filterReferenceUnits, formatNation, parseAslUnits, referenceNations } from '@/tools/tank/lib/units'
import { SEARCH_DEBOUNCE_MS } from '@/lib/utils'
import { useContentStore } from '@/stores/content'
import { useTankToolStore } from '@/tools/tank/store/tankTool'
import type { AslReferenceTypeFilter, AslUnit } from '@/tools/tank/types'

const contentStore = useContentStore()
const store = useTankToolStore()

const TYPE_FILTERS: ReadonlyArray<{ id: Exclude<AslReferenceTypeFilter, null>; label: string }> = [
  { id: 'vehicle', label: 'Vehicles' },
  { id: 'ordnance', label: 'Ordnance' },
]

const units = computed((): AslUnit[] =>
  parseAslUnits(contentStore.activeVehicles, contentStore.activeOrdnance),
)

const nations = computed(() => referenceNations(units.value))

const querySource = computed(() => store.reference.searchQuery)
const debouncedQuery = refDebounced(querySource, SEARCH_DEBOUNCE_MS)

const hasSearch = computed(() => debouncedQuery.value.trim() !== '')
const hasFilters = computed(
  () => store.reference.typeFilter !== null || store.reference.nation !== null,
)
const isDefaultView = computed(() => !hasSearch.value && !hasFilters.value)

const filteredUnits = computed(() =>
  filterReferenceUnits(units.value, {
    query: debouncedQuery.value,
    typeFilter: store.reference.typeFilter,
    nation: store.reference.nation,
  }),
)

const countLabel = computed(
  () => `${filteredUnits.value.length} ${filteredUnits.value.length === 1 ? 'unit' : 'units'}`,
)

function onSearchInput(event: Event): void {
  store.reference.searchQuery = (event.target as HTMLInputElement).value
}

function clearSearch(): void {
  store.reference.searchQuery = ''
}

function setTypeFilter(filter: Exclude<AslReferenceTypeFilter, null>): void {
  store.reference.typeFilter = store.reference.typeFilter === filter ? null : filter
}

function onNationChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  store.reference.nation = value === '' ? null : value
}
</script>

<template>
  <div
    data-test="tank-reference-controls"
    class="flex min-w-0 flex-1 flex-col gap-1.5 @min-[560px]/tank-tool:flex-row @min-[560px]/tank-tool:items-center"
  >
    <div class="relative flex w-full min-w-0 items-center @min-[560px]/tank-tool:flex-1">
      <input
        type="search"
        :value="store.reference.searchQuery"
        placeholder="Search units…"
        aria-label="Search units"
        data-test="tank-reference-search"
        class="h-8 w-full min-w-0 rounded-md border border-input bg-background pr-9 pl-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring @min-[560px]/tank-tool:text-sm"
        @input="onSearchInput"
      />
      <button
        v-if="store.reference.searchQuery"
        type="button"
        data-test="tank-reference-search-clear"
        aria-label="Clear unit search"
        title="Clear search"
        class="absolute right-1 flex h-7 w-7 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        @click="clearSearch"
      >
        <X class="h-3.5 w-3.5" />
      </button>
    </div>

    <div
      class="flex flex-wrap items-center gap-1 @min-[560px]/tank-tool:shrink-0 @min-[560px]/tank-tool:flex-nowrap"
    >
      <div
        role="group"
        aria-label="Filter by unit type"
        data-test="tank-reference-type-filter"
        class="flex items-center gap-0.5 rounded border border-border bg-secondary p-0.5"
      >
        <button
          v-for="filter in TYPE_FILTERS"
          :key="filter.id"
          type="button"
          :data-test="`tank-reference-type-${filter.id}`"
          :aria-pressed="store.reference.typeFilter === filter.id ? 'true' : 'false'"
          class="inline-flex h-7 min-w-0 items-center justify-center rounded px-2 text-[11px] font-semibold transition-colors"
          :class="
            store.reference.typeFilter === filter.id
              ? 'bg-background text-primary shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          "
          @click="setTypeFilter(filter.id)"
        >
          {{ filter.label }}
        </button>
      </div>

      <label class="sr-only" for="tank-reference-nation-select">Filter by nation</label>
      <select
        id="tank-reference-nation-select"
        data-test="tank-reference-nation"
        aria-label="Filter by nation"
        :value="store.reference.nation ?? ''"
        class="h-8 min-w-0 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        @change="onNationChange"
      >
        <option value="">All nations</option>
        <option v-for="nation in nations" :key="nation" :value="nation">
          {{ formatNation(nation) }}
        </option>
      </select>

      <span
        v-if="!isDefaultView"
        data-test="tank-reference-count"
        aria-live="polite"
        class="px-1 text-[11px] tabular-nums text-muted-foreground"
      >
        {{ countLabel }}
      </span>
    </div>
  </div>
</template>
