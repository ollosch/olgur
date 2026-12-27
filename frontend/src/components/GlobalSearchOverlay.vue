<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Search } from '@lucide/vue'
import { useShortcutStore } from '@/stores/shortcut'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useSystemStore } from '@/stores/system'
import { useTerrainChartStore } from '@/stores/terrainChart'
import { search } from '@/lib/search'
import type { SearchGroup, SearchPublishedGroup, SearchResult, SearchTool } from '@/lib/search'
import {
  getTerrainChartPublishedGroup,
  isTerrainChartAvailableSystem,
  TERRAIN_CHART_TOOL_ID,
} from '@/lib/terrainChart'
import { useRuleLinkTargets } from '@/composables/useRuleLinkTargets'
import type { Rule } from '@/types/domain'
import IndexEntryResult from '@/components/systems/IndexEntryResult.vue'
import RuleContent from '@/components/RuleContent.vue'

const shortcutStore = useShortcutStore()
const contentStore = useContentStore()
const gameDataPanel = useGameDataPanelStore()
const systemStore = useSystemStore()
const terrainChartStore = useTerrainChartStore()
const router = useRouter()
const route = useRoute()
const { readTarget, resolveTarget } = useRuleLinkTargets()

// Persistent state — survives open/close cycles
const query = ref('')
const expandedGroupKeys = ref<string[]>([])

watch(query, () => {
  expandedGroupKeys.value = []
})

const isAslSystem = computed((): boolean =>
  isTerrainChartAvailableSystem(systemStore.currentSystem?.slug),
)

const hasTankData = computed(
  (): boolean =>
    contentStore.activeVehicles.length + contentStore.activeOrdnance.length > 0,
)

const listRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const savedScrollTop = ref(0)

watch(
  () => shortcutStore.overlayOpen,
  async (open) => {
    if (open) {
      await nextTick()
      inputRef.value?.focus()
      if (listRef.value) {
        listRef.value.scrollTop = savedScrollTop.value
      }
    } else {
      savedScrollTop.value = listRef.value?.scrollTop ?? 0
    }
  },
)

// ── Ranking + search ─────────────────────────────────────────────────────────

const toolEntries = computed((): SearchTool[] => {
  const tools: SearchTool[] = []
  if (contentStore.activeTables.length > 0) {
    tools.push({
      id: 'tables',
      label: 'Tables',
      names: ['Tables'],
      target: { kind: 'tool', toolId: 'tables' },
    })
  }
  if (contentStore.activeSop) {
    tools.push({
      id: 'sop',
      label: 'Sequence of Play',
      names: ['SOP', 'Sequence of Play'],
      target: { kind: 'tool', toolId: 'sop' },
    })
  }
  if (isAslSystem.value) {
    tools.push({
      id: TERRAIN_CHART_TOOL_ID,
      label: 'Terrain Effects Chart',
      names: ['Terrain', 'TEC', 'Terrain Chart'],
      target: { kind: 'tool', toolId: TERRAIN_CHART_TOOL_ID },
    })
  }
  if (hasTankData.value) {
    tools.push({
      id: 'tank',
      label: 'Tank Tool',
      names: ['Tank', 'Tanks', 'Vehicles', 'Ordnance', 'To Hit', 'Tank Kill'],
      target: { kind: 'tool', toolId: 'tank' },
    })
  }
  return tools
})

const publishedGroups = computed((): SearchPublishedGroup[] =>
  isAslSystem.value ? [getTerrainChartPublishedGroup()] : [],
)

const searchGroups = computed((): SearchGroup[] =>
  search(
    {
      query: query.value,
      rules: contentStore.allRules,
      indexEntries: contentStore.allIndexEntries,
      tables: contentStore.activeTables,
      sop: contentStore.activeSop,
      tools: toolEntries.value,
      publishedGroups: publishedGroups.value,
      activeModuleIds: contentStore.activeModules.map((module) => module.id),
      visibleIndexEntryIds: contentStore.visibleIndexEntryIds,
    },
    { expandedGroupKeys: expandedGroupKeys.value },
  ),
)

