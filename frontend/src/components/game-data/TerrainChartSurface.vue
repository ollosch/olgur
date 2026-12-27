<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { ChevronRight, Settings, X } from '@lucide/vue'
import ToolSurface from '@/components/game-data/ToolSurface.vue'
import TerrainChartSettingsPopover from '@/components/game-data/TerrainChartSettingsPopover.vue'
import { terrainEffectsChart } from '@/data/asl/terrainEffectsChart'
import {
  getVisibleTerrainColumns,
  searchTerrainChart,
  type TerrainChartTableRow,
} from '@/lib/terrainChart'
import {
  loadTerrainChartPreferences,
  normalizeTerrainChartPreferences,
  resetTerrainChartPreferences,
  saveTerrainChartPreferences,
  toggleTerrainChartColumn,
  toggleTerrainChartDto,
  toggleTerrainChartPto,
  toggleTerrainChartRow,
  type TerrainChartPreferences,
} from '@/lib/terrainChartPreferences'
import { useTerrainChartStore } from '@/stores/terrainChart'
import type { TerrainChartId, TerrainColumnId } from '@/types/terrainChart'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const dataset = terrainEffectsChart
const store = useTerrainChartStore()
const preferences = ref<TerrainChartPreferences>(loadTerrainChartPreferences())
const settingsOpen = ref(false)
const settingsRoot = ref<HTMLElement | null>(null)
const surfaceRoot = ref<HTMLElement | null>(null)
const legendOpen = ref(false)

onClickOutside(settingsRoot, () => {
  settingsOpen.value = false
})

// Capture Escape so an open settings popover closes before a surrounding modal.
// `preventDefault` tells the modal's dismissable layer not to close as well.
function onKeyDown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || !settingsOpen.value) return
  event.preventDefault()
  settingsOpen.value = false
}

onMounted(() => {
  document.addEventListener('keydown', onKeyDown, { capture: true })
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeyDown, { capture: true })
})

const COLUMN_WIDTH_CLASSES: Record<TerrainColumnId, string> = {
  rule: 'min-w-[3.5rem]',
  terrain: 'min-w-[10.5rem]',
  example: 'min-w-[8rem]',
  los: 'min-w-[9rem]',
  tem: 'min-w-[8rem]',
  infantry: 'min-w-[6.5rem]',
  cavalry: 'min-w-[6.5rem]',
  horse_drawn: 'min-w-[6.5rem]',
  motorcycle: 'min-w-[6.5rem]',
  armored_car: 'min-w-[6.5rem]',
  fully_tracked: 'min-w-[6.5rem]',
  halftrack: 'min-w-[6.5rem]',
  truck: 'min-w-[6.5rem]',
  kindle: 'min-w-[6.5rem]',
  fortifiable: 'min-w-[7rem]',
  notes: 'min-w-[16rem]',
}

const effectivePreferences = computed((): TerrainChartPreferences => {
  const selected = preferences.value
  return {
    ...selected,
    pto: selected.pto || store.revealChartOverrides.includes('G'),
    dto: selected.dto || store.revealChartOverrides.includes('F'),
    hiddenRows: selected.hiddenRows.filter(
      (rowId) => !store.revealRowOverrides.includes(rowId),
    ),
  }
})

const visibleColumns = computed(() =>
  getVisibleTerrainColumns(dataset, effectivePreferences.value),
)

const searchResult = computed(() =>
  searchTerrainChart(dataset, effectivePreferences.value, store.searchQuery),
)

const activeCharts = computed(() =>
  dataset.charts.filter((chart) => {
    if (chart.kind === 'base') return true
    if (chart.kind === 'dto') return effectivePreferences.value.dto
    return effectivePreferences.value.pto
  }),
)

const matchCountLabel = computed(
  () =>
    `${searchResult.value.matchCount} ${
      searchResult.value.matchCount === 1 ? 'match' : 'matches'
    }`,
)

const emptyMessage = computed(() => {
  const query = store.searchQuery.trim()
  if (query) return `No terrain matches “${query}”.`
  return 'No terrain rows are visible.'
})

const showHiddenChartHints = computed(
  () => searchResult.value.matchCount === 0 && searchResult.value.hiddenChartHints.length > 0,
)

function columnWidthClass(columnId: TerrainColumnId): string {
  return COLUMN_WIDTH_CLASSES[columnId]
}

function isHighlighted(row: TerrainChartTableRow): boolean {
  return store.targetRowId === row.id
}

function updatePreferences(next: TerrainChartPreferences): void {
  store.clearHighlight()
  preferences.value = next
  saveTerrainChartPreferences(next)
}

function onSearchInput(event: Event): void {
  store.clearHighlight()
  store.setSearchQuery((event.target as HTMLInputElement).value)
}

function clearSearch(): void {
  store.clearHighlight()
  store.clearSearchQuery()
}

