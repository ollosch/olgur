import { nextTick, onMounted, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

export const DEFAULT_PANEL_ENTRY_SELECTOR = '[data-panel-entry]'

/** One disabled-entry rule shared by every left-panel tab. */
export function isPanelEntryDisabled(entry: HTMLElement): boolean {
  return (
    (entry as HTMLButtonElement).disabled === true ||
    entry.getAttribute('aria-disabled') === 'true'
  )
}

/** Eligible (enabled) panel entries inside `container`, in DOM order. */
export function panelEntries(
  container: HTMLElement | null | undefined,
  selector: string = DEFAULT_PANEL_ENTRY_SELECTOR,
): HTMLElement[] {
  if (!container) return []
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (entry) => !isPanelEntryDisabled(entry),
  )
}

export interface UsePanelFocusOptions {
  /** Element containing the tab's entries or focus target. */
  container: Ref<HTMLElement | null>
  /** Whether the tab is the visible focus target. Omit to handle activation directly. */
  active?: MaybeRefOrGetter<boolean>
  /** Selector for eligible navigation entries. Defaults to `[data-panel-entry]`. */
  entrySelector?: string
  /** Selector focused on activation; defaults to the first eligible entry. */
  focusSelector?: string
}

export interface UsePanelFocusReturn {
  /** Focus the first eligible entry. Returns the focused element, if any. */
  focusFirst: () => HTMLElement | null
  /** Focus the first eligible entry matching `predicate`. */
  focusEntry: (predicate: (entry: HTMLElement) => boolean) => HTMLElement | null
  /** Wrapped ArrowUp/ArrowDown navigation over eligible entries. */
  onKeyDown: (event: KeyboardEvent) => void
}

/**
 * One panel-focus/navigation owner for the left-panel tabs. It discovers
 * eligible entries (excluding disabled and aria-disabled entries), focuses the
 * first entry or configured focus target on activation, and wraps ArrowUp /
 * ArrowDown navigation between entries.
 */
export function usePanelFocus(options: UsePanelFocusOptions): UsePanelFocusReturn {
  const entrySelector = options.entrySelector ?? DEFAULT_PANEL_ENTRY_SELECTOR

  function entries(): HTMLElement[] {
    return panelEntries(options.container.value, entrySelector)
  }

  function focusFirst(): HTMLElement | null {
    const first = entries()[0] ?? null
    first?.focus()
    return first
  }

  function focusEntry(predicate: (entry: HTMLElement) => boolean): HTMLElement | null {
    const target = entries().find(predicate) ?? null
    target?.focus()
    return target
  }

  function focusActivationTarget(): HTMLElement | null {
    if (options.focusSelector) {
      const target = options.container.value?.querySelector<HTMLElement>(options.focusSelector)
      if (!target || isPanelEntryDisabled(target)) return null
      target.focus()
      return target
    }
    return focusFirst()
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    const items = entries()
    if (items.length === 0) return

    const current = document.activeElement as HTMLElement | null
    const index = current ? items.indexOf(current) : -1
    event.preventDefault()

    if (event.key === 'ArrowUp') {
      const target = index > 0 ? items[index - 1] : items[items.length - 1]
      target?.focus()
    } else {
      const target = index >= 0 && index < items.length - 1 ? items[index + 1] : items[0]
      target?.focus()
    }
  }

  async function focusOnActivation(): Promise<void> {
    // Tab panels may mount a few ticks after activation (e.g. Tree content in
    // a tab-presence wrapper). Keep retrying briefly, and never steal focus
    // from a specific focus request that already focused inside the container.
    for (let attempt = 0; attempt < 4; attempt++) {
      await nextTick()
      const container = options.container.value
      if (container && container.contains(document.activeElement)) return
      if (focusActivationTarget() !== null) return
    }
  }

  if (options.active !== undefined) {
    const active = options.active
    onMounted(() => {
      if (toValue(active)) focusActivationTarget()
    })
    watch(
      () => toValue(active),
      async (isActive) => {
        if (!isActive) return
        await focusOnActivation()
      },
    )
  }

  return { focusFirst, focusEntry, onKeyDown }
}
