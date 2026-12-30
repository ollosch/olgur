<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Search } from '@lucide/vue'
import { useShortcutStore } from '@/stores/shortcut'
import { useContentStore } from '@/stores/content'
import { useInteractionStore } from '@/stores/interaction'
import {
  INDEX_LETTER_BROWSE_CAP,
  SEARCH_SCOPE_LABELS,
  indexBrowseLetters,
  indexEntriesForLetter,
  paginateItems,
  search,
  visibleRootIndexEntries,
} from '@/lib/search'
import type { SearchGroup, SearchResult, SearchScope } from '@/lib/search'
import { assembleSearchInput, hydrateSearchGroups } from '@/lib/searchResults'
import { useSearchToolRegistry } from '@/composables/useSearchToolRegistry'
import {
  useRuleLinkTargets,
  type RuleLinkTarget,
} from '@/composables/useRuleLinkTargets'
import type { Rule } from '@/types/domain'
import IndexEntryResult from '@/components/systems/IndexEntryResult.vue'
import RuleContent from '@/components/RuleContent.vue'

const shortcutStore = useShortcutStore()
const contentStore = useContentStore()
const interactionStore = useInteractionStore()
const searchRegistry = useSearchToolRegistry()
const router = useRouter()
const route = useRoute()
const { readTarget, resolveTarget, unavailableMessage } = useRuleLinkTargets()

// Persistent state — survives open/close cycles
const query = ref('')
const expandedGroupKeys = ref<string[]>([])
const activeLetter = ref<string | null>(null)
const showAllLetterEntries = ref(false)

const SEARCH_PLACEHOLDERS: Record<SearchScope, string> = {
  all: 'Search rules, index, tables & tools…',
  index: 'Search index…',
  'tables-tools': 'Search tables & tools…',
  units: 'Search units…',
}
const EMPTY_MESSAGES: Record<SearchScope, string> = {
  all: 'Type to search rules, index, tables, and tools…',
  index: 'Type to search rules, index, tables, and tools…',
  'tables-tools': 'Type to search tables and tools…',
  units: 'Type to search units…',
}

const isIndexScope = computed((): boolean => shortcutStore.searchScope === 'index')
const isAllScope = computed((): boolean => shortcutStore.searchScope === 'all')
const scopeLabel = computed((): string => SEARCH_SCOPE_LABELS[shortcutStore.searchScope])
const unitsAvailable = computed((): boolean =>
  searchRegistry.availableIntents().includes('units'),
)
const searchPlaceholder = computed((): string =>
  SEARCH_PLACEHOLDERS[shortcutStore.searchScope],
)
const emptyMessage = computed((): string => {
  if (shortcutStore.searchScope === 'units' && !unitsAvailable.value) {
    return 'No units available.'
  }
  return EMPTY_MESSAGES[shortcutStore.searchScope]
})
const trimmedQuery = computed((): string => query.value.trim())
const hasQuery = computed((): boolean => trimmedQuery.value.length > 0)
const activeModuleIds = computed((): string[] =>
  contentStore.activeModules.map((module) => module.id),
)

function resetLetterBrowse(): void {
  activeLetter.value = null
  showAllLetterEntries.value = false
}

function resetBrowseState(): void {
  expandedGroupKeys.value = []
  resetLetterBrowse()
}

watch(query, resetBrowseState)

watch(() => shortcutStore.searchScope, resetBrowseState)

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
      resetLetterBrowse()
    }
  },
)

// ── Ranking + search ─────────────────────────────────────────────────────────

const searchGroups = computed((): SearchGroup[] =>
  search(
    assembleSearchInput(
      {
        query: query.value,
        rules: contentStore.allRules,
        indexEntries: contentStore.allIndexEntries,
        tables: contentStore.activeTables,
        sop: contentStore.activeSop,
        activeModuleIds: activeModuleIds.value,
        visibleIndexEntryIds: contentStore.visibleIndexEntryIds,
        toolRegistry: searchRegistry,
      },
      shortcutStore.searchScope,
    ),
    {
      expandedGroupKeys: expandedGroupKeys.value,
      providers: searchRegistry.providers,
    },
  ),
)

const rootIndexEntries = computed(() =>
  visibleRootIndexEntries(contentStore.allIndexEntries, {
    activeModuleIds: activeModuleIds.value,
    visibleIndexEntryIds: contentStore.visibleIndexEntryIds,
  }),
)

const availableLetters = computed((): string[] => indexBrowseLetters(rootIndexEntries.value))

const letterEntries = computed(() =>
  activeLetter.value ? indexEntriesForLetter(rootIndexEntries.value, activeLetter.value) : [],
)

const letterPage = computed(() =>
  paginateItems(letterEntries.value, {
    expanded: showAllLetterEntries.value,
    limit: INDEX_LETTER_BROWSE_CAP,
  }),
)

function toggleLetter(letter: string): void {
  activeLetter.value = activeLetter.value === letter ? null : letter
  showAllLetterEntries.value = false
}

