import { nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { computeFloatingPlacement } from '@/lib/popupPlacement'

export interface UseAnchoredPopoverOptions {
  open: () => boolean
  anchor: () => HTMLElement | null
  panel: Ref<HTMLElement | null>
  panelSelector?: string
  width: number
  heightEstimate: number
  onDismiss: () => void
}

/**
 * Shared portal positioning and outside-click dismissal for click-toggled
 * anchored overlays (such as the SOP settings dialog). Rule-link hover popups
 * keep their own interaction-store state and timers.
 */
export function useAnchoredPopover(options: UseAnchoredPopoverOptions) {
  const style = ref<Record<string, string>>({})

  function updatePlacement(): void {
    if (!options.open()) return
    const anchor = options.anchor()
    if (!anchor) return

    const viewport = { width: window.innerWidth, height: window.innerHeight }
    const placement = computeFloatingPlacement(anchor.getBoundingClientRect(), viewport, {
      width: options.width,
      heightEstimate: options.heightEstimate,
    })
    style.value = {
      position: 'fixed',
      left: `${placement.x}px`,
      width: `${placement.width}px`,
      ...(placement.above
        ? { bottom: `${viewport.height - placement.y}px` }
        : { top: `${placement.y}px` }),
      maxHeight: `${placement.maxHeight}px`,
    }
  }

  function onViewportResize(): void {
    updatePlacement()
  }

  function onDocumentClick(event: MouseEvent): void {
    if (!options.open()) return
    const target = event.target
    if (!(target instanceof Node)) return
    if (options.panel.value?.contains(target)) return
    if (
      options.panelSelector &&
      target instanceof Element &&
      target.closest(options.panelSelector)
    ) {
      return
    }
    if (options.anchor()?.contains(target)) return
    options.onDismiss()
  }

  watch(options.open, async (open) => {
    if (!open) return
    updatePlacement()
    await nextTick()
    updatePlacement()
  })

  onMounted(() => {
    updatePlacement()
    window.addEventListener('resize', onViewportResize)
    document.addEventListener('click', onDocumentClick, true)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('resize', onViewportResize)
    document.removeEventListener('click', onDocumentClick, true)
  })

  return { style, updatePlacement }
}
