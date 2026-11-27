import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref, defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'

// ─── Mock useApi so no store action hits the network ──────────────────────────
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

vi.mock('@/components/ui/button', () => ({
  Button: defineComponent({
    name: 'ButtonStub',
    template: '<button><slot /></button>',
  }),
}))

import HomeView from '@/views/HomeView.vue'
import { useAuthStore } from '@/stores/auth'
import { useSystemStore } from '@/stores/system'
import { useMembershipStore } from '@/stores/membership'
import type { DiscoverableSystem, Membership, System, User } from '@/types/domain'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const SystemCard = defineComponent({
  name: 'SystemCard',
  props: ['system'],
  template: '<div class="system-card">{{ system.name }}</div>',
})

const DiscoverableSystemCard = defineComponent({
  name: 'DiscoverableSystemCard',
  props: ['system'],
  template: '<div class="discoverable-card">{{ system.name }}</div>',
})

const passthrough = defineComponent({ template: '<div><slot /></div>' })

function buildRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/login', name: 'login', component: { template: '<div />' } },
    ],
  })
}

function makeUser(): User {
  return {
    id: 'user1',
    name: 'Test User',
    email: 'test@example.com',
    super_admin: false,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeSystem(id: string, name: string): System {
  return {
    id,
    slug: id,
    name,
    description: null,
    config: null,
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeDiscoverable(id: string, name: string): DiscoverableSystem {
  return {
    id,
    slug: id,
    name,
    description: null,
    cover_image: null,
    release_summary: { released_module_count: 1, released_modules: [] },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeMembership(systemId: string): Membership {
  return {
    id: `mem-${systemId}`,
    system_id: systemId,
    user_id: 'user1',
    admin: false,
    config: { bookmarks: [] },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function mountHome() {
  const pinia = createPinia()
  setActivePinia(pinia)

  const authStore = useAuthStore()
  authStore.user = makeUser()

  const systemStore = useSystemStore()
  systemStore.initialized = true

  const membershipStore = useMembershipStore()

  return {
    authStore,
    systemStore,
    membershipStore,
    wrapper: mount(HomeView, {
      global: {
        plugins: [pinia, buildRouter()],
        stubs: {
          SystemCard,
          DiscoverableSystemCard,
          CreateSystemDialog: passthrough,
          CachedSystemsScreen: passthrough,
        },
      },
    }),
  }
}

// ─────────────────────────────────────────────────────────────────────────────

describe('HomeView', () => {
  beforeEach(() => {
    mockGet.mockReset()
  })

  it('renders My Systems and Other Systems in separate sections', async () => {
    const { systemStore, membershipStore, wrapper } = mountHome()

    systemStore.systems = [makeSystem('sys1', 'My Game')]
    systemStore.discoverableSystems = [
      makeDiscoverable('sys1', 'My Game'),
      makeDiscoverable('sys2', 'Public Game'),
    ]
    membershipStore.membershipsBySystem = { sys1: makeMembership('sys1') }

    await flushPromises()

    const text = wrapper.text()
    expect(text).toContain('My Systems')
    expect(text).toContain('Other Systems')

    expect(wrapper.findAll('.system-card').map((c) => c.text())).toEqual(['My Game'])
    expect(wrapper.findAll('.discoverable-card').map((c) => c.text())).toEqual(['Public Game'])
  })

  it('does not show the empty state when only Other Systems exist', async () => {
    const { systemStore, membershipStore, wrapper } = mountHome()

    systemStore.systems = []
    systemStore.discoverableSystems = [makeDiscoverable('sys2', 'Public Game')]
    membershipStore.membershipsBySystem = {}

    await flushPromises()

    const text = wrapper.text()
    expect(text).toContain('Other Systems')
    expect(text).toContain('Public Game')
    expect(text).not.toContain('No systems yet')
    expect(text).toContain('+ New System')
  })

  it('shows the empty state when there are no member or discoverable systems', async () => {
    const { wrapper } = mountHome()

    await flushPromises()

    expect(wrapper.text()).toContain('No systems yet')
    expect(wrapper.text()).not.toContain('Other Systems')
  })
})