const displayGroups = computed(() =>
  hydrateSearchGroups(searchGroups.value, {
    rulesById: contentStore.rulesById,
    indexEntriesById: contentStore.indexEntriesById,
  }),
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

function pushRuleRoute(rule: Rule, to?: Rule): void {
  const systemId = route.params['systemId'] as string | undefined
  if (!systemId) return
  router.push(
    to
      ? {
          name: 'system-rule',
          params: { systemId, ruleId: rule.id },
          query: { to: to.id },
        }
      : { name: 'system-rule', params: { systemId, ruleId: rule.id } },
  )
}

function selectRule(rule: Rule): void {
  pushRuleRoute(rule)
  shortcutStore.overlayOpen = false
}

function selectRange(from: Rule, to: Rule): void {
  pushRuleRoute(from, to)
  shortcutStore.overlayOpen = false
}

function showUnavailable(target: RuleLinkTarget): void {
  interactionStore.showPopup(
    { type: 'message', message: unavailableMessage(target) },
    target.element.getBoundingClientRect(),
  )
}

/**
 * Rendered Rule/range anchors route through the shared interaction navigation
 * outcome registered by the reader's delegation, then close the overlay. When
 * no outcome is registered (overlay mounted outside a reader), fall back to the
 * overlay's own route push so navigation still happens once. Search owns the
 * anchor click (stopping propagation) so document delegation cannot navigate
 * the same click again. The Rule-number span of a result row is not a link and
 * stays with the row's own selection.
 */
function handleRuleLink(e: MouseEvent): boolean {
  if (!(e.target instanceof HTMLElement)) return false
  const anchor = e.target.closest<HTMLElement>('a[data-rule-number], a[data-rule-range]')
  if (!anchor) return false

  const target = readTarget(anchor)
  if (!target) return false

  e.preventDefault()
  e.stopPropagation()

  if (target.disabled) {
    showUnavailable(target)
    return true
  }

  const resolution = resolveTarget(target)
  if (!resolution) {
    showUnavailable(target)
    return true
  }

  if (resolution.kind === 'rule') {
    const navigated = interactionStore.navigateRule(resolution.rule)
    if (!navigated) selectRule(resolution.rule)
  } else {
    const navigated = interactionStore.navigateRange(resolution.from, resolution.to)
    if (!navigated) selectRange(resolution.from, resolution.to)
  }
  shortcutStore.overlayOpen = false
  return true
}

function handleEntryClick(e: MouseEvent): void {
  handleRuleLink(e)
}

function handleRuleResultClick(e: MouseEvent, rule: Rule): void {
  if (!handleRuleLink(e)) selectRule(rule)
}

function selectResult(result: SearchResult): void {
  if (!searchRegistry.performAction(result.target)) return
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
          :placeholder="searchPlaceholder"
          class="flex-1 bg-transparent outline-none text-sm text-foreground placeholder:text-muted-foreground"
          @keydown="onKeyDown"
        />
        <span
          v-if="!isAllScope"
          data-test="search-scope"
          class="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground"
        >
          {{ scopeLabel }}
        </span>
      </div>

      <!-- Index letter bar (empty query in Index scope) -->
      <div
        v-if="isIndexScope && !hasQuery && availableLetters.length > 0"
        data-test="index-letter-bar"
        class="flex flex-wrap gap-1 border-b border-border px-4 py-2 shrink-0"
      >
        <button
          v-for="letter in availableLetters"
          :key="letter"
          type="button"
          data-test="index-letter"
          :data-letter="letter"
          :aria-pressed="activeLetter === letter"
          :class="[
            'w-6 h-6 text-xs rounded font-mono transition-colors',
            activeLetter === letter
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted/50 hover:bg-muted text-foreground/70',
          ]"
          @click="toggleLetter(letter)"
        >
          {{ letter }}
        </button>
      </div>

      <!-- Results -->
      <div ref="listRef" class="overflow-y-auto max-h-[70vh] py-2">
        <!-- Has results -->
        <template v-if="hasQuery && hasResults">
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
          v-else-if="hasQuery && !hasResults"
          class="px-4 py-8 text-xs text-muted-foreground text-center"
        >
          No results for "{{ trimmedQuery }}"
        </div>

        <!-- Index scope with an empty query -->
        <template v-else-if="isIndexScope">
          <template v-if="activeLetter">
            <div class="mx-2" @click="handleEntryClick">
              <IndexEntryResult
                v-for="entry in letterPage.items"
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
              v-if="letterPage.hiddenCount > 0"
              data-test="index-letter-more"
              class="w-full px-4 py-1.5 text-[11px] text-muted-foreground hover:text-foreground text-left transition-colors"
              @click="showAllLetterEntries = true"
            >
              {{ letterPage.hiddenCount }} more…
            </button>

            <div
              v-if="letterPage.items.length === 0"
              class="px-4 py-8 text-xs text-muted-foreground text-center"
            >
              No results.
            </div>
          </template>

          <div
            v-else-if="availableLetters.length === 0"
            class="px-4 py-8 text-xs text-muted-foreground text-center"
          >
            No Index entries.
          </div>

          <div v-else class="px-4 py-8 text-xs text-muted-foreground text-center">
            Select a letter or search above.
          </div>
        </template>

        <!-- Empty state (no query) -->
        <div v-else class="px-4 py-8 text-xs text-muted-foreground text-center">
          {{ emptyMessage }}
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
