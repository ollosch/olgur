import { evaluateMediaQuery } from './helpers/responsiveMedia'

/**
 * jsdom has no `window.matchMedia`. Components use media queries for the
 * responsive panel breakpoints, so provide a default implementation that
 * evaluates the same range/min/max forms against `window.innerWidth`.
 *
 * Viewport tests that need change notifications replace this with
 * `installViewportMatchMedia`, which also drives `innerWidth`; `unstubAllGlobals`
 * restores this default afterwards.
 */
function createMediaQueryList(query: string): MediaQueryList {
  return {
    get media(): string {
      return query
    },
    get matches(): boolean {
      return evaluateMediaQuery(query, window.innerWidth)
    },
    onchange: null,
    addEventListener: (): void => {},
    removeEventListener: (): void => {},
    addListener: (): void => {},
    removeListener: (): void => {},
    dispatchEvent: (): boolean => true,
  } as MediaQueryList
}

if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => createMediaQueryList(query),
  })
}

if (typeof Element !== 'undefined' && typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = (): void => {}
}
