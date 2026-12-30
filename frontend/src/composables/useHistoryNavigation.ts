import { onScopeDispose, ref, type Ref } from 'vue'
import type { Router } from 'vue-router'

type NavigationKind = 'push' | 'replace' | 'traverse'

interface RouterHistoryTracker {
  entries: string[]
  index: number
  canGoForward: Ref<boolean>
  pendingKind: NavigationKind | null
  pendingDelta: number
}

const trackers = new WeakMap<Router, RouterHistoryTracker>()

function readBrowserForward(router: Router): boolean | null {
  const state = router.options.history.state
  if (!('forward' in state)) return null
  return Boolean(state.forward)
}

function computeCanGoForward(router: Router, tracker: RouterHistoryTracker): boolean {
  const browserForward = readBrowserForward(router)
  if (browserForward !== null) return browserForward
  return tracker.index < tracker.entries.length - 1
}

function syncTracker(
  tracker: RouterHistoryTracker,
  path: string,
  kind: NavigationKind | null,
  delta: number,
): void {
  if (kind === 'replace') {
    tracker.entries[tracker.index] = path
    return
  }

  if (kind === 'traverse' && delta < 0) {
    if (tracker.entries[tracker.index] === path) return
    if (tracker.index > 0 && tracker.entries[tracker.index - 1] === path) {
      tracker.index -= 1
    } else {
      tracker.entries = [path, ...tracker.entries.slice(tracker.index)]
      tracker.index = 0
    }
    return
  }

  if (kind === 'traverse' && delta > 0) {
    if (tracker.entries[tracker.index] === path) return
    if (tracker.index < tracker.entries.length - 1 && tracker.entries[tracker.index + 1] === path) {
      tracker.index += 1
    } else {
      tracker.entries = [...tracker.entries.slice(0, tracker.index + 1), path]
      tracker.index = tracker.entries.length - 1
    }
    return
  }

  if (kind !== 'push' && tracker.entries[tracker.index] === path) return

  tracker.entries = [...tracker.entries.slice(0, tracker.index + 1), path]
  tracker.index = tracker.entries.length - 1
}

function instrumentHistory(router: Router, tracker: RouterHistoryTracker): void {
  const history = router.options.history
  const originalPush = history.push.bind(history)
  const originalReplace = history.replace.bind(history)
  const originalGo = history.go.bind(history)

  history.push = (to, data) => {
    tracker.pendingKind = 'push'
    tracker.pendingDelta = 0
    originalPush(to, data)
  }

  history.replace = (to, data) => {
    tracker.pendingKind = 'replace'
    tracker.pendingDelta = 0
    originalReplace(to, data)
  }

  history.go = (delta, triggerListeners) => {
    if (triggerListeners !== false) {
      tracker.pendingKind = 'traverse'
      tracker.pendingDelta = delta
    }
    originalGo(delta, triggerListeners)
  }
}

function getTracker(router: Router): RouterHistoryTracker {
  let tracker = trackers.get(router)
  if (tracker) return tracker

  tracker = {
    entries: [router.currentRoute.value.fullPath],
    index: 0,
    canGoForward: ref(false),
    pendingKind: null,
    pendingDelta: 0,
  }
  tracker.canGoForward.value = computeCanGoForward(router, tracker)
  trackers.set(router, tracker)

  if (readBrowserForward(router) === null) {
    instrumentHistory(router, tracker)
  }

  router.afterEach((to, _from, failure) => {
    const kind = tracker.pendingKind
    const delta = tracker.pendingDelta
    tracker.pendingKind = null
    tracker.pendingDelta = 0
    if (failure) return
    syncTracker(tracker, to.fullPath, kind, delta)
    tracker.canGoForward.value = computeCanGoForward(router, tracker)
  })

  return tracker
}

export function useHistoryNavigation(router: Router) {
  const tracker = getTracker(router)

  function refresh(): void {
    tracker.canGoForward.value = computeCanGoForward(router, tracker)
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', refresh)
    onScopeDispose(() => {
      window.removeEventListener('popstate', refresh)
    })
  }

  refresh()

  function goBack(): void {
    router.back()
  }

  function goForward(): void {
    if (!tracker.canGoForward.value) return
    router.forward()
  }

  return { canGoForward: tracker.canGoForward, goBack, goForward }
}