function togglePto(): void {
  updatePreferences(toggleTerrainChartPto(preferences.value))
}

function toggleDto(): void {
  updatePreferences(toggleTerrainChartDto(preferences.value))
}

function enableChart(chartKind: 'base' | 'dto' | 'pto'): void {
  if (chartKind === 'dto') {
    updatePreferences(toggleTerrainChartDto(preferences.value))
    return
  }
  if (chartKind === 'pto') {
    updatePreferences(toggleTerrainChartPto(preferences.value))
  }
}

function toggleColumn(columnId: TerrainColumnId): void {
  updatePreferences(toggleTerrainChartColumn(preferences.value, columnId, dataset))
}

function toggleRow(rowId: string): void {
  updatePreferences(toggleTerrainChartRow(preferences.value, rowId, dataset))
}

function setRowIdsVisible(rowIds: string[], visible: boolean): void {
  const hidden = new Set(preferences.value.hiddenRows)
  for (const rowId of rowIds) {
    if (visible) hidden.delete(rowId)
    else hidden.add(rowId)
  }
  updatePreferences(
    normalizeTerrainChartPreferences(
      { ...preferences.value, hiddenRows: [...hidden] },
      dataset,
    ),
  )
}

function setChartRowsVisible(chartId: TerrainChartId, visible: boolean): void {
  const chart = dataset.charts.find((entry) => entry.id === chartId)
  if (!chart) return
  setRowIdsVisible(
    chart.rows.map((row) => row.id),
    visible,
  )
}

function setAllRowsVisible(visible: boolean): void {
  setRowIdsVisible(
    dataset.charts.flatMap((chart) => chart.rows.map((row) => row.id)),
    visible,
  )
}

function resetRows(): void {
  updatePreferences(
    normalizeTerrainChartPreferences(
      { ...preferences.value, hiddenRows: [] },
      dataset,
    ),
  )
}

function showAllColumns(): void {
  updatePreferences(
    normalizeTerrainChartPreferences(
      { ...preferences.value, hiddenColumns: [] },
      dataset,
    ),
  )
}

function resetPreferences(): void {
  updatePreferences(resetTerrainChartPreferences(dataset))
}

function chartTitleFor(chartId: TerrainChartId): string {
  return dataset.charts.find((chart) => chart.id === chartId)?.title ?? chartId
}

function computeRevealOverrides(rowId: string): {
  chartIds: TerrainChartId[]
  rowIds: string[]
} {
  const ownerChart = dataset.charts.find((chart) =>
    chart.rows.some((row) => row.id === rowId),
  )
  if (!ownerChart) return { chartIds: [], rowIds: [] }

  const chartIds: TerrainChartId[] = []
  if (ownerChart.kind === 'dto' && !preferences.value.dto) chartIds.push('F')
  if (ownerChart.kind === 'pto' && !preferences.value.pto) chartIds.push('G')
  const rowIds = preferences.value.hiddenRows.includes(rowId) ? [rowId] : []
  return { chartIds, rowIds }
}

function findRowElement(rowId: string): HTMLElement | null {
  const root = surfaceRoot.value
  if (!root) return null
  const rowElements = root.querySelectorAll<HTMLElement>('tr[data-terrain-row-id]')
  for (const element of rowElements) {
    if (element.dataset.terrainRowId === rowId) return element
  }
  return null
}

watch(
  [() => store.targetRowId, () => props.open],
  async ([rowId, open]) => {
    if (!open || !rowId) return
    if (store.searchQuery) store.clearSearchQuery()
    store.setRevealOverrides(computeRevealOverrides(rowId))
    await nextTick()
    findRowElement(rowId)?.scrollIntoView({ block: 'center' })
  },
  { immediate: true, flush: 'post' },
)

watch(
  () => props.open,
  (open) => {
    if (!open) store.clearHighlight()
  },
)
</script>

