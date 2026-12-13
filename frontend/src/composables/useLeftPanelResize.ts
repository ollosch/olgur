import { storeToRefs } from 'pinia'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useResizablePanel, type ResizablePanelReturn } from '@/composables/useResizablePanel'

const MIN_WIDTH = 200
const MAX_WIDTH = 480
const DOCKED_MIN_VIEWPORT_FRACTION = 0.25
const DOCKED_MAX_VIEWPORT_FRACTION = 0.35
const OVERLAY_MAX_VIEWPORT_FRACTION = 0.9

export type LeftPanelSurface = 'docked' | 'overlay'

/**
 * Left panel resizing shared by the docked panel and the small-screen overlay.
 * Both surfaces bind to the store's remembered width, so dragging either one
 * updates the other and the chosen width survives pin/unpin transitions.
 *
 * The docked surface is viewport-capped so a pinned panel leaves usable Rule
 * space (including when both panels are pinned). The overlay covers the Rules
 * instead of sharing space, so it may use most of the viewport and stay wide
 * enough for its tabs and pin/close controls. Exact values are provisional.
 */
export function useLeftPanelResize(surface: LeftPanelSurface = 'docked'): ResizablePanelReturn {
  const store = useLeftPanelStore()
  const { panelWidth } = storeToRefs(store)

  function maxWidth(): number {
    const fraction =
      surface === 'overlay' ? OVERLAY_MAX_VIEWPORT_FRACTION : DOCKED_MAX_VIEWPORT_FRACTION
    return Math.min(MAX_WIDTH, Math.round(window.innerWidth * fraction))
  }

  function minWidth(): number {
    if (surface === 'overlay') return Math.min(MIN_WIDTH, maxWidth())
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
