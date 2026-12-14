<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Settings } from '@lucide/vue'
import { toast } from 'vue-sonner'
import SopNodes from '@/components/game-data/SopNodes.vue'
import SopSettingsPopover from '@/components/game-data/SopSettingsPopover.vue'
import {
  contentHasNestedLists,
  createSopVisibility,
  filterSopLines,
  filterSopPhase,
  filterSopPreGame,
  isConditionVisible,
} from '@/lib/sopContent'
import type {
  SopDocument,
  SopNestedListMode,
  SopPhase,
  SopPreferenceState,
  SopViewerState,
} from '@/types/sop'

type SaveSopPreferences = (state: SopPreferenceState) => boolean | Promise<boolean>

const props = withDefaults(
  defineProps<{
    content: SopDocument
    moduleId?: string | null
    preferences?: SopPreferenceState | null
    viewerState?: SopViewerState | null
    savePreferences?: SaveSopPreferences | null
  }>(),
  {
    moduleId: null,
    preferences: null,
    viewerState: null,
    savePreferences: null,
  },
)

const localViewerState = ref<SopViewerState>({
  searchQuery: '',
  expandedSections: new Set(),
  expandedGroups: new Set(),
})
const viewerState = computed(() => props.viewerState ?? localViewerState.value)

const searchQuery = computed({
  get: () => viewerState.value.searchQuery,
  set: (value: string) => {
    viewerState.value.searchQuery = value
  },
})

// The viewer owns only an editable serializable copy. Persistence is a
// separate adapter supplied by the surface so Scenario/Tool hooks can replace
// membership storage later.
const localHiddenTopics = ref<string[]>([])
const localNestedLists = ref<SopNestedListMode | null>(null)
const settingsOpen = ref(false)
const savingPreferences = ref(false)

watch(
  () => props.preferences,
  (value) => {
    localHiddenTopics.value = [...(value?.hiddenTopics ?? [])]
    localNestedLists.value = value?.nestedLists ?? null
  },
  { immediate: true, deep: true },
)

const visibility = computed(() => createSopVisibility(props.content, localHiddenTopics.value))
const nestedListMode = computed<SopNestedListMode>(
  () => localNestedLists.value ?? props.content.presentation?.nestedLists ?? 'inline',
)
const topicGroups = computed(() => props.content.topics?.groups ?? [])
const hasTopics = computed(() => topicGroups.value.length > 0)
const hasNestedLists = computed(() => contentHasNestedLists(props.content))
const hasSettings = computed(() => hasTopics.value || hasNestedLists.value)

function updateHiddenTopics(next: string[]): void {
  localHiddenTopics.value = [...next]
}

function updateNestedLists(mode: SopNestedListMode): void {
  localNestedLists.value = mode
}

function resetTopics(): void {
  localHiddenTopics.value = []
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
      nestedLists: localNestedLists.value,
    })
    if (saved) toast.success('SOP preferences saved.')
    else toast.error('Could not save SOP preferences.')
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

const query = computed(() => searchQuery.value.trim())

const introLines = computed(() =>
  filterSopLines(props.content.intro ?? [], query.value, visibility.value),
)

const preGame = computed(() =>
  props.content.pre_game
    ? filterSopPreGame(props.content.pre_game, query.value, visibility.value)
    : null,
)

const phases = computed(() =>
  props.content.phases
    .map((phase) => filterSopPhase(phase, query.value, visibility.value))
    .filter((phase): phase is SopPhase => phase !== null),
)

const hasVisibleContent = computed(
  () => introLines.value.length > 0 || preGame.value !== null || phases.value.length > 0,
)

