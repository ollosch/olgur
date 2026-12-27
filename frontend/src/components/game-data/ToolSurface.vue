<script setup lang="ts">
import {
  computed,
  defineComponent,
  h,
  onBeforeUnmount,
  watch,
  type PropType,
} from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { Pin, PinOff, X } from '@lucide/vue'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'
import { useResizablePanel } from '@/composables/useResizablePanel'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'

export type ToolSurfaceKind =
  | 'sop'
  | 'table'
  | 'formation-manager'
  | 'terrain-chart'
  | 'tank'

const TOOL_DESCRIPTIONS: Record<ToolSurfaceKind, string> = {
  sop: 'Sequence of Play',
  table: 'Table',
  'formation-manager': 'Formation Manager',
  'terrain-chart': 'Terrain Effects Chart',
  tank: 'Tank Tool',
}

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

function onModalOpenChange(open: boolean): void {
  if (!open) emit('close')
}

const ToolSurfaceHeader = defineComponent({
  name: 'ToolSurfaceHeader',
  props: {
    title: { type: String, required: true },
    pinned: { type: Boolean, required: true },
    compact: { type: Boolean, default: false },
    tool: { type: String as PropType<ToolSurfaceKind>, required: true },
  },
  emits: ['toggle-pinned', 'close'],
  setup(headerProps, { emit: emitHeader }) {
    return () => {
      const buttonSize = headerProps.compact ? 'h-6 w-6' : 'h-8 w-8'

      return h(
        'div',
        {
          'data-test': `${headerProps.tool}-panel-header`,
          class: headerProps.compact
            ? 'flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-2'
            : 'flex h-12 shrink-0 items-center justify-between border-b border-border px-4',
        },
        [
          h(
            'span',
            {
              'data-test': `${headerProps.tool}-panel-title`,
              class: headerProps.compact
                ? 'min-w-0 truncate text-sm font-semibold text-foreground'
                : 'text-sm font-semibold text-foreground',
            },
            headerProps.title,
          ),
          h(
            'div',
            {
              'data-test': `${headerProps.tool}-panel-controls`,
              class: headerProps.compact
                ? 'flex shrink-0 items-center gap-1'
                : 'flex items-center gap-1',
            },
            [
              h(
                'button',
                {
                  'data-test': `${headerProps.tool}-panel-pin`,
                  class: `flex ${buttonSize} items-center justify-center rounded transition-colors hover:bg-muted/50`,
                  title: headerProps.pinned ? 'Unpin panel' : 'Pin panel',
                  onClick: () => emitHeader('toggle-pinned'),
                },
                [
                  headerProps.pinned
                    ? h(PinOff, { class: 'h-4 w-4 text-primary' })
                    : h(Pin, { class: 'h-4 w-4 text-muted-foreground' }),
                ],
              ),
              h(
                'button',
                {
                  'data-test': `${headerProps.tool}-panel-close`,
                  class: `flex ${buttonSize} items-center justify-center rounded transition-colors hover:bg-muted/50`,
                  title: 'Close',
                  onClick: () => emitHeader('close'),
                },
                [h(X, { class: 'h-4 w-4 text-muted-foreground' })],
              ),
            ],
          ),
        ],
      )
    }
  },
})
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

    <!-- Compact header so pin/close stay reachable at the narrowest docked
         width; the title truncates instead of pushing the controls out. -->
    <ToolSurfaceHeader
      :title="title"
      :pinned="appSettings.sopPanelPinned"
      :tool="props.tool"
      compact
      @toggle-pinned="togglePinned"
      @close="emit('close')"
    />

    <div
      :data-test="`${props.tool}-panel-body`"
      class="min-h-0 flex flex-1 flex-col overflow-hidden"
    >
      <slot />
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

      <ToolSurfaceHeader
        :title="title"
        :pinned="appSettings.sopPanelPinned"
        :tool="props.tool"
        @toggle-pinned="togglePinned"
        @close="emit('close')"
      />

      <div
        :data-test="`${props.tool}-panel-body`"
        class="min-h-0 flex flex-1 flex-col overflow-hidden"
      >
        <slot />
      </div>
    </DialogContent>
  </Dialog>
</template>
