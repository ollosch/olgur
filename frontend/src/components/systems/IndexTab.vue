<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { refDebounced } from '@vueuse/core'
import { Input } from '@/components/ui/input'
import { SEARCH_DEBOUNCE_MS } from '@/lib/utils'
import {
  INDEX_LETTER_BROWSE_CAP,
  paginateItems,
  search as runSearch,
} from '@/lib/search'
import { assembleSearchInput, hydrateSearchGroups } from '@/lib/searchResults'
import { useContentStore } from '@/stores/content'
import { usePanelFocus } from '@/composables/usePanelFocus'
import IndexEntryResult from '@/components/systems/IndexEntryResult.vue'
import type { IndexEntry } from '@/types/domain'

interface Props {
  /** Focus the search input when this tab is opened in the visible panel. */
  focusTarget?: boolean
}

const props = withDefaults(defineProps<Props>(), { focusTarget: false })
const contentStore = useContentStore()

const rootRef = ref<HTMLElement | null>(null)
const search = ref('')
const debouncedSearch = refDebounced(search, SEARCH_DEBOUNCE_MS)
const activeLetter = ref<string | null>(null)
const showAllRoots = ref(false)
const expandedGroupKeys = ref<string[]>([])

// Reset browsing state at the debounced query boundary so typing or clearing
// the search never flashes an empty letter list before debounced results apply.
watch(debouncedSearch, () => {
  activeLetter.value = null
  showAllRoots.value = false
  expandedGroupKeys.value = []
})

function firstLetter(entry: IndexEntry): string {
  return entry.term.trim().charAt(0).toUpperCase()
}

function compareIndexEntries(a: IndexEntry, b: IndexEntry): number {
  return (
    a.term.trim().localeCompare(b.term.trim()) ||
    a.module_id.localeCompare(b.module_id) ||
    a.id.localeCompare(b.id)
  )
}

const visibleRootEntries = computed((): IndexEntry[] => {
  const visibleIds = contentStore.visibleIndexEntryIds
  return contentStore.allIndexEntries
    .filter((entry) => entry.parent_id === null && visibleIds.has(entry.id))
    .sort(compareIndexEntries)
})

const availableLetters = computed(() => {
  const set = new Set<string>()
  for (const entry of visibleRootEntries.value) {
    const first = firstLetter(entry)
    if (first) set.add(first)
  }
  return [...set].sort()
})

const isSearchMode = computed(() => debouncedSearch.value.trim().length > 0)

const hydratedIndexGroup = computed(() => {
  const groups = runSearch(
    assembleSearchInput({
      query: debouncedSearch.value,
      indexEntries: contentStore.allIndexEntries,
      activeModuleIds: contentStore.activeModules.map((module) => module.id),
      visibleIndexEntryIds: contentStore.visibleIndexEntryIds,
    }),
    { expandedGroupKeys: expandedGroupKeys.value },
  )
  const hydrated = hydrateSearchGroups(groups, {
    indexEntriesById: contentStore.indexEntriesById,
  })
  return hydrated.find((group) => group.kind === 'index') ?? null
})

const searchItems = computed(() =>
  (hydratedIndexGroup.value?.results ?? []).filter(
    (item): item is typeof item & { entry: NonNullable<typeof item.entry> } =>
      item.entry !== undefined,
  ),
)

const letterEntries = computed((): IndexEntry[] => {
  if (isSearchMode.value || !activeLetter.value) return []
  return visibleRootEntries.value.filter(
    (entry) => firstLetter(entry) === activeLetter.value,
  )
})

const letterPage = computed(() =>
  paginateItems(letterEntries.value, {
    expanded: showAllRoots.value,
    limit: INDEX_LETTER_BROWSE_CAP,
  }),
)

const hasResults = computed((): boolean =>
  isSearchMode.value ? searchItems.value.length > 0 : letterPage.value.items.length > 0,
)

function expandIndexResults(): void {
  const key = hydratedIndexGroup.value?.key
  if (key && !expandedGroupKeys.value.includes(key)) {
    expandedGroupKeys.value = [...expandedGroupKeys.value, key]
  }
}

function toggleLetter(letter: string): void {
  activeLetter.value = activeLetter.value === letter ? null : letter
}

usePanelFocus({
  container: rootRef,
  active: () => props.focusTarget,
  focusSelector: '[data-test="index-search"]',
})
</script>

<template>
  <div ref="rootRef" class="flex flex-col h-full">
    <!-- Search -->
    <div class="px-3 pt-3 pb-2 shrink-0">
      <Input
        v-model="search"
        data-test="index-search"
        placeholder="Search index…"
        class="h-8 text-xs"
      />
    </div>

    <!-- Letter filter (shown when debounced search is empty) -->
    <div v-if="!isSearchMode" class="px-3 pb-2 flex flex-wrap gap-1 shrink-0">
      <button
        v-for="letter in availableLetters"
        :key="letter"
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

    <div class="flex-1 overflow-y-auto px-3 pb-3">
      <div
        v-if="!hasResults"
        class="text-xs text-muted-foreground py-4 text-center"
      >
        <span v-if="isSearchMode || activeLetter">No results.</span>
        <span v-else>Select a letter or search above.</span>
      </div>

      <template v-if="isSearchMode">
        <IndexEntryResult
          v-for="item in searchItems"
          :key="item.result.id"
          :entry="item.entry"
          :snippet="item.result.snippet"
          @see-also-click="(t) => (search = t)"
        />

        <button
          v-if="hydratedIndexGroup && hydratedIndexGroup.hiddenCount > 0"
          class="w-full px-1 py-1.5 text-[11px] text-muted-foreground hover:text-foreground text-left transition-colors"
          @click="expandIndexResults"
        >
          {{ hydratedIndexGroup.hiddenCount }} more…
        </button>
      </template>

      <template v-else>
        <IndexEntryResult
          v-for="entry in letterPage.items"
          :key="entry.id"
          :entry="entry"
          @see-also-click="(t) => (search = t)"
        />

        <button
          v-if="letterPage.hiddenCount > 0"
          class="w-full px-1 py-1.5 text-[11px] text-muted-foreground hover:text-foreground text-left transition-colors"
          @click="showAllRoots = true"
        >
          {{ letterPage.hiddenCount }} more…
        </button>
      </template>
    </div>
  </div>
</template>
