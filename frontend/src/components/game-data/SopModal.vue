<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { X } from '@lucide/vue'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useGameDataModalStore } from '@/stores/gameDataModal'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'
import { provideRuleRenderContext } from '@/composables/useRuleContentRenderer'
import SopViewer from '@/components/game-data/SopViewer.vue'
import type { GameDatum, Module, SopContent } from '@/types/domain'

const contentStore = useContentStore()
const gameDataModalStore = useGameDataModalStore()

useModalShortcutGuard(() => gameDataModalStore.sopOpen)

// Backed by a store (rather than local refs) so the active SOP survives the
// modal being closed and reopened.
const { activeSopId } = storeToRefs(useGameDataPanelStore())

// SOP is a singular surface: the selected module's SOPs take precedence. When
// that module has none, fall back to the Core module's SOPs instead of leaving
// the player with an empty viewer. SOPs are never merged across modules.
const selectedSops = computed((): GameDatum[] =>
  contentStore.singularGameData.filter((d) => d.type === 'sop'),
)

const selectedGameDataFailed = computed((): boolean => {
  const singular = contentStore.singularModule
  return singular ? contentStore.hasGameDataLoadFailure(singular.id) : false
})

const selectedGameDataLoaded = computed((): boolean => {
  const singular = contentStore.singularModule
  return singular ? singular.id in contentStore.gameDataByModule : false
})

const coreSops = computed((): GameDatum[] => {
  const core = contentStore.coreModule
  return core ? (contentStore.gameDataByModule[core.id] ?? []).filter((d) => d.type === 'sop') : []
})

const coreGameDataFailed = computed((): boolean => {
  const core = contentStore.coreModule
  return core ? contentStore.hasGameDataLoadFailure(core.id) : false
})

const coreGameDataLoaded = computed((): boolean => {
  const core = contentStore.coreModule
  return core ? core.id in contentStore.gameDataByModule : false
})

const sops = computed((): GameDatum[] => {
  if (selectedSops.value.length > 0) return selectedSops.value

  // Only a never-loaded selected module makes its absence unknown. A retained
  // loaded (even empty) result keeps the Core fallback available on refresh
  // failure, with a warning that the selection may be stale.
  const singular = contentStore.singularModule
  if (singular && selectedGameDataFailed.value && !selectedGameDataLoaded.value) return []

  const core = contentStore.coreModule
  if (!core || core.id === singular?.id) return []

  return coreSops.value
})

// The needed source could not be loaded: show a contextual failure instead of
// claiming the Core fallback or the empty state.
const sopLoadFailure = computed((): Module | null => {
  // The selected module already supplies the SOP, so a Core problem is
  // irrelevant and must not hide it.
  if (selectedSops.value.length > 0) return null

  const singular = contentStore.singularModule
  if (singular && selectedGameDataFailed.value && !selectedGameDataLoaded.value) return singular

  const core = contentStore.coreModule
  if (
    core &&
    core.id !== singular?.id &&
    coreSops.value.length === 0 &&
    coreGameDataFailed.value &&
    !coreGameDataLoaded.value
  ) {
    return core
  }

  return null
})

function refreshWarning(module: Module): string {
  return `Could not refresh the Sequence of Play from ${module.name}. Showing the last loaded content.`
}

// Loaded SOP content and a displayed Core fallback are preserved through a
// transient failure; warn which source may be stale instead of discarding it.
const sopLoadWarning = computed((): string | null => {
  if (sopLoadFailure.value) return null

  const singular = contentStore.singularModule
  const core = contentStore.coreModule

  if (selectedSops.value.length > 0) {
    return selectedGameDataFailed.value && singular ? refreshWarning(singular) : null
  }

  const coreIsDistinct = !!core && core.id !== singular?.id
  if (coreIsDistinct && coreSops.value.length > 0) {
    if (selectedGameDataFailed.value && selectedGameDataLoaded.value && singular) {
      return `Could not refresh game data for ${singular.name}. Showing the last loaded Core SOP.`
    }
    return coreGameDataFailed.value ? refreshWarning(core) : null
  }

  if (selectedGameDataFailed.value && selectedGameDataLoaded.value && singular) {
    return `Could not refresh game data for ${singular.name}. The last loaded content has no Sequence of Play.`
  }
  if (coreIsDistinct && coreGameDataFailed.value && coreGameDataLoaded.value && core) {
    return `Could not refresh game data for ${core.name}. The last loaded content has no Sequence of Play.`
  }

  return null
})

