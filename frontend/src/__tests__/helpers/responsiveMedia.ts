import { onTestFinished, vi } from 'vitest'

/** Viewport width above which the SOP placeholder docks as a right panel. */
export const SOP_PANEL_MIN_WIDTH = 1500

const initialInnerWidth = window.innerWidth

interface ViewportMatches {
  queries: string[]
  setWidth: (width: number) => void
}

function compare(width: number, operator: string, value: number): boolean {
  switch (operator) {
    case '<':
      return width < value
    case '<=':
      return width <= value
    case '>':
      return width > value
    default:
      return width >= value
  }
}

/**
 * Evaluate the media-query forms used by the app. Strict range comparisons are
 * used for fractional-width boundaries such as 1500.5px.
 */
export function evaluateMediaQuery(query: string, width: number): boolean {
  const range = query.match(/\(\s*width\s*(<=|>=|<|>)\s*(-?\d+(?:\.\d+)?)px\s*\)/i)
  if (range) return compare(width, range[1]!, Number(range[2]))

  const minWidth = query.match(/\(\s*min-width:\s*(-?\d+(?:\.\d+)?)px\s*\)/i)
  if (minWidth) return width >= Number(minWidth[1])

  const maxWidth = query.match(/\(\s*max-width:\s*(-?\d+(?:\.\d+)?)px\s*\)/i)
  if (maxWidth) return width <= Number(maxWidth[1])

  return false
}

function setWindowWidth(width: number): void {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  })
}

/**
 * Install a controllable viewport for viewport tests. One width drives every
 * viewport signal the app reads: `window.innerWidth`, the `resize` event, and
 * `window.matchMedia`. The fake records each media query, evaluates it against
 * the current width, and supports the `change` listener that `useMediaQuery`
 * relies on. Driving all signals together keeps layout and shortcut tests on
 * the same viewport instead of letting them disagree.
 */
export function installViewportMatchMedia(initialWidth: number): ViewportMatches {
  let width = initialWidth
  setWindowWidth(width)
  onTestFinished(() => setWindowWidth(initialInnerWidth))
  const queries: string[] = []
  const mediaQueryLists = new Set<{
    query: string
    listeners: Set<(event: MediaQueryListEvent) => void>
  }>()

  function createMediaQueryList(query: string) {
    queries.push(query)
    const entry = { query, listeners: new Set<(event: MediaQueryListEvent) => void>() }
    mediaQueryLists.add(entry)

    return {
      get media(): string {
        return query
      },
      get matches(): boolean {
        return evaluateMediaQuery(query, width)
      },
      onchange: null,
      addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void): void => {
        entry.listeners.add(listener)
      },
      removeEventListener: (
        _type: string,
        listener: (event: MediaQueryListEvent) => void,
      ): void => {
        entry.listeners.delete(listener)
      },
      addListener: (listener: (event: MediaQueryListEvent) => void): void => {
        entry.listeners.add(listener)
      },
      removeListener: (listener: (event: MediaQueryListEvent) => void): void => {
        entry.listeners.delete(listener)
      },
      dispatchEvent: (): boolean => true,
    }
  }

  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => createMediaQueryList(query)),
  )

  return {
    queries,
    setWidth(nextWidth: number): void {
      width = nextWidth
      setWindowWidth(width)
      window.dispatchEvent(new Event('resize'))
      for (const entry of mediaQueryLists) {
        const event = {
          matches: evaluateMediaQuery(entry.query, width),
        } as MediaQueryListEvent
        for (const listener of entry.listeners) listener(event)
      }
    },
  }
}
