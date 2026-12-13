import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'

const GAP = 4
const MORE_BTN_WIDTH = 40

export interface OverflowResult {
  visibleBookmarkIds: string[]
  hiddenBookmarkIds: string[]
}

/**
 * Pure sizing decision for the toolbar bookmark group. Fits bookmark buttons
 * left-to-right, reserving the group's "More" button width when the group
 * overflows. The rightmost bookmarks overflow into the dropdown.
 */
export function computeOverflow(
  bookmarkIds: string[],
  bookmarkWidths: Map<string, number>,
  available: number,
): OverflowResult {
  const bookmarkW = (id: string | undefined): number =>
    id === undefined ? 0 : (bookmarkWidths.get(id) ?? 0)

  let used = 0
  let bookmarkN = 0
  for (let i = 0; i < bookmarkIds.length; i++) {
    const width = bookmarkW(bookmarkIds[i]) + GAP
    if (used + width <= available) {
      used += width
      bookmarkN++
    } else {
      break
    }
  }

  if (bookmarkN < bookmarkIds.length) {
    bookmarkN = 0
    used = 0
    const budget = available - MORE_BTN_WIDTH - GAP
    for (let i = 0; i < bookmarkIds.length; i++) {
      const width = bookmarkW(bookmarkIds[i]) + GAP
      if (used + width <= budget) {
        used += width
        bookmarkN++
      } else {
        break
      }
    }
  }

  return {
    visibleBookmarkIds: bookmarkIds.slice(0, bookmarkN),
    hiddenBookmarkIds: bookmarkIds.slice(bookmarkN),
  }
}

export function useToolbarOverflow(bookmarkItems: Readonly<Ref<readonly { id: string }[]>>) {
  const containerRef = ref<HTMLElement | null>(null)
  const bookmarkEls = new Map<string, HTMLElement>()
  const bookmarkWidths = new Map<string, number>()

  const allBookmarkIds = (): string[] => bookmarkItems.value.map((b) => b.id)

  const result = ref<OverflowResult>({
    visibleBookmarkIds: allBookmarkIds(),
    hiddenBookmarkIds: [],
  })

  function registerBookmark(id: string) {
    return (el: unknown): void => {
      if (el instanceof HTMLElement) bookmarkEls.set(id, el)
      else bookmarkEls.delete(id)
    }
  }

  function measureWidths(): void {
    bookmarkWidths.clear()
    for (const [id, el] of bookmarkEls) {
      if (el.isConnected) bookmarkWidths.set(id, el.offsetWidth)
    }
  }

  function compute(): void {
    const el = containerRef.value
    if (!el) return
    const hasItems = bookmarkItems.value.length > 0
    const hasWidths = bookmarkWidths.size > 0
    if (hasItems && !hasWidths) return
    result.value = computeOverflow(allBookmarkIds(), bookmarkWidths, el.clientWidth)
  }

  let observer: ResizeObserver | null = null

  onMounted(() => {
    const el = containerRef.value
    if (el && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => compute())
      observer.observe(el)
    }
    nextTick(() => {
      measureWidths()
      compute()
    })
  })

  onBeforeUnmount(() => observer?.disconnect())

  watch(
    bookmarkItems,
    () => {
      result.value = {
        visibleBookmarkIds: allBookmarkIds(),
        hiddenBookmarkIds: [],
      }
      nextTick(() => {
        measureWidths()
        compute()
      })
    },
    { deep: true },
  )

  return {
    containerRef,
    registerBookmark,
    visibleBookmarkIds: computed(() => result.value.visibleBookmarkIds),
    hiddenBookmarkIds: computed(() => result.value.hiddenBookmarkIds),
  }
}
