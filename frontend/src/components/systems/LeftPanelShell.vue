<script setup lang="ts">
import { computed } from 'vue'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useLeftPanelResize } from '@/composables/useLeftPanelResize'
import { Sheet, SheetContent } from '@/components/ui/sheet'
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

const overlayOpen = computed(() => panelStore.open && panelStore.surface === 'overlay')

function onOverlayOpenChange(open: boolean): void {
  if (!open) panelStore.close()
}
</script>

<template>
  <!-- Docked surface -->
  <div
    v-if="panelStore.docked"
    data-test="left-panel"
    :class="[
      'border-r border-border shrink-0 h-full flex-col relative',
      panelStore.open ? 'flex' : 'hidden',
    ]"
    :style="dockedStyle"
  >
    <LeftPanelContent />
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

  <!-- Narrow-screen overlay surface -->
  <Sheet v-else :open="overlayOpen" @update:open="onOverlayOpenChange">
    <SheetContent
      side="left"
      :show-close-button="false"
      data-test="left-panel-overlay"
      class="w-auto gap-0 p-0 flex flex-col"
      :style="overlayStyle"
    >
      <LeftPanelContent />
      <div
        data-test="left-panel-overlay-resize"
        class="absolute top-0 right-0 z-10 h-full w-1 cursor-ew-resize touch-none transition-colors"
        :class="leftPanelDragging ? 'bg-primary/40' : 'hover:bg-primary/30'"
        @pointerdown="onLeftPanelDragStart"
      />
    </SheetContent>
  </Sheet>
</template>
