import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useInteractionStore } from '@/stores/interaction'

describe('interaction store popup state', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows popups at the shared placement and cancels a pending hide', () => {
    const store = useInteractionStore()

    store.showPopup(
      { type: 'message', message: 'first' },
      { left: 40, top: 100, bottom: 140 },
    )
    expect(store.popupState).toMatchObject({
      visible: true,
      content: { type: 'message', message: 'first' },
      x: 40,
      y: 146,
      above: false,
    })

    store.hide()
    store.showPopup(
      { type: 'message', message: 'second' },
      { left: window.innerWidth - 50, top: 700, bottom: 740 },
    )
    vi.advanceTimersByTime(400)

    expect(store.popupState).toMatchObject({
      visible: true,
      content: { type: 'message', message: 'second' },
      x: Math.max(8, window.innerWidth - 320 - 16),
      above: true,
    })
  })
})