const activeSop = computed((): string => {
  if (activeSopId.value && sops.value.some((s) => s.id === activeSopId.value)) {
    return activeSopId.value
  }
  return sops.value[0]?.id ?? ''
})

provideRuleRenderContext(() => sops.value.find((sop) => sop.id === activeSop.value)?.module_id)

function sopContent(item: GameDatum): SopContent | null {
  return item.content as unknown as SopContent
}

function onOpenChange(open: boolean): void {
  if (!open) gameDataModalStore.closeSop()
}
</script>

<template>
  <!-- Keep content mounted while hidden so the active SOP tab and its store-backed
       expand/search state survive open → close → open. -->
  <Dialog :open="gameDataModalStore.sopOpen" :unmount-on-hide="false" @update:open="onOpenChange">
    <DialogContent
      :show-close-button="false"
      class="max-w-none sm:max-w-none w-full h-full top-0 left-0 translate-x-0 translate-y-0 rounded-none border-0 p-0 gap-0 flex flex-col shadow-none"
    >
      <DialogTitle class="sr-only">Sequence of Play</DialogTitle>
      <DialogDescription class="sr-only">Sequence of Play viewer</DialogDescription>

      <div class="shrink-0 flex items-center justify-between h-12 px-4 border-b border-border">
        <span class="text-sm font-semibold text-foreground">Sequence of Play</span>
        <button
          class="flex items-center justify-center w-8 h-8 rounded hover:bg-muted/50 transition-colors"
          title="Close"
          @click="gameDataModalStore.closeSop()"
        >
          <X class="w-4 h-4 text-muted-foreground" />
        </button>
      </div>

      <div
        v-if="sopLoadWarning"
        role="status"
        class="shrink-0 border-b border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground"
      >
        {{ sopLoadWarning }}
      </div>

      <div class="flex-1 min-h-0 overflow-hidden flex flex-col">
        <div
          v-if="sopLoadFailure"
          role="alert"
          class="flex-1 flex flex-col items-center justify-center gap-1 px-4 text-center"
        >
          <p class="text-sm font-medium text-foreground">
            Could not load the Sequence of Play from {{ sopLoadFailure.name }}.
          </p>
          <p class="text-xs text-muted-foreground">Check your connection and try again.</p>
        </div>
        <div
          v-else-if="sops.length === 0"
          class="flex-1 flex items-center justify-center text-sm text-muted-foreground"
        >
          No sequence of play data available.
        </div>
        <Tabs
          v-else
          :model-value="activeSop"
          class="flex flex-col flex-1 overflow-hidden"
          @update:model-value="
            (v) => {
              activeSopId = v as string
            }
          "
        >
          <TabsList
            class="shrink-0 w-full rounded-none border-b border-border justify-start px-2 gap-0.5 h-9 overflow-x-auto flex-nowrap"
          >
            <TabsTrigger
              v-for="sop in sops"
              :key="sop.id"
              :value="sop.id"
              class="text-xs px-3 h-7 whitespace-nowrap"
            >
              {{ sop.name }}
            </TabsTrigger>
          </TabsList>
          <TabsContent
            v-for="sop in sops"
            :key="sop.id"
            :value="sop.id"
            class="flex-1 overflow-auto p-6 mt-0"
          >
            <div v-if="sopContent(sop)" :data-rule-context="sop.module_id">
              <SopViewer :sop-id="sop.id" :content="sopContent(sop) as SopContent" />
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </DialogContent>
  </Dialog>
</template>
