import { toValue, type MaybeRefOrGetter } from 'vue'
import { storeToRefs } from 'pinia'
import { useLeftPanelStore, type LeftPanelSurface } from '@/stores/leftPanel'
import { useResizablePanel, type ResizablePanelReturn } from '@/composables/useResizablePanel'

export type { LeftPanelSurface }

const MIN_WIDTH = 200
const MAX_WIDTH = 480
const DOCKED_MIN_VIEWPORT_FRACTION = 0.25
const DOCKED_MAX_VIEWPORT_FRACTION = 0.35
const OVERLAY_MAX_VIEWPORT_FRACTION = 0.9

/**
 * Left panel resizing owned once by the left-panel shell for both the docked
 * panel and the small-screen overlay. Both surfaces bind to the store's
 * remembered width, so dragging either updates the other and the chosen width
 * survives pin/unpin transitions. The surface may change reactively, e.g. when
 * the panel is pinned, so the displayed width re-clamps to the active bounds.
 *
 * The docked surface is viewport-capped so a pinned panel leaves usable Rule
 * space (including when both panels are pinned). The overlay covers the Rules
 * instead of sharing space, so it may use most of the viewport and stay wide
 * enough for its tabs and pin/close controls. Exact values are provisional.
 */
export function useLeftPanelResize(
  surface: MaybeRefOrGetter<LeftPanelSurface> = 'docked',
): ResizablePanelReturn {
  const store = useLeftPanelStore()
  const { panelWidth } = storeToRefs(store)

  function currentSurface(): LeftPanelSurface {
    return toValue(surface)
  }

  function maxWidth(): number {
    const fraction =
      currentSurface() === 'overlay'
        ? OVERLAY_MAX_VIEWPORT_FRACTION
        : DOCKED_MAX_VIEWPORT_FRACTION
    return Math.min(MAX_WIDTH, Math.round(window.innerWidth * fraction))
  }

  function minWidth(): number {
    if (currentSurface() === 'overlay') return Math.min(MIN_WIDTH, maxWidth())
    return Math.min(MIN_WIDTH, Math.round(window.innerWidth * DOCKED_MIN_VIEWPORT_FRACTION))
  }

  return useResizablePanel({
    storageKey: 'panel-left-width',
    size: panelWidth,
    defaultSize: 288,
    min: minWidth,
    max: maxWidth,
    direction: 'horizontal',
  })
}
