<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { Settings } from '@lucide/vue'
import { toast } from 'vue-sonner'
import SopNodes from '@/components/game-data/SopNodes.vue'
import SopSettingsPopover from '@/components/game-data/SopSettingsPopover.vue'
import SopStepItem from '@/components/game-data/SopStepItem.vue'
import ToolSurfaceHeader from '@/components/game-data/ToolSurfaceHeader.vue'
import type { ToolSurfaceChrome } from '@/components/game-data/toolSurface'
import {
  createSopVisibility,
  filterSopLines,
  filterSopPhases,
  filterSopPreGame,
  isConditionVisible,
} from '@/lib/sopContent'
import { SEARCH_DEBOUNCE_MS } from '@/lib/utils'
import type { SopDocument, SopPhase, SopPreferenceState, SopViewerState } from '@/types/sop'

type SaveSopPreferences = (state: SopPreferenceState) => boolean | Promise<boolean>
type UpdateSopPreferences = (state: SopPreferenceState) => void

const props = withDefaults(
  defineProps<{
    content: SopDocument
    moduleId?: string | null
    preferences?: SopPreferenceState | null
    savedPreferences?: SopPreferenceState | null
    viewerState?: SopViewerState | null
    savePreferences?: SaveSopPreferences | null
    updatePreferences?: UpdateSopPreferences | null
    chrome?: ToolSurfaceChrome | null
  }>(),
  {
    moduleId: null,
    preferences: null,
    savedPreferences: null,
    viewerState: null,
    savePreferences: null,
    updatePreferences: null,
    chrome: null,
  },
)

const localViewerState = ref<SopViewerState>({
  searchQuery: '',
  expandedSections: new Set(),
  expandedGroups: new Set(),
  scrollTop: 0,
})
const viewerState = computed(() => props.viewerState ?? localViewerState.value)

const searchQuery = computed({
  get: () => viewerState.value.searchQuery,
  set: (value: string) => {
    viewerState.value.searchQuery = value
  },
})

// Typing updates the input immediately but only re-renders the filtered SOP
// after a short pause; a matching query can mount hundreds of rule links.
const debouncedQuery = ref(searchQuery.value.trim())
let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null

function cancelSearchDebounce(): void {
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer)
    searchDebounceTimer = null
  }
}

watch(
  () => searchQuery.value.trim(),
  (value) => {
    cancelSearchDebounce()
    searchDebounceTimer = setTimeout(() => {
      searchDebounceTimer = null
      debouncedQuery.value = value
    }, SEARCH_DEBOUNCE_MS)
  },
)

// The viewer owns only an editable serializable copy. Persistence is a
// separate adapter supplied by the surface so Scenario/Tool hooks can replace
// membership storage later.
const localHiddenTopics = ref<string[]>([])
const savedHiddenTopics = ref<string[]>([
  ...(props.savedPreferences?.hiddenTopics ?? props.preferences?.hiddenTopics ?? []),
])
const settingsOpen = ref(false)
const settingsRoot = ref<HTMLElement | null>(null)
const scrollRef = ref<HTMLElement | null>(null)
const savingPreferences = ref(false)
const canPersistPreferences = computed((): boolean => props.savePreferences !== null)

onClickOutside(settingsRoot, () => {
  settingsOpen.value = false
})

// Capture Escape so an open topic selector closes before a surrounding modal.
// `preventDefault` tells the modal's dismissable layer not to close as well.
function onKeyDown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || !settingsOpen.value) return
  event.preventDefault()
  settingsOpen.value = false
}

function saveScrollPosition(): void {
  if (scrollRef.value) viewerState.value.scrollTop = scrollRef.value.scrollTop
}

function restoreScrollPosition(): void {
  if (scrollRef.value) scrollRef.value.scrollTop = viewerState.value.scrollTop
}

onMounted(() => {
  document.addEventListener('keydown', onKeyDown, { capture: true })
  restoreScrollPosition()
})

onBeforeUnmount(() => {
  saveScrollPosition()
  cancelSearchDebounce()
  document.removeEventListener('keydown', onKeyDown, { capture: true })
})

// Switching to another SOP while the surface stays open supplies a different
// viewer state; apply its saved query and restore its offset immediately.
watch(
  () => viewerState.value,
  () => {
    cancelSearchDebounce()
    debouncedQuery.value = searchQuery.value.trim()
    restoreScrollPosition()
  },
  { flush: 'post' },
)

watch(
  () => props.preferences,
  (value) => {
    localHiddenTopics.value = [...(value?.hiddenTopics ?? [])]
  },
  { immediate: true, deep: true },
)

