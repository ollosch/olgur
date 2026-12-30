<script setup lang="ts">
import { computed, defineComponent, h, ref, watch, type PropType } from 'vue'
import { ArrowLeft, ChevronRight, Star, X } from '@lucide/vue'
import { toast } from 'vue-sonner'
import RuleContent from '@/components/RuleContent.vue'
import ToolSurface from '@/tools/shell/ToolSurface.vue'
import ToolSurfaceHeader from '@/tools/shell/ToolSurfaceHeader.vue'
import { terrainEffectsChart } from '@/tools/terrain-chart/data/terrainEffectsChart'
import {
  getTerrainChartRuleReference,
  getVisibleTerrainRows,
  isTerrainChartEnabled,
  searchTerrainChart,
  type TerrainChartTableRow,
} from '@/tools/terrain-chart/lib/terrainChart'
import {
  defaultTerrainChartPreferences,
  resetTerrainChartPreferences,
  toggleTerrainChartBookmark,
  toggleTerrainChartDto,
  toggleTerrainChartPto,
  type TerrainChartPreferences,
} from '@/tools/terrain-chart/lib/terrainChartPreferences'
import { ruleLinkToken } from '@/tools/sop/lib/sopContent'
import { useTerrainChartStore } from '@/tools/terrain-chart/store/terrainChart'
import type {
  TerrainChartId,
  TerrainColumnGroup,
} from '@/tools/terrain-chart/types'

type SaveTerrainChartPreferences = (state: TerrainChartPreferences) => boolean | Promise<boolean>
type UpdateTerrainChartPreferences = (state: TerrainChartPreferences) => void

const props = withDefaults(
  defineProps<{
    open: boolean
    moduleId?: string | null
    preferences?: TerrainChartPreferences | null
    savePreferences?: SaveTerrainChartPreferences | null
    updatePreferences?: UpdateTerrainChartPreferences | null
  }>(),
  {
    moduleId: null,
    preferences: null,
    savePreferences: null,
    updatePreferences: null,
  },
)

const emit = defineEmits<{
  close: []
}>()

const dataset = terrainEffectsChart
const store = useTerrainChartStore()
const workingPreferences = ref<TerrainChartPreferences>(
  props.preferences
    ? { ...props.preferences, bookmarks: [...props.preferences.bookmarks] }
    : defaultTerrainChartPreferences(),
)
const legendOpen = ref(false)
const savingPreferences = ref(false)

watch(
  () => props.preferences,
  (value) => {
    if (value) {
      workingPreferences.value = { ...value, bookmarks: [...value.bookmarks] }
    }
  },
  { immediate: true, deep: true },
)

const GROUP_ORDER: TerrainColumnGroup[] = ['identity', 'fire', 'mf', 'mp', 'misc']
const GROUP_TITLES: Record<TerrainColumnGroup, string> = {
  identity: 'Identity',
  fire: 'Fire/LOS',
  mf: 'MF Entrance Costs',
  mp: 'MP Entrance Costs',
  misc: 'Miscellaneous/Notes',
}

const effectivePreferences = computed((): TerrainChartPreferences => {
  const selected = workingPreferences.value
  return {
    ...selected,
    pto: selected.pto || store.revealChartOverrides.includes('G'),
    dto: selected.dto || store.revealChartOverrides.includes('F'),
  }
})

const searchResult = computed(() =>
  searchTerrainChart(dataset, effectivePreferences.value, store.searchQuery),
)

const eligibleRows = computed(() =>
  getVisibleTerrainRows(dataset, effectivePreferences.value),
)

const selectedRow = computed((): TerrainChartTableRow | null => {
  if (!store.selectedRowId) return null
  return eligibleRows.value.find((row) => row.id === store.selectedRowId) ?? null
})

