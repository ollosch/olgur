import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

const mockGet = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
    patch: vi.fn(),
    loading: mockLoading,
  })),
}))

import router from '@/router/index.ts'
import { useAuthStore } from '@/stores/auth'
import { useOnline } from '@/composables/useOnline'

describe('system-presentation route', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    useAuthStore().initialized = true
    useOnline().online.value = true
    await router.push('/reset-password-request')
  })

  it('is registered as an auth-protected sibling of the reader route', () => {
    const resolved = router.resolve('/systems/abc/presentation')

    expect(resolved.name).toBe('system-presentation')
    expect(resolved.meta.requiresAuth).toBe(true)
    expect(resolved.params.systemId).toBe('abc')
  })

  it('redirects unauthenticated visitors to login with a redirect back', async () => {
    useAuthStore().user = null

    await router.push('/systems/abc/presentation')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/systems/abc/presentation')
  })

  it('redirects to home when offline', async () => {
    useAuthStore().user = {
      id: 'user1',
      name: 'User One',
      email: 'user@example.com',
      super_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
    useOnline().online.value = false

    await router.push('/systems/abc/presentation')

    expect(router.currentRoute.value.name).toBe('home')
  })
})
