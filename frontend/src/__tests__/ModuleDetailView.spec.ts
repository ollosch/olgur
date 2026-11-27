import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createMemoryHistory, type Router } from 'vue-router'
import { defineComponent } from 'vue'

// ─── Mock useApi for all stores that import it ────────────────────────────────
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

import ModuleDetailView from '@/views/ModuleDetailView.vue'
import type {
  System,
  Module,
  ModulePermissions,
  SystemPermissions,
  Subscription,
  ManifestEntry,
} from '@/types/domain'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const noModulePermissions: ModulePermissions = {
  'module.update': false,
  'module.delete': false,
  'content.view_live': false,
  'content.view_released': false,
  'content.edit': false,
  'content.proofread': false,
  'version.publish': false,
  'version.amend_latest': false,
  'subscription.manage': false,
}

const noSystemPermissions: SystemPermissions = {
  'system.manage': false,
  'membership.manage': false,
  'module.create': false,
}

function makeSystem(overrides: Partial<System> = {}): System {
  return {
    id: 'sys1',
    slug: 'sys-one',
    name: 'System One',
    description: null,
    config: null,
    permissions: { ...noSystemPermissions },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

function makeModule(id: string, overrides: Partial<Module> = {}): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name: id,
    description: null,
    config: null,
    is_core: false,
    sort_order: 0,
    draft_revision: 0,
    permissions: { ...noModulePermissions },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

function makeSubscription(moduleId: string, editor = false): Subscription {
  return { id: `sub-${moduleId}`, module_id: moduleId, user_id: 'user1', editor }
}

function mockDetailApi(options: {
  system?: System
  modules?: Module[]
  subscribedModuleIds?: string[]
  manifest?: ManifestEntry[]
}): void {
  const system = options.system ?? makeSystem()
  const modules = options.modules ?? []
  const subscribed = options.subscribedModuleIds ?? []
  const manifest = options.manifest ?? []

  mockGet.mockImplementation((url: string) => {
    if (url === '/systems/sys1') {
      return Promise.resolve({ ok: true, data: { data: system } })
    }
    if (url === '/systems/sys1/modules') {
      return Promise.resolve({ ok: true, data: { data: modules } })
    }
    if (url === '/me/memberships') {
      return Promise.resolve({
        ok: true,
        data: {
          data: [
            {
              id: 'mem1',
              system_id: 'sys1',
              user_id: 'user1',
              admin: false,
              config: { selected_module_id: null },
              created_at: '2024-01-01T00:00:00Z',
              updated_at: '2024-01-01T00:00:00Z',
            },
          ],
        },
      })
    }
    if (url === '/me/subscriptions') {
      return Promise.resolve({
        ok: true,
        data: { data: subscribed.map((id) => makeSubscription(id)) },
      })
    }
    if (url === '/systems/sys1/manifest') {
      return Promise.resolve({
        ok: true,
        data: { data: { system_id: 'sys1', modules: manifest } },
      })
    }
    return Promise.resolve({ ok: true, data: { data: [] } })
  })
}

const RouteStub = defineComponent({ name: 'RouteStub', template: '<div />' })

function makeRouter(): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'home', path: '/', component: RouteStub },
      { name: 'system-details', path: '/systems/:systemId/details', component: RouteStub },
      {
        name: 'system-module',
        path: '/systems/:systemId/modules/:moduleId',
        component: ModuleDetailView,
      },
    ],
  })
}

