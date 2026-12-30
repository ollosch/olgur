import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

// ─── Mock useApi so the auth store never makes real HTTP calls ────────────────
const mockGet = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: vi.fn(),
    patch: vi.fn(),
    loading: mockLoading,
  })),
}))

// ─── Mock the cache store so bootstrap does not touch IndexedDB ───────────────
const { mockLoadRegistry } = vi.hoisted(() => ({ mockLoadRegistry: vi.fn() }))

vi.mock('@/stores/cacheStore', () => ({
  useCacheStore: vi.fn(() => ({
    loadRegistry: mockLoadRegistry,
  })),
}))

import { useAuthStore } from '@/stores/auth'
import { useOnline } from '@/composables/useOnline'

describe('offline boot', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockLoadRegistry.mockReset()
    mockLoadRegistry.mockResolvedValue(undefined)
    useOnline().online.value = true
  })

  it('enters offline mode and still initializes when the registry load fails', async () => {
    mockGet.mockRejectedValue({ type: 'network' })
    mockLoadRegistry.mockRejectedValue(new Error('IndexedDB unavailable'))

    const auth = useAuthStore()
    await auth.bootstrap()

    expect(useOnline().online.value).toBe(false)
    expect(auth.user).toBeNull()
    expect(auth.initialized).toBe(true)
    expect(mockLoadRegistry).toHaveBeenCalled()
  })
})
