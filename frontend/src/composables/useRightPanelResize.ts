import { toValue, type MaybeRefOrGetter } from 'vue'
import { storeToRefs } from 'pinia'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useResizablePanel, type ResizablePanelReturn } from '@/composables/useResizablePanel'
import {
  resolvePanelWidths,
  RIGHT_PANEL_DEFAULT_WIDTH,
  type PanelWidthBounds,
} from '@/lib/panelWidths'

/**
 * Right tool panel resizing backed by the one shared `gameDataPanel.panelWidth`
 * remembered across all Tools (`panel-right-width`). The docked surface is
 * viewport- and left-panel-clamped so the center keeps its minimum width; the
 * modal surface does not consume center width.
 */
export function useRightPanelResize(
  docked: MaybeRefOrGetter<boolean> = true,
): ResizablePanelReturn {
  const gameDataPanel = useGameDataPanelStore()
  const leftPanel = useLeftPanelStore()
  const { panelWidth } = storeToRefs(gameDataPanel)

  function currentBounds(): PanelWidthBounds {
    return resolvePanelWidths({
      viewportWidth: window.innerWidth,
      leftWidth: leftPanel.panelWidth,
      leftDocked: leftPanel.visibility === 'side',
      rightDocked: toValue(docked),
    }).right
  }

  return useResizablePanel({
    storageKey: 'panel-right-width',
    size: panelWidth,
    defaultSize: RIGHT_PANEL_DEFAULT_WIDTH,
    min: () => currentBounds().min,
    max: () => currentBounds().max,
    direction: 'horizontal',
    inverted: true,
  })
}
