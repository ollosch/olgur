<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Search } from '@lucide/vue'
import { useShortcutStore } from '@/stores/shortcut'
import { useContentStore } from '@/stores/content'
import { rankMatchLower, compareIndexEntries, rankRule } from '@/lib/utils'
import { parseRuleRange } from '@/lib/ruleReferences'
import { renderContent } from '@/lib/renderContent'
import { FEATURES, isTableVisible, resolveToolType } from '@/lib/features'
import type { Rule, IndexEntry, GameDatum } from '@/types/domain'
import IndexEntryResult from '@/components/systems/IndexEntryResult.vue'
import { unitTypeLabel, unitNation } from '@/lib/unitUtils'
import { useUnitSelectionStore } from '@/stores/unitSelection'
import { useToolModalStore } from '@/stores/toolModal'
import { useGameDataModalStore } from '@/stores/gameDataModal'

const DEFAULT_CAP = 10
const shortcutStore = useShortcutStore()
const contentStore = useContentStore()
const router = useRouter()
const route = useRoute()
const unitSelectionStore = useUnitSelectionStore()
const toolModalStore = useToolModalStore()
const gameDataModalStore = useGameDataModalStore()

// Persistent state — survives open/close cycles
const query = ref('')
const showAllRules = ref(false)
const showAllEntries = ref(false)
const showAllTables = ref(false)
const showAllGameData = ref(false)
const showAllUnits = ref(false)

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

// ── Data ────────────────────────────────────────────────────────────────────

// ── Ranking + search ─────────────────────────────────────────────────────────

interface RuleResult {
  rule: Rule
  rank: number
}

interface EntryResult {
  entry: IndexEntry
  rank: number
}

interface GameDataResult {
  item: GameDatum
  rank: number
}

const entryResults = computed((): EntryResult[] => {
  const q = query.value.trim().toLowerCase()
  if (!q) return []
  const results: EntryResult[] = []
  const visibleIds = contentStore.visibleIndexEntryIds
  for (const entry of contentStore.allIndexEntries) {
    if (!visibleIds.has(entry.id)) continue
    const r = rankMatchLower(entry.term.toLowerCase(), q)
    if (r < 3) results.push({ entry, rank: r })
  }
  results.sort((a, b) => compareIndexEntries(a.entry, b.entry, q))
  return results
})

const ruleResults = computed((): RuleResult[] => {
  const q = query.value.trim().toLowerCase()
  if (!q) return []
  const results: RuleResult[] = []
  for (const rule of contentStore.allRules) {
    const best = rankRule(rule, q)
    if (best < 6) results.push({ rule, rank: best })
  }
  results.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank
    const aNested = a.rule.parent_id !== null ? 1 : 0
    const bNested = b.rule.parent_id !== null ? 1 : 0
    if (aNested !== bNested) return aNested - bNested
    return a.rule.number.localeCompare(b.rule.number)
  })
  return results
})

const visibleEntries = computed((): EntryResult[] =>
  showAllEntries.value ? entryResults.value : entryResults.value.slice(0, DEFAULT_CAP),
)
const hiddenEntriesCount = computed((): number =>
  Math.max(0, entryResults.value.length - DEFAULT_CAP),
)

const visibleRules = computed((): RuleResult[] =>
  showAllRules.value ? ruleResults.value : ruleResults.value.slice(0, DEFAULT_CAP),
)
const hiddenRulesCount = computed((): number => Math.max(0, ruleResults.value.length - DEFAULT_CAP))

const tableResults = computed((): GameDataResult[] => {
  const q = query.value.trim().toLowerCase()
  if (!q) return []
  const results: GameDataResult[] = []
  for (const item of contentStore.allGameData) {
    if (item.type !== 'table' || !isTableVisible(item, FEATURES.aslTables)) continue
    const r = rankMatchLower(item.name.toLowerCase(), q)
    if (r < 3) results.push({ item, rank: r })
  }
  results.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank
    return a.item.name.localeCompare(b.item.name)
  })
  return results
})

