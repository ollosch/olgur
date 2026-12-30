import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createMemoryHistory, type Router } from 'vue-router'
import { defineComponent } from 'vue'

// ─── Mock useApi for all stores that import it ────────────────────────────────
const mockGet = vi.fn()
const mockPost = vi.fn()
const mockDel = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: mockPost,
    put: vi.fn(),
    del: mockDel,
    patch: vi.fn(),
    loading: mockLoading,
  })),
}))

vi.mock('@/components/ui/dialog', () => {
  const passthrough = defineComponent({ template: '<div><slot /></div>' })
  return {
    Dialog: passthrough,
    DialogContent: passthrough,
    DialogHeader: passthrough,
    DialogTitle: passthrough,
    DialogDescription: passthrough,
    DialogFooter: passthrough,
  }
})

vi.mock('vue-sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

import ModuleDetailView from '@/views/ModuleDetailView.vue'
import { toast } from 'vue-sonner'
import { useShortcutStore } from '@/stores/shortcut'
import { useSystemStore } from '@/stores/system'
import type {
  System,
  Module,
  ModulePermissions,
  SystemPermissions,
  Subscription,
  Membership,
  ManifestEntry,
  PresentationSystem,
} from '@/types/domain'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const noModulePermissions: ModulePermissions = {
  'module.update': false,
  'module.delete': false,
  'content.view_draft': false,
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

function makeMembership(systemId = 'sys1'): Membership {
  return {
    id: `mem-${systemId}`,
    system_id: systemId,
    user_id: 'user1',
    admin: false,
    proofreader: false,
    config: { selected_module_id: null },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

interface ApiState {
  member: boolean
  modules: Module[]
  manifest: ManifestEntry[]
  subscribed: string[]
  presentation: PresentationSystem | null
}

function makePresentation(module: Module): PresentationSystem {
  return {
    id: 'sys1',
    slug: 'sys-one',
    name: 'System One',
    description: 'A game.',
    cover_image: null,
    modules: [
      {
        id: module.id,
        slug: module.slug,
        name: module.name,
        description: module.description,
        cover_image: null,
        is_core: module.is_core,
        sort_order: module.sort_order,
        released: true,
        latest_released_version: '1.0.0',
        released_at: '2024-05-01T12:00:00Z',
      },
    ],
  }
}

function installMockApi(state: ApiState, events: string[] = []): void {
  mockGet.mockImplementation((url: string) => {
    events.push(url)
    if (url === '/me/memberships') {
      return Promise.resolve({
        ok: true,
        data: { data: state.member ? [makeMembership()] : [] },
      })
    }
    if (url === '/me/subscriptions') {
      return Promise.resolve({
        ok: true,
        data: { data: state.subscribed.map((id) => makeSubscription(id)) },
      })
    }
    if (url === '/systems/sys1') {
      return Promise.resolve({ ok: true, data: { data: makeSystem() } })
    }
    if (url === '/systems/sys1/modules') {
      return Promise.resolve({ ok: true, data: { data: state.modules } })
    }
    if (url === '/systems/sys1/manifest') {
      return Promise.resolve({
        ok: true,
        data: { data: { system_id: 'sys1', modules: state.manifest } },
      })
    }
    if (url === '/systems/sys1/presentation') {
      return Promise.resolve({ ok: true, data: { data: state.presentation } })
    }
    if (url === '/systems') {
      return Promise.resolve({
        ok: true,
        data: { data: state.member ? [makeSystem()] : [] },
      })
    }
    return Promise.resolve({ ok: true, data: { data: [] } })
  })
}

function mockDetailApi(options: {
  member?: boolean
  modules?: Module[]
  subscribedModuleIds?: string[]
  manifest?: ManifestEntry[]
  events?: string[]
}): ApiState {
  const state: ApiState = {
    member: options.member ?? true,
    modules: options.modules ?? [],
    manifest: options.manifest ?? [],
    subscribed: options.subscribedModuleIds ?? [],
    presentation: null,
  }

  const module = state.modules[0]
  if (module) state.presentation = makePresentation(module)

  installMockApi(state, options.events)
  return state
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
    mockPost.mockReset()
    mockDel.mockReset()
    vi.mocked(toast.success).mockClear()
    vi.mocked(toast.error).mockClear()
  })

  it('loads the system, modules, entitlements and manifest on a direct link', async () => {
    mockDetailApi({ modules: [makeModule('expansion')] })

    await mountView()

    expect(mockGet).toHaveBeenCalledWith(
      '/systems/sys1',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    expect(mockGet).toHaveBeenCalledWith(
      '/systems/sys1/modules',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    expect(mockGet).toHaveBeenCalledWith('/me/memberships')
    expect(mockGet).toHaveBeenCalledWith('/me/subscriptions')
    expect(mockGet).toHaveBeenCalledWith(
      '/systems/sys1/manifest',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it('cancels a conflicting reader session before entering the system, then loads the manifest', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem({ id: 'old-system', name: 'Old System' })
    const events: string[] = []
    mockDetailApi({ modules: [makeModule('expansion')], events })
    const cancel = vi.spyOn(systemStore, 'cancelSystemEntry')
    const enter = vi.spyOn(systemStore, 'enterSystem')

    await mountView()

    expect(cancel).toHaveBeenCalledTimes(1)
    expect(enter).toHaveBeenCalledWith('sys1')
    expect(cancel.mock.invocationCallOrder[0]).toBeLessThan(enter.mock.invocationCallOrder[0]!)
    const entitlementsAt = Math.max(
      events.indexOf('/me/memberships'),
      events.indexOf('/me/subscriptions'),
    )
    const enteredAt = Math.min(
      events.indexOf('/systems/sys1'),
      events.indexOf('/systems/sys1/modules'),
    )
    const manifestAt = events.indexOf('/systems/sys1/manifest')
    expect(entitlementsAt).toBeGreaterThanOrEqual(0)
    expect(enteredAt).toBeGreaterThan(entitlementsAt)
    expect(manifestAt).toBeGreaterThan(enteredAt)
  })

  it('re-enters a current system with no loaded modules before loading the manifest', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem()
    systemStore.modulesBySystem = {}
    const events: string[] = []
    mockDetailApi({ modules: [makeModule('expansion')], events })
    const cancel = vi.spyOn(systemStore, 'cancelSystemEntry')
    const enter = vi.spyOn(systemStore, 'enterSystem')

    await mountView()

    expect(cancel).toHaveBeenCalledTimes(1)
    expect(enter).toHaveBeenCalledWith('sys1')
    expect(cancel.mock.invocationCallOrder[0]).toBeLessThan(enter.mock.invocationCallOrder[0]!)
    expect(events).toContain('/systems/sys1/manifest')
  })

  it('loads the manifest for an already-loaded member system without cancelling or re-entering', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem()
    systemStore.modulesBySystem = { sys1: [makeModule('expansion')] }
    const events: string[] = []
    mockDetailApi({ subscribedModuleIds: ['expansion'], events })
    const cancel = vi.spyOn(systemStore, 'cancelSystemEntry')
    const enter = vi.spyOn(systemStore, 'enterSystem')

    await mountView()

    expect(cancel).not.toHaveBeenCalled()
    expect(enter).not.toHaveBeenCalled()
    expect(events).not.toContain('/systems/sys1')
    expect(events).toContain('/systems/sys1/manifest')
  })

  it('shows the presentation to a non-member without entering the system or loading its manifest', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem({ id: 'old-system', name: 'Old System' })
    const events: string[] = []
    mockDetailApi({ member: false, modules: [makeModule('expansion')], events })
    const cancel = vi.spyOn(systemStore, 'cancelSystemEntry')
    const enter = vi.spyOn(systemStore, 'enterSystem')

    const { wrapper } = await mountView()

    expect(cancel).not.toHaveBeenCalled()
    expect(enter).not.toHaveBeenCalled()
    expect(events).toContain('/systems/sys1/presentation')
    expect(events).not.toContain('/systems/sys1')
    expect(events).not.toContain('/systems/sys1/modules')
    expect(events).not.toContain('/systems/sys1/manifest')
    expect(wrapper.find('[data-test="join-prompt"]').exists()).toBe(true)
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

  it('shows textual release version details for a member', async () => {
    const module = makeModule('expansion', {
      name: 'Expansion Pack',
      permissions: { ...noModulePermissions, 'content.view_draft': true },
    })
    mockDetailApi({
      modules: [module],
      subscribedModuleIds: ['expansion'],
      manifest: [
        {
          module_id: 'expansion',
          version_id: 'ver-1',
          version_string: '1.2',
          released_at: '2024-05-01T12:00:00Z',
          revision: 2,
          content: { rules: '/rules', index: '/index', 'game-data': '/game-data' },
        },
      ],
    })

    const { wrapper } = await mountView()

    expect(wrapper.text()).toContain('v1.2 rev2 · 2024-05-01')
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

  it('subscribes through a simulated payment and refreshes the subscription state', async () => {
    const state = mockDetailApi({ modules: [makeModule('expansion')], subscribedModuleIds: [] })

    mockPost.mockImplementation(() => {
      state.subscribed.push('expansion')
      return Promise.resolve({ ok: true, data: { data: makeSubscription('expansion') } })
    })

    const { wrapper } = await mountView()
    const shortcutStore = useShortcutStore()

    expect(wrapper.find('[data-test="subscribe-button"]').exists()).toBe(true)
    expect(shortcutStore.modalCount).toBe(0)

    await wrapper.find('[data-test="subscribe-button"]').trigger('click')
    await flushPromises()
    expect(shortcutStore.modalCount).toBe(1)

    await wrapper.find('[data-test="confirm-subscription-action"]').trigger('click')
    await flushPromises()
    expect(shortcutStore.modalCount).toBe(0)

    expect(mockPost).toHaveBeenCalledWith('/systems/sys1/modules/expansion/subscriptions')
    expect(wrapper.find('[data-test="module-subscription-state"]').text()).toContain('Subscribed')
    expect(wrapper.find('[data-test="subscribe-button"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="unsubscribe-button"]').exists()).toBe(true)
    expect(toast.success).toHaveBeenCalled()
  })

  it('unsubscribes through a simulated confirmation and refreshes the state', async () => {
    const state = mockDetailApi({
      modules: [makeModule('expansion')],
      subscribedModuleIds: ['expansion'],
    })

    mockDel.mockImplementation(() => {
      state.subscribed = state.subscribed.filter((id) => id !== 'expansion')
      return Promise.resolve({ ok: true, data: undefined })
    })

    const { wrapper } = await mountView()

    expect(wrapper.find('[data-test="unsubscribe-button"]').exists()).toBe(true)

    await wrapper.find('[data-test="unsubscribe-button"]').trigger('click')
    await wrapper.find('[data-test="confirm-subscription-action"]').trigger('click')
    await flushPromises()

    expect(mockDel).toHaveBeenCalledWith('/systems/sys1/modules/expansion/subscriptions')
    expect(wrapper.find('[data-test="module-subscription-state"]').text()).toContain(
      'Not subscribed',
    )
    expect(wrapper.find('[data-test="unsubscribe-button"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="subscribe-button"]').exists()).toBe(true)
    expect(toast.success).toHaveBeenCalled()
  })

  it('shows the core module as non-unsubscribable', async () => {
    mockDetailApi({
      modules: [makeModule('core', { name: 'Core', is_core: true })],
      subscribedModuleIds: ['core'],
    })

    const { wrapper } = await mountView('/systems/sys1/modules/core')

    expect(wrapper.find('[data-test="core-not-unsubscribable"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('cannot be unsubscribed')
    expect(wrapper.find('[data-test="unsubscribe-button"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="subscribe-button"]').exists()).toBe(false)
  })

  it('routes a non-member through Join before subscribing', async () => {
    const state = mockDetailApi({
      member: false,
      modules: [makeModule('expansion', { name: 'Expansion' })],
      subscribedModuleIds: [],
    })

    mockPost.mockImplementation((url: string) => {
      if (url === '/systems/sys1/memberships') {
        state.member = true
        return Promise.resolve({ ok: true, data: { data: makeMembership() } })
      }
      return Promise.resolve({ ok: true, data: { data: makeSubscription('expansion') } })
    })

    const { wrapper } = await mountView()
    const shortcutStore = useShortcutStore()

    expect(mockGet).toHaveBeenCalledWith('/systems/sys1/presentation')
    expect(wrapper.find('[data-test="join-prompt"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="subscribe-button"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="module-name"]').text()).toBe('Expansion')

    await wrapper.find('[data-test="join-button"]').trigger('click')
    await flushPromises()
    expect(shortcutStore.modalCount).toBe(1)

    await wrapper.find('[data-test="join-confirm-payment"]').trigger('click')
    await flushPromises()
    expect(shortcutStore.modalCount).toBe(0)

    expect(mockPost).toHaveBeenCalledWith('/systems/sys1/memberships')
    expect(toast.success).toHaveBeenCalledWith(
      'Payment simulated. You now have access to this system.',
    )
    expect(wrapper.find('[data-test="join-prompt"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="subscribe-button"]').exists()).toBe(true)
  })

  it('cancels the simulated join dialog without joining', async () => {
    mockDetailApi({
      member: false,
      modules: [makeModule('expansion')],
      subscribedModuleIds: [],
    })

    const { wrapper } = await mountView()
    const shortcutStore = useShortcutStore()

    await wrapper.find('[data-test="join-button"]').trigger('click')
    await flushPromises()
    expect(shortcutStore.modalCount).toBe(1)

    const dialog = wrapper.find('[data-test="join-payment-dialog"]')
    const cancel = dialog.findAll('button').find((button) => button.text() === 'Cancel')
    await cancel!.trigger('click')
    await flushPromises()

    expect(shortcutStore.modalCount).toBe(0)
    expect(mockPost).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
    expect(wrapper.find('[data-test="join-prompt"]').exists()).toBe(true)
  })

  it('shows an error when subscribing is refused', async () => {
    mockDetailApi({ modules: [makeModule('expansion')], subscribedModuleIds: [] })
    mockPost.mockRejectedValue({ type: 'forbidden' })

    const { wrapper } = await mountView()

    await wrapper.find('[data-test="subscribe-button"]').trigger('click')
    await wrapper.find('[data-test="confirm-subscription-action"]').trigger('click')
    await flushPromises()

    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Could not subscribe'))
    expect(wrapper.find('[data-test="module-subscription-state"]').text()).toContain(
      'Not subscribed',
    )
  })

  it('shows an error when joining is refused', async () => {
    mockDetailApi({
      member: false,
      modules: [makeModule('expansion')],
      subscribedModuleIds: [],
    })
    mockPost.mockRejectedValue({ type: 'forbidden' })

    const { wrapper } = await mountView()
    const shortcutStore = useShortcutStore()

    await wrapper.find('[data-test="join-button"]').trigger('click')
    await wrapper.find('[data-test="join-confirm-payment"]').trigger('click')
    await flushPromises()

    expect(toast.error).toHaveBeenCalledWith(
      'Could not join this system. Self-service joining may be disabled.',
    )
    expect(shortcutStore.modalCount).toBe(1)
    expect(wrapper.find('[data-test="join-prompt"]').exists()).toBe(true)
  })

  it('shows a retryable error when the join response is unsuccessful', async () => {
    mockDetailApi({
      member: false,
      modules: [makeModule('expansion')],
      subscribedModuleIds: [],
    })
    mockPost.mockResolvedValue({ ok: false, errors: {} })

    const { wrapper } = await mountView()
    const shortcutStore = useShortcutStore()

    await wrapper.find('[data-test="join-button"]').trigger('click')
    await wrapper.find('[data-test="join-confirm-payment"]').trigger('click')
    await flushPromises()

    expect(mockPost).toHaveBeenCalledWith('/systems/sys1/memberships')
    expect(toast.error).toHaveBeenCalledWith('Could not join this system. Please try again.')
    expect(shortcutStore.modalCount).toBe(1)
    expect(wrapper.find('[data-test="join-prompt"]').exists()).toBe(true)
  })

  it('shows a not-found message when the module is not in the system', async () => {
    mockDetailApi({ modules: [makeModule('core', { is_core: true })] })

    const { wrapper } = await mountView('/systems/sys1/modules/missing')

    expect(wrapper.find('[data-test="module-not-found"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="module-name"]').exists()).toBe(false)
  })

  it('navigates from a missing module back to system details', async () => {
    mockDetailApi({ modules: [makeModule('core', { is_core: true })] })

    const { wrapper, router } = await mountView('/systems/sys1/modules/missing')
    const back = wrapper.findAll('button').find((button) => button.text().includes('Back to system details'))

    await back!.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('system-details')
    expect(router.currentRoute.value.params.systemId).toBe('sys1')
  })
})
