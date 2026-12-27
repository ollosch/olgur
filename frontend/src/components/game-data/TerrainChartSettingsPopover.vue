<script setup lang="ts">
import { computed, ref } from 'vue'
import { terrainEffectsChart } from '@/data/asl/terrainEffectsChart'
import { normalizeTerrainChartPreferences, type TerrainChartPreferences } from '@/lib/terrainChartPreferences'
import type {
  TerrainChartId,
  TerrainColumnGroup,
  TerrainColumnId,
} from '@/types/terrainChart'

const props = defineProps<{
  preferences: TerrainChartPreferences
}>()

const emit = defineEmits<{
  'toggle-column': [columnId: TerrainColumnId]
  'toggle-row': [rowId: string]
  'set-chart-rows-visible': [chartId: TerrainChartId, visible: boolean]
  'set-all-rows-visible': [visible: boolean]
  'reset-rows': []
  'show-all-columns': []
  reset: []
}>()

const COLUMN_GROUPS: { id: TerrainColumnGroup; label: string }[] = [
  { id: 'identity', label: 'Identity' },
  { id: 'fire', label: 'Fire-LOS' },
  { id: 'mf', label: 'MF Entrance Costs' },
  { id: 'mp', label: 'MP Entrance Costs' },
  { id: 'misc', label: 'Miscellaneous' },
]

const document = terrainEffectsChart
const rowFilter = ref('')

const normalizedPreferences = computed(() =>
  normalizeTerrainChartPreferences(props.preferences, document),
)

const columnGroups = computed(() =>
  COLUMN_GROUPS.map((group) => ({
    ...group,
    columns: document.columns.filter((column) => column.group === group.id),
  })),
)

const filteredCharts = computed(() => {
  const query = rowFilter.value.trim().toLowerCase()
  return document.charts
    .map((chart) => ({
      ...chart,
      rows: query
        ? chart.rows.filter((row) =>
            [row.label, row.rule, row.crossRef ?? ''].some((value) =>
              value.toLowerCase().includes(query),
            ),
          )
        : chart.rows,
    }))
    .filter((chart) => chart.rows.length > 0)
})

const hasFilteredRows = computed(() => filteredCharts.value.length > 0)

function isColumnVisible(column: { id: TerrainColumnId }): boolean {
  return (
    column.id === 'terrain' ||
    !normalizedPreferences.value.hiddenColumns.includes(column.id)
  )
}

function isRowVisible(rowId: string): boolean {
  return !normalizedPreferences.value.hiddenRows.includes(rowId)
}
</script>

