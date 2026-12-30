import { toValue, type MaybeRefOrGetter } from 'vue'
import { storeToRefs } from 'pinia'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useLeftPanelStore, type LeftPanelSurface } from '@/stores/leftPanel'
import { useResizablePanel, type ResizablePanelReturn } from '@/composables/useResizablePanel'
import {
  LEFT_PANEL_DEFAULT_WIDTH,
  resolveLeftOverlayBounds,
  resolvePanelWidths,
  type PanelWidthBounds,
} from '@/lib/panelWidths'

export type { LeftPanelSurface }

/**
 * Left panel resizing owned once by the left-panel shell for both the docked
 * panel and the small-screen overlay. Both surfaces bind to the store's
 * remembered width, so dragging either updates the other and the chosen width
 * survives pin/unpin transitions. The surface may change reactively, e.g. when
 * the panel is pinned, so the displayed width re-clamps to the active bounds.
 *
 * The docked surface shares viewport space with the center (minimum 100px) and
 * the docked right tool panel; the overlay floats over content and does not
 * consume center width, so it uses its own viewport bounds.
 */
export function useLeftPanelResize(
  surface: MaybeRefOrGetter<LeftPanelSurface> = 'docked',
): ResizablePanelReturn {
  const store = useLeftPanelStore()
  const gameDataPanel = useGameDataPanelStore()
  const { panelWidth } = storeToRefs(store)

  function currentSurface(): LeftPanelSurface {
    return toValue(surface)
  }

  function currentBounds(): PanelWidthBounds {
    if (currentSurface() === 'overlay') {
      return resolveLeftOverlayBounds(window.innerWidth)
    }
    return resolvePanelWidths({
      viewportWidth: window.innerWidth,
      leftWidth: panelWidth.value,
      leftDocked: true,
      rightDocked: gameDataPanel.rightPanelDocked,
    }).left
  }

  return useResizablePanel({
    storageKey: 'panel-left-width',
    size: panelWidth,
    defaultSize: LEFT_PANEL_DEFAULT_WIDTH,
    min: () => currentBounds().min,
    max: () => currentBounds().max,
    direction: 'horizontal',
  })
}
