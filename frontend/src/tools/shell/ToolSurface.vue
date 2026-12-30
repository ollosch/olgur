<script lang="ts">
export type { ToolSurfaceKind } from './toolSurface'
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useRightPanelResize } from '@/composables/useRightPanelResize'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import {
  TOOL_DESCRIPTIONS,
  type ToolSurfaceChrome,
  type ToolSurfaceKind,
} from './toolSurface'

const props = defineProps<{
  open: boolean
  title: string
  tool: ToolSurfaceKind
}>()
const emit = defineEmits<{
  close: []
}>()

const gameDataPanel = useGameDataPanelStore()

// The pin preference is the single surface switch at every screen size:
// pinned = docked side panel, unpinned = full-screen modal. Open state and pin
// stay independent: closing a tool never changes the pin.
const surface = computed(() => gameDataPanel.rightPanelSurface)

// The remembered right-panel width is shared by every tool and owned by the
// panel layout state; each ToolSurface only reads/updates that shared width.
// Docked bounds keep the right panel at or above its 150px minimum while
// leaving 100px of center content and the docked left panel's width intact.
const rightPanelDocked = computed(() => props.open && surface.value === 'panel')

const {
  displaySize: panelWidth,
  isDragging,
  startResize,
} = useRightPanelResize(rightPanelDocked)

const panelStyle = computed(() => ({
  width: `${panelWidth.value}px`,
}))

function togglePinned(): void {
  gameDataPanel.toggleRightPanelPinned()
}

function closeSurface(): void {
  emit('close')
}

function onModalOpenChange(open: boolean): void {
  if (!open) emit('close')
}

const chrome = computed<ToolSurfaceChrome>(() => ({
  tool: props.tool,
  title: props.title,
  pinned: gameDataPanel.rightPanelPinned,
  compact: surface.value === 'panel',
  togglePinned,
  close: closeSurface,
}))
</script>

<template>
  <aside
    v-if="props.open && surface === 'panel'"
    :data-test="`${props.tool}-panel`"
    data-tool-surface="panel"
    :data-tool="props.tool"
    :aria-label="title"
    class="relative flex h-full shrink-0 flex-col border-l border-border bg-background"
    :style="panelStyle"
  >
    <!-- Right-anchored resize handle: drag left to widen. `touch-none` keeps the
         browser's touch panning from taking over the horizontal drag; it is
         scoped to the handle so panel and reader scrolling are unaffected. -->
    <div
      :data-test="`${props.tool}-panel-resize`"
      class="absolute top-0 left-0 z-10 h-full w-1 cursor-ew-resize touch-none transition-colors"
      :class="isDragging ? 'bg-primary/40' : 'hover:bg-primary/30'"
      @pointerdown="startResize"
    />

    <div
      :data-test="`${props.tool}-panel-body`"
      class="min-h-0 flex flex-1 flex-col overflow-hidden"
    >
      <slot :chrome="chrome" />
    </div>
  </aside>

  <Dialog
    v-else-if="props.open"
    :open="true"
    :unmount-on-hide="false"
    @update:open="onModalOpenChange"
  >
    <DialogContent
      :data-test="`${props.tool}-modal`"
      data-tool-surface="modal"
      :data-tool="props.tool"
      :show-close-button="false"
      class="top-0 left-0 flex h-full w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 shadow-none sm:max-w-none"
    >
      <DialogTitle class="sr-only">{{ title }}</DialogTitle>
      <DialogDescription class="sr-only">
        {{ TOOL_DESCRIPTIONS[props.tool] }}
      </DialogDescription>

      <div
        :data-test="`${props.tool}-panel-body`"
        class="min-h-0 flex flex-1 flex-col overflow-hidden"
      >
        <slot :chrome="chrome" />
      </div>
    </DialogContent>
  </Dialog>
</template>
