import { computed, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { loadNumber, saveItem } from '@/lib/storage'

export interface ResizablePanelOptions {
  /** localStorage key used to persist the panel size. */
  storageKey: string
  /** Initial size in px when nothing is stored yet. Accepts a function for dynamic defaults. */
  defaultSize: number | (() => number)
  /** Minimum size in px. Accepts a function for dynamic values (e.g. viewport-relative). */
  min: number | (() => number)
  /** Maximum size in px. Accepts a function for dynamic values (e.g. viewport-relative). */
  max: number | (() => number)
  /** Axis of the resize: 'horizontal' for width, 'vertical' for height. */
  direction: 'horizontal' | 'vertical'
  /**
   * When true, dragging in the *negative* axis direction grows the panel.
   * Use this for right-anchored panels (drag left → wider) and
   * top-edge handles on bottom panels (drag up → taller).
   * Defaults to false.
   */
  inverted?: boolean
  /**
   * Optional size owned outside the composable (for example store state shared
   * by two surfaces of the same panel). When provided, the caller owns the
   * initial value and this composable updates and persists it.
   */
  size?: Ref<number>
}

export interface ResizablePanelReturn {
  /** Logical (remembered) size. */
  size: Ref<number>
  /** Size clamped to the current min/max, suitable for rendering. */
  displaySize: Ref<number>
  isDragging: Ref<boolean>
  startResize: (event: PointerEvent) => void
}

function resolve(val: number | (() => number)): number {
  return typeof val === 'function' ? val() : val
}

export function useResizablePanel(options: ResizablePanelOptions): ResizablePanelReturn {
  const { storageKey, direction, inverted = false } = options

  const size = options.size ?? ref(loadNumber(storageKey, resolve(options.defaultSize)))
  const isDragging = ref(false)

  // Track the viewport so viewport-relative min/max functions are re-evaluated
  // when the window resizes, and the rendered width stays inside its bounds.
  const viewportWidth = ref(window.innerWidth)

  const displaySize = computed(() => {
    void viewportWidth.value
    return Math.max(resolve(options.min), Math.min(size.value, resolve(options.max)))
  })

  let dragStartPos = 0
  let dragStartSize = 0

  function onViewportResize(): void {
    viewportWidth.value = window.innerWidth
  }

  function onMove(e: PointerEvent): void {
    if (!isDragging.value) return
    const currentPos = direction === 'horizontal' ? e.clientX : e.clientY
    const delta = inverted ? dragStartPos - currentPos : currentPos - dragStartPos
    size.value = Math.max(
      resolve(options.min),
      Math.min(dragStartSize + delta, resolve(options.max)),
    )
  }

  function onEnd(): void {
    isDragging.value = false
    saveItem(storageKey, String(size.value))
    document.removeEventListener('pointermove', onMove)
    document.removeEventListener('pointerup', onEnd)
    document.removeEventListener('pointercancel', onEnd)
    document.body.style.userSelect = ''
    document.body.style.cursor = ''
  }

  function startResize(e: PointerEvent): void {
    isDragging.value = true
    dragStartPos = direction === 'horizontal' ? e.clientX : e.clientY
    // Start from the width actually on screen so a viewport-shrunk panel does
    // not jump from an invisible larger remembered width on the first move.
    dragStartSize = displaySize.value
    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onEnd)
    // Touch gestures can be interrupted without a pointerup (for example when
    // the browser takes over the gesture or the pointer is lost).
    document.addEventListener('pointercancel', onEnd)
    document.body.style.userSelect = 'none'
    document.body.style.cursor = direction === 'horizontal' ? 'ew-resize' : 'ns-resize'
  }

  onMounted(() => window.addEventListener('resize', onViewportResize))

  onBeforeUnmount(() => {
    window.removeEventListener('resize', onViewportResize)
    document.removeEventListener('pointermove', onMove)
    document.removeEventListener('pointerup', onEnd)
    document.removeEventListener('pointercancel', onEnd)

    // A surface can unmount while a drag is still in progress (closing a panel
    // or crossing a responsive breakpoint). Release the drag and restore the
    // document styles that startResize set, otherwise the resize cursor and
    // disabled text selection outlive the panel.
    if (isDragging.value) {
      isDragging.value = false
      document.body.style.userSelect = ''
      document.body.style.cursor = ''
    }
  })

  return { size, displaySize, isDragging, startResize }
}
