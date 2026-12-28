<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import SequenceOfPlay from '@/components/game-data/SequenceOfPlay.vue'
import ToolSurface from '@/components/game-data/ToolSurface.vue'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import type { GameDatum } from '@/types/domain'
import type { SopDocument, SopPreferenceState } from '@/types/sop'

type SaveSopPreferences = (state: SopPreferenceState) => boolean | Promise<boolean>
type UpdateSopPreferences = (state: SopPreferenceState) => void

const props = withDefaults(
  defineProps<{
    sop: GameDatum
    open: boolean
    preferences?: SopPreferenceState | null
    savedPreferences?: SopPreferenceState | null
    savePreferences?: SaveSopPreferences | null
    updatePreferences?: UpdateSopPreferences | null
  }>(),
  {
    preferences: null,
    savedPreferences: null,
    savePreferences: null,
    updatePreferences: null,
  },
)
const emit = defineEmits<{
  close: []
}>()

// Per-SOP viewer state lives in the in-memory panel store, so search and
// expansion survive closing and reopening the surface in the same session.
const gameDataPanel = useGameDataPanelStore()
const title = computed(() => props.sop.name)
const content = computed(() => props.sop.content as unknown as SopDocument)
const viewerState = computed(() => gameDataPanel.getSopState(props.sop.id))

const bodyRoot = ref<HTMLElement | null>(null)

// Opening the surface puts focus in the search input so the reader can type
// immediately. An initially open pinned panel does not steal focus on mount.
watch(
  () => props.open,
  async (open, wasOpen) => {
    if (!open || wasOpen) return
    await nextTick()
    bodyRoot.value?.querySelector<HTMLInputElement>('[data-sop-search]')?.focus()
  },
)
</script>

<template>
  <ToolSurface
    tool="sop"
    :open="props.open"
    :title="title"
    @close="emit('close')"
    v-slot="{ chrome }"
  >
    <div ref="bodyRoot" class="flex min-h-0 flex-1 flex-col overflow-hidden">
      <SequenceOfPlay
        :content="content"
        :module-id="props.sop.module_id"
        :viewer-state="viewerState"
        :preferences="props.preferences"
        :saved-preferences="props.savedPreferences"
        :save-preferences="props.savePreferences"
        :update-preferences="props.updatePreferences"
        :chrome="chrome"
      />
    </div>
  </ToolSurface>
</template>