const activeCharts = computed(() =>
  dataset.charts.filter((chart) =>
    isTerrainChartEnabled(chart, effectivePreferences.value),
  ),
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

const canPersistPreferences = computed((): boolean => props.savePreferences !== null)

interface DetailField {
  id: string
  label: string
  kind: 'rule' | 'text'
  value: string
}

interface DetailGroup {
  id: TerrainColumnGroup
  title: string
  fields: DetailField[]
}

const detailGroups = computed((): DetailGroup[] => {
  const row = selectedRow.value
  if (!row) return []
  return GROUP_ORDER.map((groupId) => {
    const fields: DetailField[] = dataset.columns
      .filter((column) => column.group === groupId)
      .map((column) => {
        if (column.id === 'rule') {
          return {
            id: column.id,
            label: column.label,
            kind: 'rule' as const,
            value: getTerrainChartRuleReference(row, row.chartId),
          }
        }
        return {
          id: column.id,
          label: column.label,
          kind: 'text' as const,
          value: row.cells[column.id],
        }
      })
      .filter((field) => field.kind === 'rule' || field.value.trim() !== '')
    return { id: groupId, title: GROUP_TITLES[groupId], fields }
  }).filter((group) => group.fields.length > 0)
})

const TerrainChartBookmarkButton = defineComponent({
  name: 'TerrainChartBookmarkButton',
  props: {
    testId: { type: String, required: true },
    rowId: { type: String as PropType<string | null>, default: null },
    label: { type: String, required: true },
    bookmarked: { type: Boolean, required: true },
  },
  emits: ['toggle'],
  setup(bookmarkProps, { emit: emitBookmark }) {
    return () =>
      h(
        'button',
        {
          type: 'button',
          'data-test': bookmarkProps.testId,
          ...(bookmarkProps.rowId ? { 'data-bookmark-row-id': bookmarkProps.rowId } : {}),
          'aria-pressed': bookmarkProps.bookmarked,
          'aria-label': bookmarkProps.bookmarked
            ? `Remove bookmark from ${bookmarkProps.label}`
            : `Bookmark ${bookmarkProps.label}`,
          title: bookmarkProps.bookmarked ? 'Remove bookmark' : 'Bookmark terrain',
          class: [
            'flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
            bookmarkProps.bookmarked ? 'text-amber-400' : '',
          ],
          onClick: () => emitBookmark('toggle'),
        },
        [
          h(Star, {
            class: ['h-3.5 w-3.5', bookmarkProps.bookmarked ? 'fill-current' : ''],
          }),
        ],
      )
  },
})

const TerrainChartDetailGroup = defineComponent({
  name: 'TerrainChartDetailGroup',
  props: {
    group: { type: Object as PropType<DetailGroup>, required: true },
    moduleId: { type: String as PropType<string | null>, default: null },
    compact: { type: Boolean, default: false },
  },
  setup(groupProps) {
    return () => {
      const { group } = groupProps
      const labelWidth = groupProps.compact ? 'w-24' : 'w-32'
      return h(
        'section',
        {
          'data-test': 'terrain-chart-group',
          'data-group-id': group.id,
        },
        [
          h(
            'h4',
            {
              class: 'mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground',
            },
            group.title,
          ),
          h(
            'dl',
            { class: 'space-y-1' },
            group.fields.map((field) =>
              h(
                'div',
                {
                  key: field.id,
                  'data-test': 'terrain-chart-field',
                  'data-field-id': field.id,
                  class: 'flex items-baseline gap-2',
                },
                [
                  h(
                    'dt',
                    {
                      class: [
                        labelWidth,
                        'shrink-0 text-[10px] text-muted-foreground',
                        groupProps.compact ? '' : 'break-words',
                      ],
                    },
                    field.label,
                  ),
                  h(
                    'dd',
                    {
                      ...(field.kind === 'text' && field.id === 'example'
                        ? { 'data-test': 'terrain-chart-detail-example' }
                        : {}),
                      class:
                        field.kind === 'rule'
                          ? 'min-w-0 flex-1 text-xs text-foreground'
                          : 'min-w-0 flex-1 whitespace-pre-line break-words text-xs text-foreground',
                    },
                    field.kind === 'rule'
                      ? h(RuleContent, {
                          content: ruleLinkToken(field.value),
                          moduleId: groupProps.moduleId,
                          'data-test': 'terrain-chart-detail-rule',
                        })
                      : field.value,
                  ),
                ],
              ),
            ),
          ),
        ],
      )
    }
  },
})

const identityGroup = computed(
  () => detailGroups.value.find((group) => group.id === 'identity') ?? null,
)
const otherDetailGroups = computed(() =>
  detailGroups.value.filter((group) => group.id !== 'identity'),
)

function chartTitleFor(chartId: TerrainChartId): string {
  return dataset.charts.find((chart) => chart.id === chartId)?.title ?? chartId
}

function isBookmarked(rowId: string): boolean {
  return workingPreferences.value.bookmarks.includes(rowId)
}

function isSelected(row: TerrainChartTableRow): boolean {
  return store.selectedRowId === row.id
}

function ensureSelectionEligible(next: TerrainChartPreferences): void {
  const selected = store.selectedRowId
  if (!selected) return
  const eligible = getVisibleTerrainRows(dataset, next)
  if (!eligible.some((row) => row.id === selected)) {
    store.clearSelection()
  }
}

function applyPreferences(next: TerrainChartPreferences): void {
  store.clearRevealOverrides()
  workingPreferences.value = { ...next, bookmarks: [...next.bookmarks] }
  props.updatePreferences?.(next)
  ensureSelectionEligible(next)
}

function onSearchInput(event: Event): void {
  store.setSearchQuery((event.target as HTMLInputElement).value)
}

function clearSearch(): void {
  store.clearSearchQuery()
}

function togglePto(): void {
  applyPreferences(toggleTerrainChartPto(workingPreferences.value, dataset))
}

function toggleDto(): void {
  applyPreferences(toggleTerrainChartDto(workingPreferences.value, dataset))
}

function enableChart(chartKind: 'dto' | 'pto'): void {
  if (chartKind === 'dto') {
    applyPreferences(toggleTerrainChartDto(workingPreferences.value, dataset))
    return
  }
  applyPreferences(toggleTerrainChartPto(workingPreferences.value, dataset))
}

function toggleBookmark(rowId: string): void {
  applyPreferences(toggleTerrainChartBookmark(workingPreferences.value, rowId, dataset))
}

function resetPreferences(): void {
  applyPreferences(resetTerrainChartPreferences(dataset))
}

function selectRow(row: TerrainChartTableRow): void {
  store.selectRow(row.id)
}

function clearSelection(): void {
  store.clearSelection()
}

async function savePreferencesState(): Promise<void> {
  if (savingPreferences.value) return

  if (!props.savePreferences) {
    toast.error('Could not save Terrain Effects Chart preferences.')
    return
  }

  savingPreferences.value = true
  try {
    const saved = await props.savePreferences({
      pto: workingPreferences.value.pto,
      dto: workingPreferences.value.dto,
      bookmarks: [...workingPreferences.value.bookmarks],
    })
    if (saved) {
      toast.success('Terrain Effects Chart preferences saved.')
    } else {
      toast.error('Could not save Terrain Effects Chart preferences.')
    }
  } catch {
    toast.error('Could not save Terrain Effects Chart preferences.')
  } finally {
    savingPreferences.value = false
  }
}

function computeRevealChartIds(rowId: string): TerrainChartId[] {
  const ownerChart = dataset.charts.find((chart) =>
    chart.rows.some((row) => row.id === rowId),
  )
  if (!ownerChart) return []
  if (ownerChart.kind === 'dto' && !workingPreferences.value.dto) return [ownerChart.id]
  if (ownerChart.kind === 'pto' && !workingPreferences.value.pto) return [ownerChart.id]
  return []
}

watch(
  [() => store.selectedRowId, () => props.open],
  ([rowId, open]) => {
    if (!open) return
    if (!rowId) {
      store.clearRevealOverrides()
      return
    }
    store.setRevealOverrides({ chartIds: computeRevealChartIds(rowId) })
  },
  { immediate: true, flush: 'post' },
)

watch(
  () => props.open,
  (open, wasOpen) => {
    if (!open && wasOpen) store.clearSelection()
  },
)
</script>

<template>
  <ToolSurface
    tool="terrain-chart"
    :open="props.open"
    title="Terrain Effects Chart"
    @close="emit('close')"
    v-slot="{ chrome }"
  >
    <div
      data-test="terrain-chart-surface"
      class="@container/terrain-chart flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <ToolSurfaceHeader :chrome="chrome">
        <template #title>
          <span
            data-test="terrain-chart-panel-title"
            aria-label="Terrain Effects Chart"
            title="Terrain Effects Chart"
            class="min-w-0 shrink truncate text-sm font-semibold text-foreground"
          >
            TEC
          </span>
        </template>
        <div
          data-test="terrain-chart-controls"
          class="flex w-full shrink-0 flex-col gap-2 @min-[560px]/terrain-chart:flex-row @min-[560px]/terrain-chart:items-center"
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
              class="h-8 w-full min-w-0 rounded-md border border-input bg-background pr-20 pl-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring @min-[560px]/terrain-chart:text-sm"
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
              :aria-pressed="workingPreferences.pto"
              aria-label="Toggle PTO terrain"
              title="Show or hide PTO terrain (G chart)"
              class="inline-flex h-7 shrink-0 items-center justify-center rounded border border-border bg-secondary px-2 text-[11px] font-semibold text-muted-foreground transition-colors active:bg-muted"
              :class="workingPreferences.pto ? 'bg-muted text-primary' : ''"
              @click="togglePto"
            >
              PTO
            </button>
            <button
              type="button"
              data-test="terrain-chart-dto-toggle"
              :aria-pressed="workingPreferences.dto"
              aria-label="Toggle DTO terrain"
              title="Show or hide DTO/Desert terrain (F chart)"
              class="inline-flex h-7 shrink-0 items-center justify-center rounded border border-border bg-secondary px-2 text-[11px] font-semibold text-muted-foreground transition-colors active:bg-muted"
              :class="workingPreferences.dto ? 'bg-muted text-primary' : ''"
              @click="toggleDto"
            >
              DTO
            </button>
            <button
              type="button"
              data-test="terrain-chart-reset"
              aria-label="Reset terrain preferences to defaults"
              title="Reset"
              class="inline-flex h-7 shrink-0 items-center justify-center rounded border border-border bg-secondary px-2 text-[11px] font-semibold text-muted-foreground transition-colors hover:text-foreground active:bg-muted"
              @click="resetPreferences"
            >
              Reset
            </button>
            <button
              type="button"
              data-test="terrain-chart-save"
              :disabled="savingPreferences || !canPersistPreferences"
              :title="
                canPersistPreferences ? undefined : 'Available when signed in and online'
              "
              class="inline-flex h-7 shrink-0 items-center justify-center rounded bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50 disabled:hover:opacity-100"
              @click="savePreferencesState"
            >
              {{ savingPreferences ? 'Saving…' : 'Save' }}
            </button>
          </div>
        </div>
      </ToolSurfaceHeader>

      <div
        data-test="terrain-chart-layout"
        class="flex min-h-0 flex-1 flex-col @min-[560px]/terrain-chart:flex-row"
      >
        <div
          data-test="terrain-chart-list-pane"
          :class="[
            'min-h-0 min-w-0 flex-col border-b border-border/70 @min-[560px]/terrain-chart:w-60 @min-[560px]/terrain-chart:flex-none @min-[560px]/terrain-chart:border-b-0 @min-[560px]/terrain-chart:border-r',
            selectedRow ? 'hidden @min-[560px]/terrain-chart:flex' : 'flex',
          ]"
        >
          <div
            data-test="terrain-chart-list"
            class="min-h-0 flex-1 overflow-y-auto p-1"
          >
            <div
              v-if="searchResult.matches.length === 0"
              data-test="terrain-chart-empty"
              class="flex flex-col items-center gap-2 p-4 text-center text-xs text-muted-foreground"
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
                  type="button"
                  data-test="terrain-chart-empty-reset"
                  aria-label="Reset terrain preferences to defaults"
                  title="Reset"
                  class="inline-flex h-7 items-center rounded border border-border bg-secondary px-2 text-[11px] font-semibold text-muted-foreground transition-colors hover:text-foreground active:bg-muted"
                  @click="resetPreferences"
                >
                  Reset
                </button>
              </div>
            </div>

            <div v-else class="flex flex-col gap-0.5">
              <div
                v-for="row in searchResult.matches"
                :key="row.id"
                data-test="terrain-chart-row"
                :data-terrain-row-id="row.id"
                :data-chart-id="row.chartId"
                :data-selected="isSelected(row) ? 'true' : 'false'"
                :data-bookmarked="isBookmarked(row.id) ? 'true' : 'false'"
                :aria-current="isSelected(row) ? 'true' : undefined"
                class="flex min-h-8 w-full min-w-0 items-center gap-0.5 rounded transition-colors"
                :class="
                  isSelected(row)
                    ? 'bg-primary/15 text-foreground'
                    : 'text-foreground hover:bg-muted/60'
                "
              >
                <button
                  type="button"
                  data-test="terrain-chart-row-select"
                  :aria-label="`Select ${row.label}`"
                  class="flex min-h-7 min-w-0 flex-1 items-center gap-1.5 rounded px-1.5 py-1 text-left"
                  @click="selectRow(row)"
                >
                  <span
                    data-test="terrain-chart-badge"
                    class="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-muted text-[10px] font-bold text-muted-foreground"
                    :title="chartTitleFor(row.chartId)"
                  >
                    {{ row.chartId }}
                  </span>
                  <span
                    data-test="terrain-chart-label"
                    :data-concealment="row.flags.concealment ? 'true' : 'false'"
                    :data-rally-drm="row.flags.rallyDrm ? 'true' : 'false'"
                    class="whitespace-pre-line text-xs font-medium"
                    :class="[
                      row.flags.concealment ? 'text-red-400' : '',
                      row.flags.rallyDrm ? 'underline' : '',
                    ]"
                  >
                    {{ row.label }}
                  </span>
                </button>
                <TerrainChartBookmarkButton
                  test-id="terrain-chart-bookmark"
                  :row-id="row.id"
                  :label="row.label"
                  :bookmarked="isBookmarked(row.id)"
                  @toggle="toggleBookmark(row.id)"
                />
              </div>
            </div>
          </div>
        </div>

        <div
          data-test="terrain-chart-detail-pane"
          :class="[
            'min-h-0 min-w-0 flex-1 flex-col overflow-hidden',
            selectedRow ? 'flex' : 'hidden @min-[560px]/terrain-chart:flex',
          ]"
        >
          <div
            v-if="selectedRow"
            data-test="terrain-chart-detail"
            class="flex min-h-0 flex-1 flex-col"
          >
            <div
              data-test="terrain-chart-detail-header"
              class="shrink-0 border-b border-border/70 px-3 py-2"
            >
              <div class="flex items-start gap-2">
                <button
                  type="button"
                  data-test="terrain-chart-back"
                  aria-label="Back to terrain list"
                  class="inline-flex h-8 shrink-0 items-center gap-1 rounded px-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground @min-[560px]/terrain-chart:hidden"
                  @click="clearSelection"
                >
                  <ArrowLeft class="h-3.5 w-3.5" />
                  Back
                </button>
                <span
                  data-test="terrain-chart-detail-badge"
                  class="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-muted text-[10px] font-bold text-muted-foreground"
                  :title="chartTitleFor(selectedRow.chartId)"
                >
                  {{ selectedRow.chartId }}
                </span>
                <div class="min-w-0 flex-1">
                  <h3
                    data-test="terrain-chart-detail-label"
                    :data-concealment="selectedRow.flags.concealment ? 'true' : 'false'"
                    :data-rally-drm="selectedRow.flags.rallyDrm ? 'true' : 'false'"
                    class="whitespace-pre-line break-words text-sm font-semibold leading-tight text-foreground"
                    :class="[
                      selectedRow.flags.concealment ? 'text-red-400' : '',
                      selectedRow.flags.rallyDrm ? 'underline' : '',
                    ]"
                  >
                    {{ selectedRow.label }}
                  </h3>
                  <p
                    v-if="selectedRow.crossRef"
                    data-test="terrain-chart-detail-cross-ref"
                    class="mt-1 text-[11px] text-muted-foreground"
                  >
                    {{ selectedRow.crossRef }}
                  </p>
                </div>
                <TerrainChartBookmarkButton
                  test-id="terrain-chart-detail-bookmark"
                  :label="selectedRow.label"
                  :bookmarked="isBookmarked(selectedRow.id)"
                  @toggle="toggleBookmark(selectedRow.id)"
                />
              </div>

              <TerrainChartDetailGroup
                v-if="identityGroup"
                :group="identityGroup"
                :module-id="props.moduleId ?? null"
                compact
                class="mt-2"
              />
            </div>

            <div
              data-test="terrain-chart-detail-scroll"
              class="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-2"
            >
              <TerrainChartDetailGroup
                v-for="group in otherDetailGroups"
                :key="group.id"
                :group="group"
                :module-id="props.moduleId ?? null"
              />
            </div>
          </div>
          <div
            v-else
            data-test="terrain-chart-detail-empty"
            class="flex min-h-0 flex-1 items-center justify-center p-6 text-center text-xs text-muted-foreground"
          >
            Select a terrain to view its details.
          </div>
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
