<script lang="ts">
export type { ToolSurfaceKind } from './toolSurface'
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'
import { useResizablePanel } from '@/composables/useResizablePanel'
import { useAppSettingsStore } from '@/stores/appSettings'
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

// Strictly wider than 1500px, including fractional viewport widths such as
// 1500.5px. The CSS range comparison excludes the 1500px boundary itself.
const TOOL_PANEL_QUERY = '(width > 1500px)'

const appSettings = useAppSettingsStore()
const gameDataPanel = useGameDataPanelStore()
const isWideViewport = useMediaQuery(TOOL_PANEL_QUERY)

// On wide viewports the panel docks automatically. Below the breakpoint it
// docks only while pinned; otherwise it opens full-screen. The open state and
// the pin preference stay independent: closing a panel never changes the pin.
const surface = computed(() =>
  isWideViewport.value || appSettings.sopPanelPinned ? 'panel' : 'modal',
)

// Only the full-screen surface is modal. A docked panel (including a pinned
// small-screen panel) leaves global shortcuts available, matching the reader.
const isModalOpen = computed(() => props.open && surface.value === 'modal')
useModalShortcutGuard(isModalOpen)

watch(
  isModalOpen,
  (open) => {
    if (props.tool === 'sop') gameDataPanel.sopModalOpen = open
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (props.tool === 'sop') gameDataPanel.sopModalOpen = false
})

// Viewport-relative bounds keep a pinned panel usable on narrow screens and
// make the displayed (clamped) width the starting point for a drag. The
// compact header (16px padding + 8px gap + two 24px buttons + 4px gap) needs
// 76px, so both bounds stay at or above 80px to keep pin/close reachable.
// Exact values are provisional.
const MAX_WIDTH = 800
const MIN_CONTROL_WIDTH = 80
const MAX_VIEWPORT_FRACTION = 0.5
const MIN_VIEWPORT_FRACTION = 0.25

function maxWidth(): number {
  const fractional = Math.round(window.innerWidth * MAX_VIEWPORT_FRACTION)
  return Math.min(MAX_WIDTH, Math.max(fractional, MIN_CONTROL_WIDTH))
}

function minWidth(): number {
  const fractional = Math.min(240, Math.round(window.innerWidth * MIN_VIEWPORT_FRACTION))
  return Math.max(fractional, Math.min(MIN_CONTROL_WIDTH, maxWidth()))
}

const {
  displaySize: panelWidth,
  isDragging,
  startResize,
} = useResizablePanel({
  storageKey: 'panel-right-width',
  defaultSize: 500,
  min: minWidth,
  max: maxWidth,
  direction: 'horizontal',
  inverted: true,
})

const panelStyle = computed(() => ({
  width: `${panelWidth.value}px`,
}))

function togglePinned(): void {
  appSettings.sopPanelPinned = !appSettings.sopPanelPinned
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
  pinned: appSettings.sopPanelPinned,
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
