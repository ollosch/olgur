import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useOnline } from '@/composables/useOnline'

describe('useOnline', () => {
  beforeEach(() => {
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('probe flips online false when the connectivity check fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))

    await useOnline().probe()

    expect(useOnline().online.value).toBe(false)
  })

  it('probe restores online after a disconnect', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))

    useOnline().online.value = false

    await useOnline().probe()

    expect(useOnline().online.value).toBe(true)
  })
})
