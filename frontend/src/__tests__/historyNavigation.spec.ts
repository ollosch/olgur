import { effectScope, ref, type EffectScope, type Ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Router } from 'vue-router'
import { useHistoryNavigation } from '@/composables/useHistoryNavigation'

interface FakeRoute {
  fullPath: string
}

type AfterEachHook = (to: FakeRoute, from: FakeRoute, failure?: unknown) => void

function createFakeRouter(initialForward: boolean) {
  const state = { forward: initialForward }
  const currentRoute = ref<FakeRoute>({ fullPath: '/start' })
  const hooks: AfterEachHook[] = []
  const back = vi.fn()
  const forward = vi.fn()

  const router = {
    currentRoute,
    options: { history: { state } },
    afterEach(hook: AfterEachHook) {
      hooks.push(hook)
      return () => {}
    },
    back,
    forward,
  } as unknown as Router

  function completeNavigation(to: string, forwardAvailable: boolean): void {
    const from = currentRoute.value
    currentRoute.value = { fullPath: to }
    state.forward = forwardAvailable
    for (const hook of hooks) hook({ fullPath: to }, from)
  }

  return { router, state, currentRoute, completeNavigation, back, forward }
}

const scopes: EffectScope[] = []

function mountNavigation(router: Router): {
  canGoForward: Ref<boolean>
  goBack: () => void
  goForward: () => void
} {
  const scope = effectScope()
  scopes.push(scope)
  return scope.run(() => useHistoryNavigation(router))!
}

afterEach(() => {
  while (scopes.length > 0) scopes.pop()!.stop()
})

describe('useHistoryNavigation browser history state', () => {
  it('treats a truthy browser forward flag as forward history available', () => {
    const fake = createFakeRouter(true)
    const navigation = mountNavigation(fake.router)

    expect(navigation.canGoForward.value).toBe(true)

    navigation.goForward()
    expect(fake.forward).toHaveBeenCalledTimes(1)

    navigation.goBack()
    expect(fake.back).toHaveBeenCalledTimes(1)
  })

  it('treats a falsy browser forward flag as forward history unavailable and blocks forward navigation', () => {
    const fake = createFakeRouter(false)
    const navigation = mountNavigation(fake.router)

    expect(navigation.canGoForward.value).toBe(false)

    navigation.goForward()
    expect(fake.forward).not.toHaveBeenCalled()
  })

  it('reacts to browser forward state changes on afterEach navigation', () => {
    const fake = createFakeRouter(false)
    const navigation = mountNavigation(fake.router)

    expect(navigation.canGoForward.value).toBe(false)

    fake.completeNavigation('/next', true)
    expect(navigation.canGoForward.value).toBe(true)

    fake.completeNavigation('/next-2', false)
    expect(navigation.canGoForward.value).toBe(false)
  })
})
