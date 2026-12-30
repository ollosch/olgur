<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useLeftPanelResize } from '@/composables/useLeftPanelResize'
import LeftPanelContent from '@/components/systems/LeftPanelContent.vue'

const panelStore = useLeftPanelStore()

// One resize owner for both docked and overlay surfaces. The active surface
// drives the viewport bounds, while both surfaces share the remembered width.
const {
  displaySize: leftPanelWidth,
  isDragging: leftPanelDragging,
  startResize: onLeftPanelDragStart,
} = useLeftPanelResize(() => panelStore.surface)

const dockedStyle = computed(() => ({
  width: `${leftPanelWidth.value}px`,
  minWidth: `${leftPanelWidth.value}px`,
}))

const overlayStyle = computed(() => ({
  width: `${leftPanelWidth.value}px`,
  maxWidth: '100vw',
}))

const dockedVisible = computed(() => panelStore.visibility === 'side')
const overlayVisible = computed(() => panelStore.visibility === 'hover')

const dockedTarget = ref<HTMLElement | null>(null)
const overlayTarget = ref<HTMLElement | null>(null)

// The single LeftPanelContent instance is teleported into whichever surface is
// active, so moving between docked and hover overlay (or closing the overlay)
// never remounts it and local tab state survives.
const panelTarget = computed<HTMLElement | null>(() => {
  if (dockedVisible.value) return dockedTarget.value
  if (overlayVisible.value) return overlayTarget.value
  return null
})
</script>

<template>
  <!-- Docked side panel surface (large screens and pinned small screens). -->
  <div
    v-if="panelStore.surface === 'docked'"
    data-test="left-panel"
    :data-open="dockedVisible ? 'true' : 'false'"
    :class="[
      'border-r border-border shrink-0 h-full flex-col relative',
      dockedVisible ? 'flex' : 'hidden',
    ]"
    :style="dockedStyle"
  >
    <div ref="dockedTarget" class="flex flex-col flex-1 min-h-0" />
    <!-- Left panel resize handle. `touch-none` keeps the browser's touch
         panning from taking over the horizontal drag; it is scoped to the
         handle so content scrolling is unaffected. -->
    <div
      data-test="left-panel-resize"
      class="absolute top-0 right-0 w-1 h-full cursor-ew-resize touch-none hover:bg-primary/30 transition-colors z-10"
      :class="leftPanelDragging ? 'bg-primary/40' : ''"
      @pointerdown="onLeftPanelDragStart"
    />
  </div>

  <!-- Small-screen unpinned hover overlay floating over the reader content. -->
  <div
    v-else-if="overlayVisible"
    data-test="left-panel-overlay"
    data-surface="hover"
    class="absolute inset-y-0 left-0 z-20 flex flex-col border-r border-border bg-background shadow-lg"
    :style="overlayStyle"
  >
    <div ref="overlayTarget" class="flex flex-col flex-1 min-h-0" />
    <div
      data-test="left-panel-overlay-resize"
      class="absolute top-0 right-0 z-10 h-full w-1 cursor-ew-resize touch-none transition-colors"
      :class="leftPanelDragging ? 'bg-primary/40' : 'hover:bg-primary/30'"
      @pointerdown="onLeftPanelDragStart"
    />
  </div>

  <!-- Stable holder while no surface can host the content (closed/hidden). -->
  <div class="hidden">
    <Teleport :to="panelTarget" :disabled="panelTarget === null">
      <LeftPanelContent />
    </Teleport>
  </div>
</template>