const displayGroups = computed(() =>
  searchGroups.value.map((group) => ({
    kind: group.kind,
    key: group.key,
    label: group.label,
    hiddenCount: group.hiddenCount,
    results: group.results.map((result) => ({
      result,
      rule:
        result.target.kind === 'rule'
          ? contentStore.rulesById.get(result.target.ruleId)
          : undefined,
      entry:
        result.target.kind === 'index'
          ? contentStore.indexEntriesById.get(result.target.entryId)
          : undefined,
    })),
  })),
)

const hasResults = computed((): boolean => searchGroups.value.length > 0)

function expandGroup(key: string): void {
  if (!expandedGroupKeys.value.includes(key)) {
    expandedGroupKeys.value = [...expandedGroupKeys.value, key]
  }
}

function firstRule(): Rule | undefined {
  const group = searchGroups.value.find((candidate) => candidate.kind === 'rule')
  const result = group?.results[0]
  if (!result || result.target.kind !== 'rule') return undefined
  return contentStore.rulesById.get(result.target.ruleId)
}

function selectRule(rule: Rule): void {
  const systemId = route.params['systemId'] as string | undefined
  if (systemId) {
    router.push({ name: 'system-rule', params: { systemId, ruleId: rule.id } })
  }
  shortcutStore.overlayOpen = false
}

function selectRuleRange(from: Rule, to: Rule): void {
  const systemId = route.params['systemId'] as string | undefined
  if (!systemId) return

  router.push({
    name: 'system-rule',
    params: { systemId, ruleId: from.id },
    query: { to: to.id },
  })
  shortcutStore.overlayOpen = false
}

/**
 * Search keeps its own selection outcome (close the overlay and push the
 * route) but delegates link reading and resolution to the shared Rule-link
 * interface. The Rule-number span of a result row stays part of the row's own
 * selection; only rendered anchors are links.
 */
function handleRuleLink(e: MouseEvent): boolean {
  if (!(e.target instanceof HTMLElement)) return false
  const anchor = e.target.closest<HTMLElement>('a[data-rule-number], a[data-rule-range]')
  if (!anchor) return false

  const target = readTarget(anchor)
  if (!target) return false

  e.preventDefault()

  if (target.disabled) {
    e.stopPropagation()
    return true
  }

  const resolution = resolveTarget(target)
  if (!resolution) return true

  if (resolution.kind === 'rule') selectRule(resolution.rule)
  else selectRuleRange(resolution.from, resolution.to)
  return true
}

function handleEntryClick(e: MouseEvent): void {
  handleRuleLink(e)
}

function handleRuleResultClick(e: MouseEvent, rule: Rule): void {
  if (!handleRuleLink(e)) selectRule(rule)
}

function performToolAction(toolId: string): void {
  if (toolId === 'tables') {
    gameDataPanel.openTablePicker()
    return
  }
  if (toolId === 'sop' && contentStore.activeSop) {
    gameDataPanel.toggleSop()
    return
  }
  if (toolId === TERRAIN_CHART_TOOL_ID) {
    terrainChartStore.clearHighlight()
    gameDataPanel.openTerrainChart()
    return
  }
  if (toolId === 'tank' && hasTankData.value) {
    gameDataPanel.openTankTool()
  }
}

function performToolEntryAction(toolId: string, entryId: string): boolean {
  if (toolId === TERRAIN_CHART_TOOL_ID) {
    gameDataPanel.openTerrainChart()
    terrainChartStore.setTargetRow(entryId)
    return true
  }
  return false
}

function selectResult(result: SearchResult): void {
  const target = result.target
  if (target.kind === 'table') {
    gameDataPanel.openTable(target.tableId)
  } else if (target.kind === 'sop') {
    gameDataPanel.openSop()
  } else if (target.kind === 'tool') {
    performToolAction(target.toolId)
  } else if (target.kind === 'tool-entry') {
    if (!performToolEntryAction(target.toolId, target.entryId)) return
  } else {
    return
  }
  shortcutStore.overlayOpen = false
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Enter') {
    const first = firstRule()
    if (first) {
      e.preventDefault()
      selectRule(first)
    }
  }
}
</script>

