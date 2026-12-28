<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { refDebounced } from '@vueuse/core'
import { X } from '@lucide/vue'
import TankListCounterThumbnail from '@/components/tank/TankListCounterThumbnail.vue'
import TankUnitDetail from '@/components/tank/TankUnitDetail.vue'
import {
  filterReferenceUnits,
  formatNation,
  parseAslUnits,
  referenceNations,
} from '@/lib/asl/units'
import { SEARCH_DEBOUNCE_MS } from '@/lib/utils'
import { useContentStore } from '@/stores/content'
import { useTankToolStore } from '@/stores/tankTool'
import type { AslReferenceTypeFilter, AslUnit } from '@/types/asl'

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

const selectedUnit = computed(
  () => units.value.find((unit) => unit.id === store.reference.selectedUnitId) ?? null,
)

const countLabel = computed(
  () => `${filteredUnits.value.length} ${filteredUnits.value.length === 1 ? 'unit' : 'units'}`,
)

const emptyListMessage = computed(() => {
  if (units.value.length === 0) return 'No vehicle or ordnance data is available.'
  if (hasSearch.value) return 'No units match your search.'
  if (!hasFilters.value) return 'Search or choose a filter to browse units.'
  return 'No units match the current filters.'
})

const listRef = ref<HTMLElement | null>(null)

function setSearchQuery(value: string): void {
  store.reference.searchQuery = value
}

function onSearchInput(event: Event): void {
  setSearchQuery((event.target as HTMLInputElement).value)
}

function clearSearch(): void {
  setSearchQuery('')
}

function setTypeFilter(filter: Exclude<AslReferenceTypeFilter, null>): void {
  store.reference.typeFilter = store.reference.typeFilter === filter ? null : filter
}

function onNationChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  store.reference.nation = value === '' ? null : value
}

function selectUnit(unit: AslUnit): void {
  store.reference.selectedUnitId = unit.id
}

function back(): void {
  store.reference.selectedUnitId = null
}

function scrollSelectedIntoView(): void {
  const id = store.reference.selectedUnitId
  const list = listRef.value
  if (!id || !list) return
  const rows = list.querySelectorAll<HTMLElement>('[data-test="tank-reference-row"]')
  for (const row of Array.from(rows)) {
    if (row.dataset.unitId === id) {
      row.scrollIntoView?.({ block: 'nearest' })
      return
    }
  }
}

watch(
  () => [store.reference.selectedUnitId, filteredUnits.value.length] as const,
  async () => {
    await nextTick()
    scrollSelectedIntoView()
  },
)

onMounted(() => {
  void nextTick().then(scrollSelectedIntoView)
})
</script>

<template>
  <div
    data-test="tank-reference"
    class="@container/tank-reference flex min-h-0 flex-1 flex-col overflow-hidden"
  >
    <h2 class="sr-only">Reference</h2>

    <div
      data-test="tank-reference-controls"
      class="flex shrink-0 flex-col gap-1.5 border-b border-border bg-background p-1.5 @min-[560px]/tank-reference:flex-row @min-[560px]/tank-reference:items-center @min-[560px]/tank-reference:px-2.5"
    >
      <div
        class="relative flex w-full min-w-0 items-center @min-[560px]/tank-reference:flex-1"
      >
        <input
          type="search"
          :value="store.reference.searchQuery"
          placeholder="Search units…"
          aria-label="Search units"
          data-test="tank-reference-search"
          class="h-8 w-full min-w-0 rounded-md border border-input bg-background pr-9 pl-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring @min-[560px]/tank-reference:text-sm"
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
        class="flex flex-wrap items-center gap-1 @min-[560px]/tank-reference:shrink-0 @min-[560px]/tank-reference:flex-nowrap"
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

    <div
      data-test="tank-reference-layout"
      class="flex min-h-0 flex-1 flex-col @min-[560px]/tank-reference:flex-row"
    >
      <div
        data-test="tank-reference-list-pane"
        :class="[
          'min-h-0 min-w-0 flex-col border-b border-border/70 @min-[560px]/tank-reference:w-56 @min-[560px]/tank-reference:flex-none @min-[560px]/tank-reference:border-b-0 @min-[560px]/tank-reference:border-r',
          selectedUnit ? 'hidden @min-[560px]/tank-reference:flex' : 'flex',
        ]"
      >
        <div
          ref="listRef"
          data-test="tank-reference-list"
          class="min-h-0 flex-1 overflow-y-auto p-0.5"
        >
          <p
            v-if="filteredUnits.length === 0"
            data-test="tank-reference-empty"
            class="p-3 text-center text-xs text-muted-foreground"
          >
            {{ emptyListMessage }}
          </p>
          <div v-else class="flex flex-col gap-0.5">
            <button
              v-for="unit in filteredUnits"
              :key="unit.id"
              type="button"
              data-test="tank-reference-row"
              :data-unit-id="unit.id"
              :data-unit-kind="unit.kind"
              :data-selected="selectedUnit?.id === unit.id ? 'true' : 'false'"
              :aria-pressed="selectedUnit?.id === unit.id ? 'true' : 'false'"
              class="flex min-h-8 w-full min-w-0 items-center gap-1.5 rounded px-1.5 py-0.5 text-left transition-colors"
              :class="
                selectedUnit?.id === unit.id
                  ? 'bg-primary/15 text-foreground'
                  : 'text-foreground hover:bg-muted/60'
              "
              @click="selectUnit(unit)"
            >
              <TankListCounterThumbnail :unit="unit" />
              <span class="min-w-0 flex-1">
                <span data-test="tank-reference-row-name" class="block truncate text-xs font-medium">
                  {{ unit.name }}
                </span>
                <span
                  v-if="unit.type"
                  data-test="tank-reference-row-type"
                  class="block truncate text-[10px] text-muted-foreground"
                >
                  {{ unit.type }}
                </span>
              </span>
            </button>
          </div>
        </div>
      </div>

      <div
        data-test="tank-reference-detail-pane"
        :class="[
          'min-h-0 min-w-0 flex-1 flex-col overflow-hidden',
          selectedUnit ? 'flex' : 'hidden @min-[560px]/tank-reference:flex',
        ]"
      >
        <TankUnitDetail v-if="selectedUnit" :unit="selectedUnit" @back="back" />
        <div
          v-else
          data-test="tank-reference-detail-empty"
          class="flex min-h-0 flex-1 items-center justify-center p-6 text-center text-xs text-muted-foreground"
        >
          Select a unit to view its details.
        </div>
      </div>
    </div>
  </div>
</template>