const gameDataResults = computed((): GameDataResult[] => {
  const q = query.value.trim().toLowerCase()
  if (!q) return []
  const results: GameDataResult[] = []
  for (const item of contentStore.allGameData) {
    if (item.type !== 'sop') continue
    const r = rankMatchLower(item.name.toLowerCase(), q)
    if (r < 3) results.push({ item, rank: r })
  }
  results.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank
    return a.item.name.localeCompare(b.item.name)
  })
  return results
})

const unitResults = computed((): GameDataResult[] => {
  const q = query.value.trim().toLowerCase()
  if (!q) return []
  const results: GameDataResult[] = []
  for (const item of contentStore.allGameData) {
    if (item.type !== 'vehicle' && item.type !== 'ordnance') continue
    const r = rankMatchLower(item.name.toLowerCase(), q)
    if (r < 3) results.push({ item, rank: r })
  }
  results.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank
    return a.item.name.localeCompare(b.item.name)
  })
  return results
})

const visibleTables = computed((): GameDataResult[] =>
  showAllTables.value ? tableResults.value : tableResults.value.slice(0, DEFAULT_CAP),
)
const hiddenTablesCount = computed((): number =>
  Math.max(0, tableResults.value.length - DEFAULT_CAP),
)

const visibleGameData = computed((): GameDataResult[] =>
  showAllGameData.value ? gameDataResults.value : gameDataResults.value.slice(0, DEFAULT_CAP),
)
const hiddenGameDataCount = computed((): number =>
  Math.max(0, gameDataResults.value.length - DEFAULT_CAP),
)

const visibleUnits = computed((): GameDataResult[] =>
  showAllUnits.value ? unitResults.value : unitResults.value.slice(0, DEFAULT_CAP),
)
const hiddenUnitsCount = computed((): number => Math.max(0, unitResults.value.length - DEFAULT_CAP))

const hasResults = computed(
  (): boolean =>
    ruleResults.value.length > 0 ||
    entryResults.value.length > 0 ||
    tableResults.value.length > 0 ||
    gameDataResults.value.length > 0 ||
    unitResults.value.length > 0,
)

function onQueryInput(): void {
  showAllRules.value = false
  showAllEntries.value = false
  showAllTables.value = false
  showAllGameData.value = false
  showAllUnits.value = false
}

function selectRule(rule: Rule): void {
  const systemId = route.params['systemId'] as string | undefined
  if (systemId) {
    router.push({ name: 'system-rule', params: { systemId, ruleId: rule.id } })
  }
  shortcutStore.overlayOpen = false
}

function selectRuleByNumber(
  number: string,
  opts?: { moduleSlug?: string; moduleId?: string },
): void {
  const rule = contentStore.resolveRuleReference(number, opts)
  if (rule) selectRule(rule)
}

function selectRuleRange(
  rangeString: string,
  opts?: { moduleSlug?: string; moduleId?: string },
): void {
  const range = parseRuleRange(rangeString)
  if (!range) {
    selectRuleByNumber(rangeString, opts)
    return
  }

  const from = contentStore.resolveRuleReference(range.from, opts)
  const to = contentStore.resolveRuleReference(range.to, opts)
  const systemId = route.params['systemId'] as string | undefined
  if (!from || !to || from.module_id !== to.module_id || !systemId) return

  router.push({
    name: 'system-rule',
    params: { systemId, ruleId: from.id },
    query: { to: to.id },
  })
  shortcutStore.overlayOpen = false
}

function handleRuleLink(e: MouseEvent): boolean {
  const target = e.target as HTMLElement

  if (target.closest('[data-rule-disabled]')) {
    e.preventDefault()
    e.stopPropagation()
    return true
  }

  const range = target.closest<HTMLElement>('a[data-rule-range]')
  if (range?.dataset['ruleRange']) {
    selectRuleRange(range.dataset['ruleRange'], {
      moduleSlug: range.dataset['ruleModule'] ?? undefined,
      moduleId:
        range.closest<HTMLElement>('[data-rule-context]')?.dataset['ruleContext'] ?? undefined,
    })
    return true
  }

  const anchor = target.closest<HTMLElement>('a[data-rule-number]')
  if (!anchor?.dataset['ruleNumber']) return false

  selectRuleByNumber(anchor.dataset['ruleNumber'], {
    moduleSlug: anchor.dataset['ruleModule'] ?? undefined,
    moduleId:
      anchor.closest<HTMLElement>('[data-rule-context]')?.dataset['ruleContext'] ?? undefined,
  })
  return true
}