watch(
  () => props.savedPreferences,
  (value) => {
    if (value) savedHiddenTopics.value = [...value.hiddenTopics]
  },
  { immediate: true, deep: true },
)

const visibility = computed(() => createSopVisibility(props.content, localHiddenTopics.value))
const topicGroups = computed(() => props.content.topics?.groups ?? [])
const hasTopics = computed(() => topicGroups.value.length > 0)
const hasSettings = computed(() => hasTopics.value)
const sopNodeProps = computed(() => ({
  visibility: visibility.value,
  moduleId: props.moduleId,
}))

function applyHiddenTopics(next: string[]): void {
  localHiddenTopics.value = [...next]
  props.updatePreferences?.({ hiddenTopics: [...next] })
}

function updateHiddenTopics(next: string[]): void {
  applyHiddenTopics(next)
}

function resetTopics(): void {
  applyHiddenTopics([...savedHiddenTopics.value])
}

async function savePreferencesState(): Promise<void> {
  if (savingPreferences.value) return

  if (!props.savePreferences) {
    toast.error('Could not save SOP preferences.')
    return
  }

  savingPreferences.value = true
  try {
    const saved = await props.savePreferences({
      hiddenTopics: [...localHiddenTopics.value],
    })
    if (saved) {
      savedHiddenTopics.value = [...localHiddenTopics.value]
      toast.success('SOP preferences saved.')
    } else {
      toast.error('Could not save SOP preferences.')
    }
  } catch {
    toast.error('Could not save SOP preferences.')
  } finally {
    savingPreferences.value = false
  }
}

function toggleGroupExpanded(slug: string): void {
  const next = new Set(viewerState.value.expandedGroups)
  if (next.has(slug)) next.delete(slug)
  else next.add(slug)
  viewerState.value.expandedGroups = next
}

const MIN_SEARCH_LENGTH = 2
const query = computed(() => {
  const value = debouncedQuery.value.trim()
  return value.length >= MIN_SEARCH_LENGTH ? value : ''
})

const introLines = computed(() =>
  filterSopLines(props.content.intro ?? [], query.value, visibility.value),
)

const preGame = computed(() =>
  props.content.pre_game
    ? filterSopPreGame(props.content.pre_game, query.value, visibility.value)
    : null,
)

const phases = computed(() => filterSopPhases(props.content.phases, query.value, visibility.value))

const hasVisibleContent = computed(
  () => introLines.value.length > 0 || preGame.value !== null || phases.value.length > 0,
)

const preGameKey = 'pre-game'

/** Search auto-expands every matching section; manual state applies otherwise. */
function isExpanded(key: string): boolean {
  return query.value !== '' || viewerState.value.expandedSections.has(key)
}

function toggleSection(key: string): void {
  const next = new Set(viewerState.value.expandedSections)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  viewerState.value.expandedSections = next
}

function markerVisible(phase: SopPhase): boolean {
  return phase.marker !== undefined && isConditionVisible(phase.marker.tags, visibility.value)
}
</script>