async function mountView(
  path = '/systems/sys1/modules/expansion',
): Promise<{ wrapper: ReturnType<typeof mount>; router: Router }> {
  const router = makeRouter()
  await router.push(path)
  const wrapper = mount(ModuleDetailView, { global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, router }
}

// ─────────────────────────────────────────────────────────────────────────────

describe('ModuleDetailView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
  })

  it('loads the system, modules, entitlements and manifest on a direct link', async () => {
    mockDetailApi({ modules: [makeModule('expansion')] })

    await mountView()

    expect(mockGet).toHaveBeenCalledWith('/systems/sys1')
    expect(mockGet).toHaveBeenCalledWith('/systems/sys1/modules')
    expect(mockGet).toHaveBeenCalledWith('/me/memberships')
    expect(mockGet).toHaveBeenCalledWith('/me/subscriptions')
    expect(mockGet).toHaveBeenCalledWith('/systems/sys1/manifest')
  })

  it('renders name, description, cover image and author metadata', async () => {
    const module = makeModule('expansion', {
      name: 'Expansion Pack',
      description: 'Adds more content to the game.',
      config: {
        cover_image: 'https://example.com/expansion.png',
        author: 'Jane Doe',
        setting: 'Grimdark',
      },
    })

    mockDetailApi({ modules: [module], subscribedModuleIds: ['expansion'] })

    const { wrapper } = await mountView()

    expect(wrapper.find('[data-test="module-name"]').text()).toBe('Expansion Pack')
    expect(wrapper.text()).toContain('Adds more content to the game.')

    const cover = wrapper.find('[data-test="module-cover"]')
    expect(cover.exists()).toBe(true)
    expect(cover.attributes('src')).toBe('https://example.com/expansion.png')

    const metadata = wrapper.find('[data-test="module-metadata"]')
    expect(metadata.text()).toContain('Author')
    expect(metadata.text()).toContain('Jane Doe')
    expect(metadata.text()).toContain('Setting')
    expect(metadata.text()).toContain('Grimdark')
    expect(metadata.text()).not.toContain('https://example.com/expansion.png')
  })

  it('omits the cover image when the module has none', async () => {
    mockDetailApi({ modules: [makeModule('expansion', { config: null })] })

    const { wrapper } = await mountView()

    expect(wrapper.find('[data-test="module-cover"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="module-metadata"]').exists()).toBe(false)
  })

  it('renders the current subscription state for a non-core module', async () => {
    mockDetailApi({
      modules: [makeModule('expansion')],
      subscribedModuleIds: ['expansion'],
    })

    const { wrapper } = await mountView()

    expect(wrapper.find('[data-test="module-subscription-state"]').text()).toContain('Subscribed')
  })

  it('renders the not-subscribed state for a non-core module', async () => {
    mockDetailApi({ modules: [makeModule('expansion')], subscribedModuleIds: [] })

    const { wrapper } = await mountView()

    expect(wrapper.find('[data-test="module-subscription-state"]').text()).toContain(
      'Not subscribed',
    )
  })

  it('shows a disabled unsubscribe placeholder for subscribed non-core modules', async () => {
    mockDetailApi({
      modules: [makeModule('expansion')],
      subscribedModuleIds: ['expansion'],
    })

    const { wrapper } = await mountView()

    const unsubscribe = wrapper.find('[data-test="unsubscribe-placeholder"]')
    expect(unsubscribe.exists()).toBe(true)
    expect(unsubscribe.attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-test="subscribe-placeholder"]').exists()).toBe(false)
  })

  it('shows a disabled subscribe placeholder for unsubscribed non-core modules', async () => {
    mockDetailApi({ modules: [makeModule('expansion')], subscribedModuleIds: [] })

    const { wrapper } = await mountView()

    const subscribe = wrapper.find('[data-test="subscribe-placeholder"]')
    expect(subscribe.exists()).toBe(true)
    expect(subscribe.attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-test="unsubscribe-placeholder"]').exists()).toBe(false)
  })

  it('shows the core module as non-unsubscribable', async () => {
    mockDetailApi({
      modules: [makeModule('core', { name: 'Core', is_core: true })],
      subscribedModuleIds: ['core'],
    })

    const { wrapper } = await mountView('/systems/sys1/modules/core')

    expect(wrapper.find('[data-test="core-not-unsubscribable"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('cannot be unsubscribed')
    expect(wrapper.find('[data-test="unsubscribe-placeholder"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="subscribe-placeholder"]').exists()).toBe(false)
  })

  it('renders the release status from the manifest', async () => {
    mockDetailApi({
      modules: [makeModule('expansion')],
      subscribedModuleIds: ['expansion'],
      manifest: [
        {
          module_id: 'expansion',
          version_id: 'ver1',
          version_string: '1.2.0',
          released_at: '2024-05-01T12:00:00Z',
          revision: 0,
          content: null,
        },
      ],
    })

    const { wrapper } = await mountView()

    const release = wrapper.find('[data-test="module-release-status"]')
    expect(release.text()).toContain('v1.2.0')
    expect(release.text()).toContain('2024-05-01')
  })

  it('reports an unreleased module', async () => {
    mockDetailApi({ modules: [makeModule('expansion')], subscribedModuleIds: ['expansion'] })

    const { wrapper } = await mountView()

    expect(wrapper.find('[data-test="module-release-status"]').text()).toContain(
      'No released version',
    )
  })

  it('shows a not-found message when the module is not in the system', async () => {
    mockDetailApi({ modules: [makeModule('core', { is_core: true })] })

    const { wrapper } = await mountView('/systems/sys1/modules/missing')

    expect(wrapper.find('[data-test="module-not-found"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="module-name"]').exists()).toBe(false)
  })
})
