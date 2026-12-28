import { computed, nextTick, ref, useId, watch } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { onClickOutside } from '@vueuse/core'

/** Configuration for the shared searchable combobox interaction. */
export interface SearchableComboboxOptions<T> {
  /** Build filtered options in display order for the current query. */
  options: (query: string) => readonly T[]
  /** Stable value used to compare an option with the current selection. */
  optionValue: (option: T) => string | null
  /** Current selected value, or null when nothing is selected. */
  selectedValue: () => string | null
  /** Disable opening, typing, clear, and keyboard interaction. */
  disabled?: () => boolean
  /** Reactive source whose change clamps the active option while the list is open. */
  watchSource?: () => unknown
  /** Called after an option is chosen from a click or keyboard selection. */
  onSelect: (option: T) => void
}

/** Shared state and handlers for searchable combobox participants. */
export interface SearchableCombobox<T> {
  rootRef: Ref<HTMLElement | null>
  isOpen: Ref<boolean>
  query: Ref<string>
  activeIndex: Ref<number>
  baseId: string
  listboxId: string
  activeOptionId: ComputedRef<string | undefined>
  optionId: (index: number) => string
  initialActiveIndex: () => number
  scrollActiveIntoView: () => void
  openList: () => void
  closeList: () => void
  onInput: (event: Event) => void
  onKeydown: (event: KeyboardEvent) => void
  chooseOption: (option: T) => void
  onRootClick: () => void
}

/**
 * Shared combobox state machine for anchored searchable pickers: open/close,
 * query, active highlight, keyboard navigation, outside-click close, and
 * active-option scrolling. Callers supply their filtered options and selection
 * emit so picker-specific markup and labels stay local.
 */
export function useSearchableCombobox<T>(
  config: SearchableComboboxOptions<T>,
): SearchableCombobox<T> {
  const baseId = useId()
  const listboxId = `${baseId}-listbox`
  const rootRef = ref<HTMLElement | null>(null)
  const isOpen = ref(false)
  const query = ref('')
  const activeIndex = ref(-1)

  const disabled = (): boolean => config.disabled?.() ?? false
  const options = (): readonly T[] => config.options(query.value)

  const activeOptionId = computed<string | undefined>(() => {
    if (!isOpen.value || activeIndex.value < 0) return undefined
    if (activeIndex.value >= options().length) return undefined
    return optionId(activeIndex.value)
  })

  function optionId(index: number): string {
    return `${baseId}-option-${index}`
  }

  function initialActiveIndex(): number {
    const currentOptions = options()
    if (currentOptions.length === 0) return -1
    const selected = config.selectedValue()
    const selectedIndex = currentOptions.findIndex(
      (option) => config.optionValue(option) === selected,
    )
    return selectedIndex >= 0 ? selectedIndex : 0
  }

  function scrollActiveIntoView(): void {
    if (activeIndex.value < 0) return
    void nextTick(() => {
      const options = rootRef.value?.querySelectorAll<HTMLElement>('[role="option"]')
      options?.[activeIndex.value]?.scrollIntoView?.({ block: 'nearest' })
    })
  }

  function openList(): void {
    if (disabled() || isOpen.value) return
    query.value = ''
    isOpen.value = true
    activeIndex.value = initialActiveIndex()
    scrollActiveIntoView()
  }

  function closeList(): void {
    isOpen.value = false
    query.value = ''
    activeIndex.value = -1
  }

  function onInput(event: Event): void {
    if (disabled()) return
    query.value = (event.target as HTMLInputElement).value
    isOpen.value = true
    activeIndex.value = options().length > 0 ? 0 : -1
    scrollActiveIntoView()
  }

  function moveActive(delta: 1 | -1): void {
    const count = options().length
    if (count === 0) {
      activeIndex.value = -1
      return
    }
    if (activeIndex.value < 0) {
      activeIndex.value = delta > 0 ? 0 : count - 1
    } else {
      activeIndex.value = (activeIndex.value + delta + count) % count
    }
    scrollActiveIntoView()
  }

  function chooseOption(option: T): void {
    closeList()
    config.onSelect(option)
  }

  function onKeydown(event: KeyboardEvent): void {
    if (disabled()) return
    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault()
        if (!isOpen.value) {
          openList()
        } else {
          moveActive(1)
        }
        break
      }
      case 'ArrowUp': {
        event.preventDefault()
        if (!isOpen.value) {
          openList()
          const count = options().length
          activeIndex.value = count > 0 ? count - 1 : -1
          scrollActiveIntoView()
        } else {
          moveActive(-1)
        }
        break
      }
      case 'Enter': {
        if (!isOpen.value) {
          event.preventDefault()
          openList()
          break
        }
        const option = options()[activeIndex.value]
        if (option) {
          event.preventDefault()
          chooseOption(option)
        }
        break
      }
      case 'Escape': {
        if (isOpen.value) {
          event.preventDefault()
          event.stopPropagation()
          closeList()
        }
        break
      }
      case 'Tab': {
        if (isOpen.value) closeList()
        break
      }
    }
  }

  function onRootClick(): void {
    if (!isOpen.value) openList()
  }

  onClickOutside(rootRef, () => {
    if (isOpen.value) closeList()
  })

  watch(disabled, (value) => {
    if (value) closeList()
  })

  watch(config.watchSource ?? (() => config.options('')), () => {
    if (!isOpen.value) return
    const count = options().length
    if (count === 0) {
      activeIndex.value = -1
    } else if (activeIndex.value >= count || activeIndex.value < 0) {
      activeIndex.value = 0
    }
  })

  return {
    rootRef,
    isOpen,
    query,
    activeIndex,
    baseId,
    listboxId,
    activeOptionId,
    optionId,
    initialActiveIndex,
    scrollActiveIntoView,
    openList,
    closeList,
    onInput,
    onKeydown,
    chooseOption,
    onRootClick,
  }
}