function handleEntryClick(e: MouseEvent): void {
  handleRuleLink(e)
}

function handleRuleResultClick(e: MouseEvent, rule: Rule): void {
  if (!handleRuleLink(e)) selectRule(rule)
}

function selectGameDatum(item: GameDatum): void {
  const systemId = route.params['systemId'] as string | undefined
  if (systemId) {
    router.push({ name: 'system-game-datum', params: { systemId, gameDatumId: item.id } })
  }
  shortcutStore.overlayOpen = false
}

function selectTable(item: GameDatum): void {
  gameDataModalStore.selectTable(item.id)
  shortcutStore.overlayOpen = false
}

function selectUnit(item: GameDatum): void {
  unitSelectionStore.selectUnit(item)
  toolModalStore.open(resolveToolType(item.type, FEATURES.afvVsAfv))
  shortcutStore.overlayOpen = false
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Enter' && ruleResults.value.length > 0) {
    e.preventDefault()
    if (ruleResults.value[0]) {
      selectRule(ruleResults.value[0].rule)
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
      <DialogDescription class="sr-only">Search rules and index entries</DialogDescription>
      <!-- Search input -->
      <div class="flex items-center gap-2 border-b border-border px-4 py-3 shrink-0">
        <Search class="w-4 h-4 text-muted-foreground shrink-0" />
        <input
          ref="inputRef"
          v-model="query"
          type="text"
          placeholder="Search rules &amp; index…"
          class="flex-1 bg-transparent outline-none text-sm text-foreground placeholder:text-muted-foreground"
          @input="onQueryInput"
          @keydown="onKeyDown"
        />
      </div>

      <!-- Results -->
      <div ref="listRef" class="overflow-y-auto max-h-[70vh] py-2">
        <!-- Has results -->
        <template v-if="query.trim() && hasResults">
          <!-- Tables group -->
          <template v-if="tableResults.length > 0">
            <div class="px-3 pt-1 pb-1">
              <p class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                Tables
              </p>
            </div>

            <div
              v-for="{ item } in visibleTables"
              :key="item.id"
              class="mx-2 px-2 py-1.5 rounded cursor-pointer hover:bg-accent flex items-center gap-2 transition-colors"
              role="button"
              tabindex="0"
              @click="selectTable(item)"
              @keydown.enter="selectTable(item)"
            >
              <span
                class="text-[10px] font-medium text-muted-foreground bg-muted rounded px-1.5 py-0.5 shrink-0"
                >{{ item.type }}</span
              >
              <span class="text-foreground text-xs truncate">{{ item.name }}</span>
            </div>

            <button
              v-if="hiddenTablesCount > 0 && !showAllTables"
              class="w-full px-4 py-1.5 text-[11px] text-muted-foreground hover:text-foreground text-left transition-colors"
              @click="showAllTables = true"
            >
              {{ hiddenTablesCount }} more…
            </button>
          </template>

          <!-- Separator between groups -->
          <div
            v-if="tableResults.length > 0 && entryResults.length > 0"
            class="border-t border-border/50 my-2"
          />

          <!-- Index group -->
          <template v-if="entryResults.length > 0">
            <div class="px-3 pt-1 pb-1">
              <p class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                Index
              </p>
            </div>

            <div class="mx-2" @click="handleEntryClick">
              <IndexEntryResult
                v-for="{ entry } in visibleEntries"
                :key="entry.id"
                :entry="entry"
                @see-also-click="
                  (t) => {
                    query = t
                  }
                "
              />
            </div>

            <button
              v-if="hiddenEntriesCount > 0 && !showAllEntries"
              class="w-full px-4 py-1.5 text-[11px] text-muted-foreground hover:text-foreground text-left transition-colors"
              @click="showAllEntries = true"
            >
              {{ hiddenEntriesCount }} more…
            </button>
          </template>

          <!-- Separator between groups -->
          <div
            v-if="entryResults.length > 0 && ruleResults.length > 0"
            class="border-t border-border/50 my-2"
          />

          <!-- Rules group -->
          <template v-if="ruleResults.length > 0">
            <div class="px-3 pt-1 pb-1">
              <p class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                Rules
              </p>
            </div>

            <div
              v-for="{ rule } in visibleRules"
              :key="rule.id"
              class="mx-2 px-2 py-1.5 rounded cursor-pointer hover:bg-accent flex items-baseline gap-2 transition-colors"
              role="button"
              tabindex="0"
              @click="handleRuleResultClick($event, rule)"
              @keydown.enter="selectRule(rule)"
            >
              <span
                :data-rule-number="rule.number"
                :data-rule-context="rule.module_id"
                data-rule-state="active"
                class="font-mono text-xs text-primary font-semibold shrink-0"
                >{{ rule.number }}</span
              >
              <!-- eslint-disable-next-line vue/no-v-html -->
              <span
                class="text-foreground text-xs truncate"
                :data-rule-context="rule.module_id"
                v-html="
                  renderContent(rule.title, {
                    ruleLinkState: contentStore.ruleReferenceState,
                    ruleContext: rule.module_id,
                  })
                "
              />
            </div>

            <button
              v-if="hiddenRulesCount > 0 && !showAllRules"
              class="w-full px-4 py-1.5 text-[11px] text-muted-foreground hover:text-foreground text-left transition-colors"
              @click="showAllRules = true"
            >
              {{ hiddenRulesCount }} more…
            </button>
          </template>

          <!-- Separator between groups -->
          <div
            v-if="ruleResults.length > 0 && gameDataResults.length > 0"
            class="border-t border-border/50 my-2"
          />

          <!-- SOP group -->
          <template v-if="gameDataResults.length > 0">
            <div class="px-3 pt-1 pb-1">
              <p class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                SOP
              </p>
            </div>

            <div
              v-for="{ item } in visibleGameData"
              :key="item.id"
              class="mx-2 px-2 py-1.5 rounded cursor-pointer hover:bg-accent flex items-center gap-2 transition-colors"
              role="button"
              tabindex="0"
              @click="selectGameDatum(item)"
              @keydown.enter="selectGameDatum(item)"
            >
              <span
                class="text-[10px] font-medium text-muted-foreground bg-muted rounded px-1.5 py-0.5 shrink-0"
                >{{ item.type }}</span
              >
              <span class="text-foreground text-xs truncate">{{ item.name }}</span>
            </div>

            <button
              v-if="hiddenGameDataCount > 0 && !showAllGameData"
              class="w-full px-4 py-1.5 text-[11px] text-muted-foreground hover:text-foreground text-left transition-colors"
              @click="showAllGameData = true"
            >
              {{ hiddenGameDataCount }} more…
            </button>
          </template>

          <!-- Separator between groups -->
          <div
            v-if="
              (tableResults.length > 0 ||
                gameDataResults.length > 0 ||
                ruleResults.length > 0 ||
                entryResults.length > 0) &&
              unitResults.length > 0
            "
            class="border-t border-border/50 my-2"
          />

          <!-- Units group (vehicles + ordnance) -->
          <template v-if="unitResults.length > 0">
            <div class="px-3 pt-1 pb-1">
              <p class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                Units
              </p>
            </div>

            <div
              v-for="{ item } in visibleUnits"
              :key="item.id"
              class="mx-2 px-2 py-1.5 rounded cursor-pointer hover:bg-accent flex items-center gap-2 transition-colors"
              role="button"
              tabindex="0"
              @click="selectUnit(item)"
              @keydown.enter="selectUnit(item)"
            >
              <span
                class="text-[10px] font-medium text-muted-foreground bg-muted rounded px-1.5 py-0.5 shrink-0"
                >{{ unitTypeLabel(item) }}</span
              >
              <span class="text-foreground text-xs truncate flex-1">{{ item.name }}</span>
              <span v-if="unitNation(item)" class="text-[10px] text-muted-foreground shrink-0">{{
                unitNation(item)
              }}</span>
            </div>

            <button
              v-if="hiddenUnitsCount > 0 && !showAllUnits"
              class="w-full px-4 py-1.5 text-[11px] text-muted-foreground hover:text-foreground text-left transition-colors"
              @click="showAllUnits = true"
            >
              {{ hiddenUnitsCount }} more…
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
          Type to search rules &amp; index entries…
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
