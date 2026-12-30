<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { refDebounced } from '@vueuse/core'
import TankListCounterThumbnail from '@/tools/tank/components/TankListCounterThumbnail.vue'
import TankReferenceQuickActions from '@/tools/tank/components/TankReferenceQuickActions.vue'
import TankUnitDetail from '@/tools/tank/components/TankUnitDetail.vue'
import { filterReferenceUnits, parseAslUnits } from '@/tools/tank/lib/units'
import { SEARCH_DEBOUNCE_MS } from '@/lib/utils'
import { useContentStore } from '@/stores/content'
import { useTankToolStore } from '@/tools/tank/store/tankTool'
import type { AslUnit } from '@/tools/tank/types'

const contentStore = useContentStore()
const store = useTankToolStore()

const units = computed((): AslUnit[] =>
  parseAslUnits(contentStore.activeVehicles, contentStore.activeOrdnance),
)

const querySource = computed(() => store.reference.searchQuery)
const debouncedQuery = refDebounced(querySource, SEARCH_DEBOUNCE_MS)

const hasSearch = computed(() => debouncedQuery.value.trim() !== '')
const hasFilters = computed(
  () => store.reference.typeFilter !== null || store.reference.nation !== null,
)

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

const emptyListMessage = computed(() => {
  if (units.value.length === 0) return 'No vehicle or ordnance data is available.'
  if (hasSearch.value) return 'No units match your search.'
  if (!hasFilters.value) return 'Search or choose a filter to browse units.'
  return 'No units match the current filters.'
})

const listRef = ref<HTMLElement | null>(null)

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
            <div
              v-for="unit in filteredUnits"
              :key="unit.id"
              data-test="tank-reference-row-item"
              :data-unit-id="unit.id"
              class="flex min-w-0 items-center gap-0.5 rounded"
              :class="selectedUnit?.id === unit.id ? 'bg-primary/15' : ''"
            >
              <button
                type="button"
                data-test="tank-reference-row"
                :data-unit-id="unit.id"
                :data-unit-kind="unit.kind"
                :data-selected="selectedUnit?.id === unit.id ? 'true' : 'false'"
                :aria-pressed="selectedUnit?.id === unit.id ? 'true' : 'false'"
                class="flex min-h-8 min-w-0 flex-1 items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-foreground transition-colors"
                :class="
                  selectedUnit?.id === unit.id ? 'text-foreground' : 'hover:bg-muted/60'
                "
                @click="selectUnit(unit)"
              >
                <TankListCounterThumbnail :unit="unit" />
                <span class="min-w-0 flex-1">
                  <span
                    data-test="tank-reference-row-name"
                    class="block truncate text-xs font-medium"
                  >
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
              <TankReferenceQuickActions :unit="unit" />
            </div>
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
