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
    put: vi.fn(),
    del: vi.fn(),
    patch: vi.fn(),
    loading: mockLoading,
  })),
}))

import router from '@/router/index.ts'
import { useAuthStore } from '@/stores/auth'

describe('system-details route', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    useAuthStore().initialized = true
    await router.push('/reset-password-request')
  })

  it('is registered as an auth-protected sibling of the reader route', () => {
    const resolved = router.resolve('/systems/abc/details')

    expect(resolved.name).toBe('system-details')
    expect(resolved.meta.requiresAuth).toBe(true)
    expect(resolved.params.systemId).toBe('abc')
  })

  it('resolves the reserved module-detail and edit destinations', () => {
    expect(router.resolve('/systems/abc/modules/mod1').name).toBe('system-module')
    expect(router.resolve('/systems/abc/modules/mod1/edit').name).toBe('system-module-edit')
    expect(router.resolve('/systems/abc/edit').name).toBe('system-edit')
  })

  it('redirects unauthenticated visitors to login with a redirect back', async () => {
    useAuthStore().user = null

    await router.push('/systems/abc/details')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/systems/abc/details')
  })
})
