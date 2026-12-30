import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref, nextTick } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

// ─── Mock useApi so the auth/cache stores never make real HTTP calls ──────────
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

// ─── Stub lazily-loaded views so guard tests never import them ────────────────
vi.mock('@/views/SystemView.vue', () => ({
  default: { name: 'SystemViewStub', template: '<div />' },
}))
vi.mock('@/views/RuleDetailView.vue', () => ({
  default: { name: 'RuleDetailViewStub', template: '<div />' },
}))

// Import the real router singleton (with its registered beforeEach guard) and
// the real stores — both are resolved after the mocks above are hoisted.
import router from '@/router/index.ts'
import { useAuthStore } from '@/stores/auth'
import { useCacheStore } from '@/stores/cacheStore'
import { useOnline } from '@/composables/useOnline'
import type { User } from '@/types/domain'

const mockUser: User = {
  id: '01abc',
  name: 'Test User',
  email: 'test@test.com',
  super_admin: false,
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-01T00:00:00Z',
}

function cachedSystemMeta(systemId: string) {
  return {
    systemId,
    name: `System ${systemId}`,
    versionString: '1.0',
    cachedAt: 0,
    size: 0,
    cachedReleases: {},
    cachedRevisions: {},
    cachedDraftModules: [],
  }
}

describe('Router navigation guards', () => {
  beforeEach(async () => {
    // Fresh Pinia per test so store state never leaks between tests.
    setActivePinia(createPinia())
    // Mark auth as initialized so the guard does not wait in normal tests.
    useAuthStore().initialized = true
    useCacheStore().cachedSystems = []
    useOnline().online.value = true
    // Reset to /reset-password-request (a guest route that is never the target of any test
    // below) so that pushes to /login are never treated as NavigationDuplicated
    // — Vue Router skips guards entirely for duplicate navigations.
    await router.push('/reset-password-request')
  })

  it('holds navigation until authStore.initialized becomes true, then allows the route', async () => {
    const authStore = useAuthStore()
    // Start un-initialized with a valid user — simulates bootstrap in-flight.
    authStore.initialized = false
    authStore.user = mockUser

    // Kick off navigation to a protected route; do NOT await yet.
    const navPromise = router.push('/')

    // Guard is suspended — current route has not changed.
    await nextTick()
    expect(router.currentRoute.value.path).toBe('/reset-password-request')

    // Bootstrap completes.
    authStore.initialized = true

    // Guard resumes: user is authenticated so the route is allowed.
    await navPromise
    expect(router.currentRoute.value.name).toBe('home')
  })

  it('redirects to login after bootstrap when the user is not authenticated', async () => {
    const authStore = useAuthStore()
    authStore.initialized = false
    authStore.user = null

    const navPromise = router.push('/')

    await nextTick()
    expect(router.currentRoute.value.path).toBe('/reset-password-request')

    authStore.initialized = true

    await navPromise
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/')
  })

  it('redirects an unauthenticated protected route to login with a redirect back', async () => {
    useAuthStore().user = null

    await router.push('/systems/abc')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/systems/abc')
  })

  it('admits a cached system child route offline', async () => {
    useAuthStore().user = null
    useOnline().online.value = false
    useCacheStore().cachedSystems = [cachedSystemMeta('abc')]

    await router.push('/systems/abc/rule/r1')

    expect(router.currentRoute.value.name).toBe('system-rule')
    expect(router.currentRoute.value.params.systemId).toBe('abc')
  })

  it('redirects an uncached system to home when offline', async () => {
    useAuthStore().user = mockUser
    useOnline().online.value = false

    await router.push('/systems/xyz')

    expect(router.currentRoute.value.name).toBe('home')
  })
})

describe('Router route registration', () => {
  const systemRoutes = [
    { path: '/systems/abc', name: 'system', requiresSystemAccess: true },
    { path: '/systems/abc/rule/r1', name: 'system-rule', requiresSystemAccess: true },
    { path: '/systems/abc/details', name: 'system-details', requiresSystemAccess: false },
    { path: '/systems/abc/presentation', name: 'system-presentation', requiresSystemAccess: false },
    { path: '/systems/abc/modules/mod1', name: 'system-module', requiresSystemAccess: false },
    {
      path: '/systems/abc/modules/mod1/edit',
      name: 'system-module-edit',
      requiresSystemAccess: false,
    },
    { path: '/systems/abc/edit', name: 'system-edit', requiresSystemAccess: false },
  ]

  it.each(systemRoutes)(
    'registers $path as $name under the auth guard',
    ({ path, name, requiresSystemAccess }) => {
      const resolved = router.resolve(path)

      expect(resolved.name).toBe(name)
      expect(resolved.meta.requiresAuth).toBe(true)
      expect(resolved.meta.requiresSystemAccess ?? false).toBe(requiresSystemAccess)
      expect(resolved.params.systemId).toBe('abc')
    },
  )
})

describe('registration route gate', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  async function loadAuthRoutes() {
    const { default: authRoutes } = await import('@/router/auth')
    return authRoutes
  }

  it('keeps the register route hidden by default', async () => {
    vi.resetModules()
    const routes = await loadAuthRoutes()
    expect(routes.some((route) => route.name === 'register')).toBe(false)
  })

  it('registers the register route when VITE_REGISTRATION_ENABLED is true', async () => {
    vi.stubEnv('VITE_REGISTRATION_ENABLED', 'true')
    vi.resetModules()
    const routes = await loadAuthRoutes()
    expect(routes.some((route) => route.name === 'register')).toBe(true)
  })
})
