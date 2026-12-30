import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { SCREEN_LARGE_QUERY } from '@/lib/utils'
import { useScreenSizeStore } from '@/stores/screenSize'
import { installViewportMatchMedia } from './helpers/responsiveMedia'

describe('shared screen size state', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shares one 1024px media query across large and small states', async () => {
    const viewport = installViewportMatchMedia(1023.5)
    const store = useScreenSizeStore()

    expect(SCREEN_LARGE_QUERY).toBe('(width >= 1024px)')
    expect(viewport.queries).toContain('(width >= 1024px)')
    expect(store.screenSize).toBe('small')
    expect(store.isLarge).toBe(false)

    viewport.setWidth(1024)
    await nextTick()
    expect(store.screenSize).toBe('large')
    expect(store.isLarge).toBe(true)

    viewport.setWidth(1023.5)
    await nextTick()
    expect(store.screenSize).toBe('small')
  })
})
