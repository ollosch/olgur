import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref, nextTick } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

// ─── Mock useApi so the auth store never makes real HTTP calls ────────────────
const mockGet = vi.fn()
const mockPost = vi.fn()
const mockPatch = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: mockPost,
    patch: mockPatch,
    loading: mockLoading,
  })),
}))

// Import the real router singleton (with its registered beforeEach guard) and
// the real auth store — both are resolved after the mock above is hoisted.
import router from '@/router/index.ts'
import { useAuthStore } from '@/stores/auth'

const mockUser = {
  id: '01abc',
  name: 'Test User',
  email: 'test@test.com',
  super_admin: false,
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-01T00:00:00Z',
}

describe('Router navigation guards', () => {
  beforeEach(async () => {
    // Fresh Pinia per test so store state never leaks between tests.
    setActivePinia(createPinia())
    // Mark auth as initialized so the guard does not wait in normal tests.
    useAuthStore().initialized = true
    // Reset to /reset-password-request (a guest route that is never the target of any test
    // below) so that pushes to /login are never treated as NavigationDuplicated
    // — Vue Router skips guards entirely for duplicate navigations.
    await router.push('/reset-password-request')
  })

  // ── Unauthenticated user ─────────────────────────────────────────────────────

  describe('unauthenticated user', () => {
    it('navigating to / (protected) redirects to /login with ?redirect=/', async () => {
      const authStore = useAuthStore()
      authStore.user = null

      await router.push('/')

      expect(router.currentRoute.value.path).toBe('/login')
      expect(router.currentRoute.value.query.redirect).toBe('/')
    })

    it('navigating to /systems/abc (protected) redirects to /login with ?redirect=/systems/abc', async () => {
      const authStore = useAuthStore()
      authStore.user = null

      await router.push('/systems/abc')

      expect(router.currentRoute.value.path).toBe('/login')
      expect(router.currentRoute.value.query.redirect).toBe('/systems/abc')
    })

    it('navigating to /login stays on /login — no redirect loop', async () => {
      const authStore = useAuthStore()
      authStore.user = null

      await router.push('/login')

      expect(router.currentRoute.value.name).toBe('login')
    })
  })

  // ── Authenticated user ───────────────────────────────────────────────────────

  describe('authenticated user', () => {
    it('navigating to /login redirects to / (home)', async () => {
      const authStore = useAuthStore()
      authStore.user = mockUser

      await router.push('/login')

      expect(router.currentRoute.value.name).toBe('home')
      expect(router.currentRoute.value.path).toBe('/')
    })

    it('navigating to / (protected) stays on /', async () => {
      const authStore = useAuthStore()
      authStore.user = mockUser

      await router.push('/')

      expect(router.currentRoute.value.name).toBe('home')
      expect(router.currentRoute.value.path).toBe('/')
    })

    it('navigating to /profile (protected) stays on /profile', async () => {
      const authStore = useAuthStore()
      authStore.user = mockUser

      await router.push('/profile')

      expect(router.currentRoute.value.name).toBe('profile')
      expect(router.currentRoute.value.path).toBe('/profile')
    })

    it('no longer registers the full-page game-data route', async () => {
      const authStore = useAuthStore()
      authStore.user = mockUser

      expect(router.hasRoute('system-game-datum')).toBe(false)
      expect(router.getRoutes().some((route) => route.path.includes('game-data'))).toBe(false)

      await router.push('/systems/abc/game-data/gd1')

      expect(router.currentRoute.value.name).not.toBe('system-game-datum')
      expect(router.currentRoute.value.name).toBe('home')
    })
  })

  // ── Initialization gate ──────────────────────────────────────────────────────

  describe('initialization gate', () => {
    it('holds navigation until authStore.initialized becomes true, then respects auth state', async () => {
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

    it('redirects to login after initialization when the user is not authenticated', async () => {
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
  })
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