<template>
  <ToolSurface
    tool="terrain-chart"
    :open="props.open"
    title="Terrain Effects Chart"
    @close="emit('close')"
  >
    <div
      ref="surfaceRoot"
      data-test="terrain-chart-surface"
      class="@container/terrain-chart flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div
        data-test="terrain-chart-controls"
        class="flex shrink-0 flex-col gap-2 border-b border-border bg-background p-2 @min-[560px]/terrain-chart:flex-row @min-[560px]/terrain-chart:items-center @min-[560px]/terrain-chart:px-3"
      >
        <div
          class="relative flex w-full min-w-0 items-center @min-[560px]/terrain-chart:flex-1"
        >
          <input
            type="search"
            :value="store.searchQuery"
            placeholder="Search terrain…"
            aria-label="Search terrain"
            data-test="terrain-chart-search"
            class="h-7 w-full min-w-0 rounded-md border border-input bg-background pr-20 pl-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring @min-[560px]/terrain-chart:text-sm"
            @input="onSearchInput"
          />
          <div class="absolute right-1 flex items-center gap-1">
            <span
              data-test="terrain-chart-match-count"
              aria-live="polite"
              class="text-[10px] tabular-nums text-muted-foreground"
            >
              {{ matchCountLabel }}
            </span>
            <button
              v-if="store.searchQuery"
              type="button"
              data-test="terrain-chart-search-clear"
              aria-label="Clear terrain search"
              title="Clear search"
              class="flex h-7 w-7 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              @click="clearSearch"
            >
              <X class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div
          class="flex flex-wrap items-center gap-1 @min-[560px]/terrain-chart:shrink-0 @min-[560px]/terrain-chart:flex-nowrap"
        >
          <button
            type="button"
            data-test="terrain-chart-pto-toggle"
            :aria-pressed="preferences.pto"
            aria-label="Toggle PTO terrain"
            title="Show or hide PTO terrain (G chart)"
            class="inline-flex h-7 shrink-0 items-center justify-center rounded border border-border bg-secondary px-2 text-[11px] font-semibold text-muted-foreground transition-colors active:bg-muted"
            :class="preferences.pto ? 'bg-muted text-primary' : ''"
            @click="togglePto"
          >
            PTO
          </button>
          <button
            type="button"
            data-test="terrain-chart-dto-toggle"
            :aria-pressed="preferences.dto"
            aria-label="Toggle DTO terrain"
            title="Show or hide DTO/Desert terrain (F chart)"
            class="inline-flex h-7 shrink-0 items-center justify-center rounded border border-border bg-secondary px-2 text-[11px] font-semibold text-muted-foreground transition-colors active:bg-muted"
            :class="preferences.dto ? 'bg-muted text-primary' : ''"
            @click="toggleDto"
          >
            DTO
          </button>

          <div ref="settingsRoot" class="relative shrink-0">
            <button
              type="button"
              data-test="terrain-chart-settings-trigger"
              aria-label="Terrain Effects Chart settings"
              aria-haspopup="dialog"
              :aria-expanded="settingsOpen"
              title="Terrain Effects Chart settings"
              class="inline-flex h-7 w-7 items-center justify-center rounded border border-border bg-secondary text-muted-foreground transition-colors active:bg-muted"
              :class="settingsOpen ? 'bg-muted text-foreground' : ''"
              @click="settingsOpen = !settingsOpen"
            >
              <Settings class="h-3.5 w-3.5" />
            </button>
            <TerrainChartSettingsPopover
              v-if="settingsOpen"
              :preferences="preferences"
              @toggle-column="toggleColumn"
              @toggle-row="toggleRow"
              @set-chart-rows-visible="setChartRowsVisible"
              @set-all-rows-visible="setAllRowsVisible"
              @reset-rows="resetRows"
              @show-all-columns="showAllColumns"
              @reset="resetPreferences"
            />
          </div>
        </div>
      </div>

      <div data-test="terrain-chart-body" class="min-h-0 flex-1 overflow-y-auto">
        <div
          v-if="searchResult.matches.length === 0"
          data-test="terrain-chart-empty"
          class="flex flex-col items-center gap-2 p-6 text-center text-xs text-muted-foreground"
        >
          <p>{{ emptyMessage }}</p>
          <div
            v-if="showHiddenChartHints"
            data-test="terrain-chart-hidden-hints"
            class="space-y-1"
          >
            <p
              v-for="hint in searchResult.hiddenChartHints"
              :key="hint.chartId"
              class="flex flex-wrap items-center justify-center gap-1"
            >
              <span>
                {{ hint.count }} matching {{ hint.count === 1 ? 'row' : 'rows' }} in
                {{ hint.chartTitle }}.
              </span>
              <button
                type="button"
                :data-test="`terrain-chart-enable-chart-${hint.chartId}`"
                :aria-label="`Enable ${hint.chartTitle}`"
                class="inline-flex h-7 items-center rounded border border-border bg-secondary px-2 text-[11px] font-semibold text-foreground transition-colors active:bg-muted"
                @click="enableChart(hint.chartKind)"
              >
                Show {{ hint.chartId }}
              </button>
            </p>
          </div>
          <div class="flex flex-wrap justify-center gap-1">
            <button
              v-if="store.searchQuery"
              type="button"
              data-test="terrain-chart-empty-clear-search"
              class="inline-flex h-7 items-center rounded border border-border bg-secondary px-2 text-[11px] font-semibold text-foreground transition-colors active:bg-muted"
              @click="clearSearch"
            >
              Clear search
            </button>
            <button
              v-if="preferences.hiddenRows.length > 0"
              type="button"
              data-test="terrain-chart-empty-show-all-rows"
              class="inline-flex h-7 items-center rounded border border-border bg-secondary px-2 text-[11px] font-semibold text-foreground transition-colors active:bg-muted"
              @click="setAllRowsVisible(true)"
            >
              Show all rows
            </button>
            <button
              type="button"
              data-test="terrain-chart-empty-reset"
              class="inline-flex h-7 items-center rounded border border-border bg-secondary px-2 text-[11px] font-semibold text-muted-foreground transition-colors hover:text-foreground active:bg-muted"
              @click="resetPreferences"
            >
              Reset to defaults
            </button>
          </div>
        </div>

        <div
          v-else
          data-test="terrain-chart-table-scroll"
          class="min-h-0 overflow-x-auto"
        >
          <table
            data-test="terrain-chart-table"
            class="w-full border-collapse text-left text-xs text-foreground"
          >
            <thead class="sticky top-0 z-20 bg-card">
              <tr>
                <th
                  v-for="column in visibleColumns"
                  :key="column.id"
                  scope="col"
                  :data-column-id="column.id"
                  :class="[
                    columnWidthClass(column.id),
                    'sticky top-0 z-20 border-b border-border bg-card px-2 py-1.5 text-left align-bottom font-semibold text-foreground',
                    column.id === 'terrain' ? 'left-0 z-30' : '',
                  ]"
                >
                  {{ column.label }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in searchResult.matches"
                :key="row.id"
                :data-terrain-row-id="row.id"
                :data-chart-id="row.chartId"
                :data-highlighted="isHighlighted(row) ? 'true' : undefined"
                :class="isHighlighted(row) ? 'bg-primary/15' : ''"
              >
                <template v-for="column in visibleColumns" :key="column.id">
                  <th
                    v-if="column.id === 'terrain'"
                    scope="row"
                    :data-column-id="column.id"
                    :class="[
                      columnWidthClass(column.id),
                      'sticky left-0 z-10 whitespace-pre-line border-b border-border/70 px-2 py-1.5 text-left align-top font-medium',
                      isHighlighted(row) ? 'bg-muted' : 'bg-background',
                    ]"
                  >
                    <span class="flex items-start gap-1">
                      <span
                        data-test="terrain-chart-badge"
                        class="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-muted text-[10px] font-bold text-muted-foreground"
                        :title="chartTitleFor(row.chartId)"
                      >
                        {{ row.chartId }}
                      </span>
                      <span
                        data-test="terrain-chart-label"
                        class="whitespace-pre-line"
                        :class="[
                          row.flags.concealment ? 'text-red-400' : '',
                          row.flags.rallyDrm ? 'underline' : '',
                        ]"
                      >
                        {{ row.label
                        }}<span v-if="row.crossRef" class="ml-1 text-muted-foreground">{{
                          row.crossRef
                        }}</span>
                      </span>
                    </span>
                  </th>
                  <td
                    v-else
                    :data-column-id="column.id"
                    :class="[
                      columnWidthClass(column.id),
                      'whitespace-pre-line border-b border-border/70 px-2 py-1.5 align-top',
                    ]"
                  >
                    {{ row.cells[column.id] }}
                  </td>
                </template>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div
        data-test="terrain-chart-legend"
        class="shrink-0 border-t border-border bg-background"
      >
        <button
          type="button"
          data-test="terrain-chart-legend-toggle"
          :aria-expanded="legendOpen"
          aria-controls="terrain-chart-legend-panel"
          class="flex min-h-8 w-full items-center gap-1 px-3 py-1.5 text-left text-xs font-semibold text-foreground transition-colors hover:bg-muted/40"
          @click="legendOpen = !legendOpen"
        >
          <ChevronRight
            class="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform"
            :class="legendOpen ? 'rotate-90' : ''"
          />
          <span>Legend &amp; notes</span>
        </button>
        <div
          v-if="legendOpen"
          id="terrain-chart-legend-panel"
          data-test="terrain-chart-legend-panel"
          class="max-h-48 space-y-2 overflow-y-auto border-t border-border/70 px-3 py-2 text-[11px] text-muted-foreground"
        >
          <section
            v-for="chart in activeCharts"
            :key="chart.id"
            data-test="terrain-chart-legend-chart"
            :data-chart-id="chart.id"
            class="space-y-1"
          >
            <p class="text-[10px] font-semibold tracking-wide text-foreground uppercase">
              {{ chart.title }}
            </p>
            <p
              v-for="(line, index) in chart.legend"
              :key="`legend-${index}`"
              class="whitespace-pre-line"
            >
              {{ line }}
            </p>
            <p
              v-for="(line, index) in chart.notes ?? []"
              :key="`note-${index}`"
              class="whitespace-pre-line"
            >
              {{ line }}
            </p>
          </section>
        </div>
      </div>
    </div>
  </ToolSurface>
</template>
