<script setup lang="ts">
import { computed } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { Pin, PinOff, X } from '@lucide/vue'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'
import { useResizablePanel } from '@/composables/useResizablePanel'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useSopPlaceholderStore } from '@/stores/sopPlaceholder'

// Strictly wider than 1500px, including fractional viewport widths such as
// 1500.5px. The CSS range comparison excludes the 1500px boundary itself.
const SOP_PANEL_QUERY = '(width > 1500px)'

const store = useSopPlaceholderStore()
const appSettings = useAppSettingsStore()
const isWideViewport = useMediaQuery(SOP_PANEL_QUERY)

// On wide viewports the panel docks automatically. Below the breakpoint it
// docks only while pinned; otherwise it opens full-screen. The open state and
// the pin preference stay independent: closing a panel never changes the pin.
const surface = computed(() =>
  isWideViewport.value || appSettings.sopPanelPinned ? 'panel' : 'modal',
)

// Only the full-screen surface is modal. A docked panel (including a pinned
// small-screen panel) leaves global shortcuts available, matching the reader.
useModalShortcutGuard(() => store.isOpen && surface.value === 'modal')

// Viewport-relative bounds keep a pinned panel usable on narrow screens and
// make the displayed (clamped) width the starting point for a drag. The
// compact header (16px padding + 8px gap + two 24px buttons + 4px gap) needs
// 76px, so both bounds stay at or above 80px to keep pin/close reachable.
// Exact values are provisional.
const MAX_WIDTH = 720
const MIN_CONTROL_WIDTH = 80
const MAX_VIEWPORT_FRACTION = 0.35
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
  defaultSize: 384,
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

function onModalOpenChange(open: boolean): void {
  if (!open) store.closePlaceholder()
}
</script>

<template>
  <aside
    v-if="store.isOpen && surface === 'panel'"
    data-test="sop-placeholder-panel"
    aria-label="Sequence of Play"
    class="relative flex h-full shrink-0 flex-col border-l border-border bg-background"
    :style="panelStyle"
  >
    <!-- Right-anchored resize handle: drag left to widen. `touch-none` keeps the
         browser's touch panning from taking over the horizontal drag; it is
         scoped to the handle so panel and reader scrolling are unaffected. -->
    <div
      data-test="sop-placeholder-resize"
      class="absolute top-0 left-0 z-10 h-full w-1 cursor-ew-resize touch-none transition-colors"
      :class="isDragging ? 'bg-primary/40' : 'hover:bg-primary/30'"
      @pointerdown="startResize"
    />

    <!-- Compact header so pin/close stay reachable at the narrowest docked
         width; the title truncates instead of pushing the controls out. -->
    <div
      data-test="sop-panel-header"
      class="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-2"
    >
      <span
        data-test="sop-panel-title"
        class="min-w-0 truncate text-sm font-semibold text-foreground"
      >
        Sequence of Play
      </span>
      <div data-test="sop-panel-controls" class="flex shrink-0 items-center gap-1">
        <button
          data-test="sop-placeholder-pin"
          class="flex h-6 w-6 items-center justify-center rounded transition-colors hover:bg-muted/50"
          :title="appSettings.sopPanelPinned ? 'Unpin panel' : 'Pin panel'"
          @click="togglePinned"
        >
          <PinOff v-if="appSettings.sopPanelPinned" class="h-4 w-4 text-primary" />
          <Pin v-else class="h-4 w-4 text-muted-foreground" />
        </button>
        <button
          data-test="sop-placeholder-close"
          class="flex h-6 w-6 items-center justify-center rounded transition-colors hover:bg-muted/50"
          title="Close"
          @click="store.closePlaceholder()"
        >
          <X class="h-4 w-4 text-muted-foreground" />
        </button>
      </div>
    </div>

    <div
      data-test="sop-placeholder-body"
      class="flex flex-1 items-center justify-center p-6 text-center"
    >
      <p class="text-sm text-muted-foreground">The Sequence of Play viewer will appear here.</p>
    </div>
  </aside>

  <Dialog
    v-else-if="store.isOpen"
    :open="true"
    :unmount-on-hide="false"
    @update:open="onModalOpenChange"
  >
    <DialogContent
      data-test="sop-placeholder-modal"
      :show-close-button="false"
      class="top-0 left-0 flex h-full w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 shadow-none sm:max-w-none"
    >
      <DialogTitle class="sr-only">Sequence of Play</DialogTitle>
      <DialogDescription class="sr-only">Sequence of Play placeholder</DialogDescription>

      <div class="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        <span class="text-sm font-semibold text-foreground">Sequence of Play</span>
        <div class="flex items-center gap-1">
          <button
            data-test="sop-placeholder-pin"
            class="flex h-8 w-8 items-center justify-center rounded transition-colors hover:bg-muted/50"
            :title="appSettings.sopPanelPinned ? 'Unpin panel' : 'Pin panel'"
            @click="togglePinned"
          >
            <PinOff v-if="appSettings.sopPanelPinned" class="h-4 w-4 text-primary" />
            <Pin v-else class="h-4 w-4 text-muted-foreground" />
          </button>
          <button
            data-test="sop-placeholder-close"
            class="flex h-8 w-8 items-center justify-center rounded transition-colors hover:bg-muted/50"
            title="Close"
            @click="store.closePlaceholder()"
          >
            <X class="h-4 w-4 text-muted-foreground" />
          </button>
        </div>
      </div>

      <div
        data-test="sop-placeholder-body"
        class="flex flex-1 items-center justify-center p-6 text-center"
      >
        <p class="text-sm text-muted-foreground">The Sequence of Play viewer will appear here.</p>
      </div>
    </DialogContent>
  </Dialog>
</template>