<template>
  <div data-sop-viewer class="flex min-h-0 flex-1 flex-col">
    <ToolSurfaceHeader :chrome="props.chrome" data-sop-toolbar>
      <input
        v-model="searchQuery"
        type="search"
        placeholder="Search…"
        aria-label="Search sequence of play"
        data-sop-search
        class="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
      />
      <div v-if="hasSettings" ref="settingsRoot" class="relative shrink-0">
        <button
          type="button"
          data-sop-settings-trigger
          aria-label="Sequence of Play settings"
          aria-haspopup="dialog"
          :aria-expanded="settingsOpen"
          title="Topics and display settings"
          class="flex h-8 w-8 items-center justify-center rounded-md border border-input text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          :class="settingsOpen ? 'bg-muted text-foreground' : ''"
          @click="settingsOpen = !settingsOpen"
        >
          <Settings class="h-4 w-4" />
        </button>
        <SopSettingsPopover
          v-if="settingsOpen"
          :groups="topicGroups"
          :hidden-topics="localHiddenTopics"
          :expanded-groups="viewerState.expandedGroups"
          :module-id="moduleId"
          :saving="savingPreferences"
          :can-persist="canPersistPreferences"
          @update:hidden-topics="updateHiddenTopics"
          @toggle-group-expand="toggleGroupExpanded"
          @save="savePreferencesState"
          @reset="resetTopics"
        />
      </div>
    </ToolSurfaceHeader>

    <div ref="scrollRef" data-sop-scroll class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4"
      @scroll="saveScrollPosition">
    <div v-if="introLines.length > 0" data-sop-intro class="space-y-1">
      <p
        v-for="(line, index) in introLines"
        :key="index"
        class="pl-4 text-sm text-foreground/90 [text-indent:-1rem]"
      >
        <SopNodes :nodes="line" v-bind="sopNodeProps" />
      </p>
    </div>

    <section v-if="preGame" class="rounded-lg border border-border">
      <button
        type="button"
        data-sop-section="pre-game"
        :aria-expanded="isExpanded(preGameKey)"
        class="flex w-full items-center gap-2 border-b border-border bg-muted/40 px-4 py-2 text-left transition-colors hover:bg-muted/70"
        :class="isExpanded(preGameKey) ? 'rounded-t-lg' : 'rounded-lg'"
        @click="toggleSection(preGameKey)"
      >
        <svg
          class="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform"
          :class="isExpanded(preGameKey) ? 'rotate-90' : ''"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path d="m9 18 6-6-6-6" />
        </svg>
        <span class="text-sm font-semibold uppercase tracking-wide text-foreground">
          {{ preGame.label }}
        </span>
      </button>

      <div v-if="isExpanded(preGameKey)" class="space-y-2 px-4 py-3" data-sop-pregame-body>
        <p
          v-for="(line, index) in preGame.description ?? []"
          :key="`description-${index}`"
          class="pl-4 text-sm text-foreground/90 [text-indent:-1rem]"
        >
          <SopNodes :nodes="line" v-bind="sopNodeProps" />
        </p>

        <div
          v-for="(item, itemIndex) in preGame.items ?? []"
          :key="`item-${itemIndex}`"
          data-sop-pregame-item
          :style="{ marginLeft: `${item.indent ?? 0}rem` }"
        >
          <p
            v-for="(line, lineIndex) in item.lines"
            :key="lineIndex"
            class="pl-4 text-sm text-foreground/90 [text-indent:-1rem]"
          >
            <SopNodes :nodes="line" v-bind="sopNodeProps" />
          </p>
        </div>
      </div>
    </section>

    <section v-for="entry in phases" :key="entry.key" class="rounded-lg border border-border">
      <button
        type="button"
        :data-sop-section="entry.key"
        :aria-expanded="isExpanded(entry.key)"
        class="flex w-full items-center gap-2 border-b border-border bg-muted/40 px-4 py-2 text-left transition-colors hover:bg-muted/70"
        :class="isExpanded(entry.key) ? 'rounded-t-lg' : 'rounded-lg'"
        @click="toggleSection(entry.key)"
      >
        <svg
          class="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform"
          :class="isExpanded(entry.key) ? 'rotate-90' : ''"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path d="m9 18 6-6-6-6" />
        </svg>
        <span class="text-sm font-semibold uppercase tracking-wide text-foreground">
          {{ entry.phase.label }}
        </span>
        <span
          v-if="markerVisible(entry.phase)"
          data-sop-marker
          class="text-xs text-muted-foreground"
        >
          {{ entry.phase.marker?.text }}
        </span>
      </button>

      <div v-if="isExpanded(entry.key)" class="divide-y divide-border">
        <div
          v-if="(entry.phase.description ?? []).length > 0"
          class="space-y-1 px-4 py-3"
          data-sop-phase-description
        >
          <p
            v-for="(line, lineIndex) in entry.phase.description ?? []"
            :key="lineIndex"
            class="pl-4 text-sm text-foreground/90 [text-indent:-1rem]"
          >
            <SopNodes :nodes="line" v-bind="sopNodeProps" />
          </p>
        </div>

        <div v-if="(entry.phase.steps ?? []).length > 0" class="px-4 py-3" data-sop-phase-steps>
          <div class="space-y-3">
            <SopStepItem
              v-for="(step, stepIndex) in entry.phase.steps"
              :key="stepIndex"
              :step="step"
              v-bind="sopNodeProps"
            />
          </div>
        </div>

        <div
          v-for="(part, partIndex) in entry.phase.parts ?? []"
          :key="partIndex"
          class="px-4 py-3"
          data-sop-part
        >
          <p class="mb-2 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            {{ part.label }}
          </p>

          <div class="space-y-3">
            <SopStepItem
              v-for="(step, stepIndex) in part.steps"
              :key="stepIndex"
              :step="step"
              v-bind="sopNodeProps"
            />
          </div>
        </div>
      </div>
    </section>

    <p v-if="!hasVisibleContent" data-sop-empty class="text-sm italic text-muted-foreground">
      No sequence of play data available.
    </p>
    </div>
  </div>
</template>