<template>
  <div
    data-test="terrain-chart-settings-popover"
    role="dialog"
    aria-label="Terrain Effects Chart settings"
    class="absolute top-full right-0 z-50 mt-1 max-h-96 w-80 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-md border border-border bg-popover p-3 text-xs text-popover-foreground shadow-md"
  >
    <section class="space-y-2">
      <div class="flex items-center justify-between gap-2">
        <p class="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
          Columns
        </p>
        <button
          type="button"
          data-test="terrain-chart-show-all-columns"
          class="inline-flex h-7 shrink-0 items-center rounded border border-border bg-secondary px-2 text-[10px] font-semibold text-foreground transition-colors active:bg-muted"
          @click="emit('show-all-columns')"
        >
          Show all columns
        </button>
      </div>

      <div
        v-for="group in columnGroups"
        :key="group.id"
        :data-terrain-column-group="group.id"
        class="space-y-0.5"
      >
        <p class="text-[10px] font-semibold text-muted-foreground">{{ group.label }}</p>
        <label
          v-for="column in group.columns"
          :key="column.id"
          class="flex min-h-7 cursor-pointer items-center gap-2 rounded px-1 hover:bg-muted/50"
          :class="column.id === 'terrain' ? 'cursor-default' : ''"
        >
          <input
            type="checkbox"
            :data-terrain-column-checkbox="column.id"
            :checked="isColumnVisible(column)"
            :disabled="column.id === 'terrain'"
            class="size-3.5 shrink-0 accent-primary disabled:opacity-60"
            @change="emit('toggle-column', column.id)"
          />
          <span :class="column.id === 'terrain' ? 'text-muted-foreground' : ''">
            {{ column.label }}
          </span>
        </label>
      </div>
    </section>

    <section class="mt-3 space-y-2 border-t border-border pt-3">
      <div class="flex flex-wrap items-center justify-between gap-1">
        <p class="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
          Rows
        </p>
        <div class="flex flex-wrap items-center gap-1">
          <button
            type="button"
            data-test="terrain-chart-rows-select-all"
            class="inline-flex h-7 shrink-0 items-center rounded border border-border bg-secondary px-1.5 text-[10px] font-semibold text-foreground transition-colors active:bg-muted"
            @click="emit('set-all-rows-visible', true)"
          >
            Select all
          </button>
          <button
            type="button"
            data-test="terrain-chart-rows-clear-all"
            class="inline-flex h-7 shrink-0 items-center rounded border border-border bg-secondary px-1.5 text-[10px] font-semibold text-foreground transition-colors active:bg-muted"
            @click="emit('set-all-rows-visible', false)"
          >
            Clear
          </button>
          <button
            type="button"
            data-test="terrain-chart-rows-reset"
            class="inline-flex h-7 shrink-0 items-center rounded border border-border bg-secondary px-1.5 text-[10px] font-semibold text-muted-foreground transition-colors hover:text-foreground active:bg-muted"
            @click="emit('reset-rows')"
          >
            Reset rows
          </button>
        </div>
      </div>

      <input
        v-model="rowFilter"
        type="search"
        aria-label="Filter terrain rows"
        placeholder="Filter rows…"
        data-test="terrain-chart-row-filter"
        class="h-7 w-full min-w-0 rounded-md border border-input bg-background px-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
      />

      <div v-if="hasFilteredRows" class="space-y-2">
        <div
          v-for="chart in filteredCharts"
          :key="chart.id"
          :data-terrain-row-group="chart.id"
          class="space-y-0.5"
        >
          <div class="flex items-center justify-between gap-1">
            <span
              class="min-w-0 truncate text-[10px] font-semibold text-muted-foreground uppercase"
            >
              {{ chart.title }}
            </span>
            <div class="flex shrink-0 items-center gap-1">
              <button
                type="button"
                :data-test="`terrain-chart-rows-select-all-${chart.id}`"
                :aria-label="`Select all ${chart.title} rows`"
                class="inline-flex h-7 shrink-0 items-center rounded border border-border bg-secondary px-1.5 text-[10px] font-semibold text-foreground transition-colors active:bg-muted"
                @click="emit('set-chart-rows-visible', chart.id, true)"
              >
                Select all
              </button>
              <button
                type="button"
                :data-test="`terrain-chart-rows-clear-${chart.id}`"
                :aria-label="`Clear ${chart.title} rows`"
                class="inline-flex h-7 shrink-0 items-center rounded border border-border bg-secondary px-1.5 text-[10px] font-semibold text-foreground transition-colors active:bg-muted"
                @click="emit('set-chart-rows-visible', chart.id, false)"
              >
                Clear
              </button>
            </div>
          </div>
          <label
            v-for="row in chart.rows"
            :key="row.id"
            :data-terrain-row-option="row.id"
            class="flex min-h-7 cursor-pointer items-center gap-2 rounded px-1 hover:bg-muted/50"
          >
            <input
              type="checkbox"
              :data-terrain-row-checkbox="row.id"
              :checked="isRowVisible(row.id)"
              class="size-3.5 shrink-0 accent-primary"
              @change="emit('toggle-row', row.id)"
            />
            <span class="min-w-0 truncate">{{ row.label }}</span>
            <span v-if="row.crossRef" class="shrink-0 text-muted-foreground">
              {{ row.crossRef }}
            </span>
          </label>
        </div>
      </div>
      <p
        v-else
        data-test="terrain-chart-row-filter-empty"
        class="text-[11px] text-muted-foreground"
      >
        No rows match.
      </p>
    </section>

    <div class="mt-3 flex items-center justify-between border-t border-border pt-3">
      <button
        type="button"
        data-test="terrain-chart-preferences-reset"
        class="inline-flex h-7 items-center rounded px-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        @click="emit('reset')"
      >
        Reset to defaults
      </button>
    </div>
  </div>
</template>