<template>
  <Dialog v-model:open="shortcutStore.overlayOpen">
    <DialogContent
      :show-close-button="false"
      class="top-16 translate-y-0 max-w-2xl p-0 gap-0 overflow-hidden flex flex-col"
    >
      <DialogTitle class="sr-only">Search</DialogTitle>
      <DialogDescription class="sr-only">
        Search rules, index entries, tables, and tools
      </DialogDescription>
      <!-- Search input -->
      <div class="flex items-center gap-2 border-b border-border px-4 py-3 shrink-0">
        <Search class="w-4 h-4 text-muted-foreground shrink-0" />
        <input
          ref="inputRef"
          v-model="query"
          type="text"
          placeholder="Search rules, index, tables &amp; tools…"
          class="flex-1 bg-transparent outline-none text-sm text-foreground placeholder:text-muted-foreground"
          @keydown="onKeyDown"
        />
      </div>

      <!-- Results -->
      <div ref="listRef" class="overflow-y-auto max-h-[70vh] py-2">
        <!-- Has results -->
        <template v-if="query.trim() && hasResults">
          <template
            v-for="(group, groupIndex) in displayGroups"
            :key="group.key"
          >
            <!-- Separator between groups -->
            <div v-if="groupIndex > 0" class="border-t border-border/50 my-2" />

            <div class="px-3 pt-1 pb-1">
              <p class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                {{ group.label }}
              </p>
            </div>

            <template v-if="group.kind === 'index'">
              <div class="mx-2" @click="handleEntryClick">
                <template v-for="item in group.results" :key="item.result.id">
                  <IndexEntryResult
                    v-if="item.entry"
                    :entry="item.entry"
                    :snippet="item.result.snippet"
                    @see-also-click="
                      (t) => {
                        query = t
                      }
                    "
                  />
                </template>
              </div>
            </template>

            <template v-else>
              <template v-for="item in group.results" :key="item.result.id">
                <div
                  v-if="item.rule"
                  class="mx-2 px-2 py-1.5 rounded cursor-pointer hover:bg-accent flex items-baseline gap-2 transition-colors"
                  role="button"
                  tabindex="0"
                  @click="handleRuleResultClick($event, item.rule)"
                  @keydown.enter="selectRule(item.rule)"
                >
                  <span
                    :data-rule-number="item.rule.number"
                    :data-rule-context="item.rule.module_id"
                    data-rule-state="active"
                    class="font-mono text-xs text-primary font-semibold shrink-0"
                    >{{ item.rule.number }}</span
                  >
                  <RuleContent
                    class="text-foreground text-xs truncate"
                    :content="item.rule.title"
                    :module-id="item.rule.module_id"
                  />
                </div>
                <div
                  v-else
                  class="mx-2 px-2 py-1.5 rounded cursor-pointer hover:bg-accent flex items-baseline gap-2 transition-colors"
                  role="button"
                  tabindex="0"
                  :data-test="`search-${item.result.kind}-result`"
                  :data-table-id="
                    item.result.target.kind === 'table'
                      ? item.result.target.tableId
                      : undefined
                  "
                  :data-tool-id="
                    item.result.target.kind === 'tool'
                      ? item.result.target.toolId
                      : item.result.target.kind === 'tool-entry'
                        ? item.result.target.toolId
                        : undefined
                  "
                  :data-entry-id="
                    item.result.target.kind === 'tool-entry'
                      ? item.result.target.entryId
                      : undefined
                  "
                  @click="selectResult(item.result)"
                  @keydown.enter="selectResult(item.result)"
                >
                  <span class="text-foreground text-xs truncate">{{ item.result.label }}</span>
                  <span
                    v-if="
                      item.result.kind === 'tool-entry' && item.result.snippet
                    "
                    data-test="search-result-snippet"
                    class="text-muted-foreground text-[11px] truncate"
                  >
                    {{ item.result.snippet }}
                  </span>
                </div>
              </template>
            </template>

            <button
              v-if="group.hiddenCount > 0"
              class="w-full px-4 py-1.5 text-[11px] text-muted-foreground hover:text-foreground text-left transition-colors"
              @click="expandGroup(group.key)"
            >
              {{ group.hiddenCount }} more…
            </button>
          </template>
        </template>

        <!-- No results -->
        <div
          v-else-if="query.trim() && !hasResults"
          class="px-4 py-8 text-xs text-muted-foreground text-center"
        >
          No results for "{{ query.trim() }}"
        </div>

        <!-- Empty state (no query) -->
        <div v-else class="px-4 py-8 text-xs text-muted-foreground text-center">
          Type to search rules, index, tables, and tools…
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