function sectionKey(kind: 'pre-game' | 'phase', slug = ''): string {
  return kind === 'pre-game' ? 'pre-game' : `phase:${slug}`
}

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
  <div class="space-y-4" data-sop-viewer>
    <div class="flex items-center gap-2">
      <input
        v-model="searchQuery"
        type="search"
        placeholder="Search…"
        aria-label="Search sequence of play"
        data-sop-search
        class="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
      />
      <div v-if="hasSettings" class="relative shrink-0">
        <button
          type="button"
          data-sop-settings-trigger
          aria-label="Sequence of Play settings"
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
          :effective-nested-list-mode="nestedListMode"
          :has-nested-lists="hasNestedLists"
          :expanded-groups="viewerState.expandedGroups"
          :saving="savingPreferences"
          @update:hidden-topics="updateHiddenTopics"
          @update:nested-lists="updateNestedLists"
          @toggle-group-expand="toggleGroupExpanded"
          @save="savePreferencesState"
          @reset="resetTopics"
        />
      </div>
    </div>

    <div v-if="introLines.length > 0" data-sop-intro class="space-y-1">
      <p
        v-for="(line, index) in introLines"
        :key="index"
        class="text-sm text-foreground/90"
      >
        <SopNodes
          :nodes="line.nodes"
          :visibility="visibility"
          :module-id="moduleId"
          :nested-list-mode="nestedListMode"
        />
      </p>
    </div>

    <section v-if="preGame" class="rounded-lg border border-border">
      <button
        type="button"
        data-sop-section="pre-game"
        :aria-expanded="isExpanded(sectionKey('pre-game'))"
        class="flex w-full items-center gap-2 border-b border-border bg-muted/40 px-4 py-2 text-left transition-colors hover:bg-muted/70"
        :class="isExpanded(sectionKey('pre-game')) ? 'rounded-t-lg' : 'rounded-lg'"
        @click="toggleSection(sectionKey('pre-game'))"
      >
        <svg
          class="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform"
          :class="isExpanded(sectionKey('pre-game')) ? 'rotate-90' : ''"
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

      <div v-if="isExpanded(sectionKey('pre-game'))" class="space-y-2 px-4 py-3" data-sop-pregame-body>
        <p
          v-for="(line, index) in preGame.description ?? []"
          :key="`description-${index}`"
          class="text-sm text-foreground/90"
        >
          <SopNodes
            :nodes="line.nodes"
            :visibility="visibility"
            :module-id="moduleId"
            :nested-list-mode="nestedListMode"
          />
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
            class="text-sm text-foreground/90"
          >
            <SopNodes
              :nodes="line.nodes"
              :visibility="visibility"
              :module-id="moduleId"
              :nested-list-mode="nestedListMode"
            />
          </p>
        </div>
      </div>
    </section>

    <section
      v-for="phase in phases"
      :key="phase.slug"
      class="rounded-lg border border-border"
    >
      <button
        type="button"
        :data-sop-section="sectionKey('phase', phase.slug)"
        :aria-expanded="isExpanded(sectionKey('phase', phase.slug))"
        class="flex w-full items-center gap-2 border-b border-border bg-muted/40 px-4 py-2 text-left transition-colors hover:bg-muted/70"
        :class="isExpanded(sectionKey('phase', phase.slug)) ? 'rounded-t-lg' : 'rounded-lg'"
        @click="toggleSection(sectionKey('phase', phase.slug))"
      >
        <svg
          class="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform"
          :class="isExpanded(sectionKey('phase', phase.slug)) ? 'rotate-90' : ''"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path d="m9 18 6-6-6-6" />
        </svg>
        <span class="text-sm font-semibold uppercase tracking-wide text-foreground">
          {{ phase.label }}
        </span>
        <span
          v-if="markerVisible(phase)"
          data-sop-marker
          class="text-xs text-muted-foreground"
        >
          {{ phase.marker?.text }}
        </span>
      </button>

      <div v-if="isExpanded(sectionKey('phase', phase.slug))" class="divide-y divide-border">
        <div
          v-if="(phase.description ?? []).length > 0"
          class="space-y-1 px-4 py-3"
          data-sop-phase-description
        >
          <p
            v-for="(line, lineIndex) in phase.description ?? []"
            :key="lineIndex"
            class="text-sm text-foreground/90"
          >
            <SopNodes
              :nodes="line.nodes"
              :visibility="visibility"
              :module-id="moduleId"
              :nested-list-mode="nestedListMode"
            />
          </p>
        </div>

        <div v-for="part in phase.parts" :key="part.slug" class="px-4 py-3" data-sop-part>
          <p
            class="mb-2 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground"
          >
            {{ part.label }}
          </p>

          <div class="space-y-3">
            <div v-for="step in part.steps" :key="step.ref" class="space-y-1.5" data-sop-step>
              <div class="flex items-start gap-2 text-sm">
                <span class="shrink-0 font-mono text-xs text-muted-foreground">
                  {{ step.ref }}
                </span>
                <span
                  v-if="step.actor"
                  :data-sop-actor="step.actor"
                  class="shrink-0 rounded border border-border bg-muted px-1 text-[10px] font-semibold leading-none text-muted-foreground"
                >
                  {{ step.actor }}
                </span>
              </div>

              <div class="space-y-1">
                <p
                  v-for="(line, lineIndex) in step.lines"
                  :key="lineIndex"
                  class="text-sm text-foreground/90"
                >
                  <SopNodes
                    :nodes="line.nodes"
                    :visibility="visibility"
                    :module-id="moduleId"
                    :nested-list-mode="nestedListMode"
                  />
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <p v-if="!hasVisibleContent" data-sop-empty class="text-sm italic text-muted-foreground">
      No sequence of play data available.
    </p>
  </div>
</template>
