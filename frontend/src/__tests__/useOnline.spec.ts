import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useOnline } from '@/composables/useOnline'
import { CSRF_COOKIE_URL } from '@/lib/apiConfig'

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

  it('probes the shared CSRF cookie URL instead of a root fallback', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)

    await useOnline().probe()

    expect(fetchMock).toHaveBeenCalledWith(CSRF_COOKIE_URL, {
      method: 'HEAD',
      cache: 'no-store',
    })
    expect(CSRF_COOKIE_URL).not.toBe('/')
  })
})
