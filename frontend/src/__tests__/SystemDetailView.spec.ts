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

import SystemDetailView from '@/views/SystemDetailView.vue'
import { useSystemStore } from '@/stores/system'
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

function mockDetailApi(options: {
  system?: System
  modules?: Module[]
  subscribedModuleIds?: string[]
  editorsByModuleId?: Record<string, boolean>
  selectedModuleId?: string | null
  systemAdmin?: boolean
  manifest?: ManifestEntry[]
  events?: string[]
}): void {
  const system = options.system ?? makeSystem()
  const modules = options.modules ?? []
  const subscribed = options.subscribedModuleIds ?? []
  const editors = options.editorsByModuleId ?? {}
  const manifest = options.manifest ?? []

  mockGet.mockImplementation((url: string) => {
    options.events?.push(url)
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
              admin: options.systemAdmin ?? false,
              proofreader: false,
              config: { selected_module_id: options.selectedModuleId ?? null },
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
        data: {
          data: subscribed.map((id) => makeSubscription(id, editors[id] ?? false)),
        },
      })
    }
    if (url === '/systems/sys1/manifest') {
      return Promise.resolve({ ok: true, data: { data: { system_id: 'sys1', modules: manifest } } })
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
      { name: 'system', path: '/systems/:systemId', component: RouteStub },
      { name: 'system-details', path: '/systems/:systemId/details', component: SystemDetailView },
      {
        name: 'system-module',
        path: '/systems/:systemId/modules/:moduleId',
        component: RouteStub,
      },
      {
        name: 'system-module-edit',
        path: '/systems/:systemId/modules/:moduleId/edit',
        component: RouteStub,
      },
      { name: 'system-edit', path: '/systems/:systemId/edit', component: RouteStub },
    ],
  })
}

async function mountView(): Promise<{ wrapper: ReturnType<typeof mount>; router: Router }> {
  const router = makeRouter()
  await router.push('/systems/sys1/details')
  const wrapper = mount(SystemDetailView, { global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, router }
}

// ─────────────────────────────────────────────────────────────────────────────

describe('SystemDetailView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
  })

  it('loads the system, modules, entitlements and manifest on a direct link', async () => {
    mockDetailApi({
      modules: [makeModule('core', { is_core: true })],
      subscribedModuleIds: ['core'],
    })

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

  it('cancels a conflicting reader session before entering the system, then loads metadata', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem({ id: 'old-system', name: 'Old System' })
    const events: string[] = []
    mockDetailApi({
      modules: [makeModule('core', { is_core: true })],
      subscribedModuleIds: ['core'],
      events,
    })
    const cancel = vi.spyOn(systemStore, 'cancelSystemEntry')
    const enter = vi.spyOn(systemStore, 'enterSystem')

    await mountView()

    expect(cancel).toHaveBeenCalledTimes(1)
    expect(enter).toHaveBeenCalledWith('sys1')
    expect(cancel.mock.invocationCallOrder[0]).toBeLessThan(enter.mock.invocationCallOrder[0]!)
    const enteredAt = Math.max(
      events.indexOf('/systems/sys1'),
      events.indexOf('/systems/sys1/modules'),
    )
    expect(enteredAt).toBeGreaterThanOrEqual(0)
    expect(events.indexOf('/me/memberships')).toBeGreaterThan(enteredAt)
    expect(events.indexOf('/me/subscriptions')).toBeGreaterThan(enteredAt)
    expect(events.indexOf('/systems/sys1/manifest')).toBeGreaterThan(enteredAt)
  })

  it('keeps an already-current system without cancelling and still loads metadata', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem()
    systemStore.modulesBySystem = { sys1: [makeModule('core', { is_core: true })] }
    const events: string[] = []
    mockDetailApi({ subscribedModuleIds: ['core'], events })
    const cancel = vi.spyOn(systemStore, 'cancelSystemEntry')
    const enter = vi.spyOn(systemStore, 'enterSystem')

    await mountView()

    expect(cancel).not.toHaveBeenCalled()
    expect(enter).not.toHaveBeenCalled()
    expect(events).not.toContain('/systems/sys1')
    expect(events).toContain('/me/memberships')
    expect(events).toContain('/me/subscriptions')
    expect(events).toContain('/systems/sys1/manifest')
  })

  it('renders subscribed modules in My Modules and the rest in Other Modules', async () => {
    const core = makeModule('core', { name: 'Core', is_core: true })
    const expansion = makeModule('expansion', { name: 'Expansion', sort_order: 1 })
    const other = makeModule('other', { name: 'Other', sort_order: 2 })

    mockDetailApi({
      modules: [core, expansion, other],
      subscribedModuleIds: ['core', 'expansion'],
    })

    const { wrapper } = await mountView()

    const myModules = wrapper.find('[data-test="my-modules"]')
    const otherModules = wrapper.find('[data-test="other-modules"]')

    expect(myModules.text()).toContain('Core')
    expect(myModules.text()).toContain('Expansion')
    expect(myModules.text()).not.toContain('Other')
    expect(otherModules.text()).toContain('Other')
    expect(otherModules.text()).not.toContain('Expansion')
  })

  it('highlights exactly the reader composed active set', async () => {
    const core = makeModule('core', { name: 'Core', is_core: true })
    const expansion = makeModule('expansion', { name: 'Expansion', sort_order: 1 })
    const other = makeModule('other', { name: 'Other', sort_order: 2 })

    mockDetailApi({
      modules: [core, expansion, other],
      subscribedModuleIds: ['core', 'expansion'],
      selectedModuleId: 'expansion',
    })

    const { wrapper } = await mountView()

    expect(
      wrapper.find('[data-test="module-card"][data-module-id="core"]').attributes('data-active'),
    ).toBe('true')
    expect(
      wrapper
        .find('[data-test="module-card"][data-module-id="expansion"]')
        .attributes('data-active'),
    ).toBe('true')
    expect(
      wrapper.find('[data-test="module-card"][data-module-id="other"]').attributes('data-active'),
    ).toBe('false')
  })

  it('highlights only the core module when no module is selected', async () => {
    const core = makeModule('core', { name: 'Core', is_core: true })
    const viewable = makeModule('viewable', { name: 'Viewable', sort_order: 1 })
    viewable.permissions = { ...noModulePermissions, 'content.view_released': true }
    const hidden = makeModule('hidden', { name: 'Hidden', sort_order: 2 })

    mockDetailApi({
      modules: [core, viewable, hidden],
      subscribedModuleIds: ['core'],
      selectedModuleId: null,
    })

    const { wrapper } = await mountView()

    expect(
      wrapper.find('[data-test="module-card"][data-module-id="core"]').attributes('data-active'),
    ).toBe('true')
    expect(
      wrapper
        .find('[data-test="module-card"][data-module-id="viewable"]')
        .attributes('data-active'),
    ).toBe('false')
    expect(
      wrapper.find('[data-test="module-card"][data-module-id="hidden"]').attributes('data-active'),
    ).toBe('false')
  })

  it('hides the system gear without system.manage', async () => {
    mockDetailApi({ system: makeSystem(), modules: [makeModule('core', { is_core: true })] })

    const { wrapper } = await mountView()

    expect(wrapper.find('[data-test="system-edit-gear"]').exists()).toBe(false)
  })

  it('shows the system gear when system.manage is granted', async () => {
    mockDetailApi({
      system: makeSystem({ permissions: { ...noSystemPermissions, 'system.manage': true } }),
      modules: [makeModule('core', { is_core: true })],
    })

    const { wrapper } = await mountView()

    expect(wrapper.find('[data-test="system-edit-gear"]').exists()).toBe(true)
  })

  it('shows module gears only where module.update is granted, ignoring role flags', async () => {
    const editable = makeModule('editable', { name: 'Editable', sort_order: 1 })
    editable.permissions = { ...noModulePermissions, 'module.update': true }
    const notEditable = makeModule('not-editable', { name: 'Not Editable', sort_order: 2 })
    const core = makeModule('core', { name: 'Core', is_core: true })

    mockDetailApi({
      system: makeSystem({
        permissions: { ...noSystemPermissions, 'membership.manage': true },
      }),
      modules: [core, editable, notEditable],
      subscribedModuleIds: ['core', 'not-editable'],
      editorsByModuleId: { core: true, 'not-editable': true },
      systemAdmin: true,
    })

    const { wrapper } = await mountView()

    const editableCard = wrapper.find('[data-test="module-card"][data-module-id="editable"]')
    const notEditableCard = wrapper.find('[data-test="module-card"][data-module-id="not-editable"]')
    const coreCard = wrapper.find('[data-test="module-card"][data-module-id="core"]')

    expect(editableCard.find('[data-test="module-edit-gear"]').exists()).toBe(true)
    expect(notEditableCard.find('[data-test="module-edit-gear"]').exists()).toBe(false)
    expect(coreCard.find('[data-test="module-edit-gear"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="system-edit-gear"]').exists()).toBe(false)
  })

  it('shows each module release status from the manifest', async () => {
    const core = makeModule('core', { name: 'Core', is_core: true })
    const expansion = makeModule('expansion', { name: 'Expansion', sort_order: 1 })

    mockDetailApi({
      modules: [core, expansion],
      subscribedModuleIds: ['core', 'expansion'],
      manifest: [
        {
          module_id: 'core',
          version_id: 'ver1',
          version_string: '1.0.0',
          released_at: '2024-05-01T12:00:00Z',
          revision: 0,
          content: null,
        },
      ],
    })

    const { wrapper } = await mountView()

    const coreCard = wrapper.find('[data-test="module-card"][data-module-id="core"]')
    const expansionCard = wrapper.find('[data-test="module-card"][data-module-id="expansion"]')

    expect(coreCard.find('[data-test="module-release-badge"]').text()).toContain('v1.0.0')
    expect(expansionCard.find('[data-test="module-release-badge"]').text()).toBe('Not released')
  })

  it('does not render a previously loaded system while the route system is loading', async () => {
    useSystemStore().currentSystem = makeSystem({ id: 'old-system', name: 'Old System' })

    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1' || url === '/systems/sys1/modules') {
        return new Promise(() => {})
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    const router = makeRouter()
    await router.push('/systems/sys1/details')
    const wrapper = mount(SystemDetailView, { global: { plugins: [router] } })
    await flushPromises()

    expect(wrapper.text()).not.toContain('Old System')
  })

  it('navigates to the module detail, edit module and edit system views', async () => {
    const editable = makeModule('editable', { name: 'Editable' })
    editable.permissions = { ...noModulePermissions, 'module.update': true }

    mockDetailApi({
      system: makeSystem({ permissions: { ...noSystemPermissions, 'system.manage': true } }),
      modules: [makeModule('core', { is_core: true }), editable],
      subscribedModuleIds: ['core', 'editable'],
    })

    const { wrapper, router } = await mountView()

    await wrapper.find('[data-test="system-edit-gear"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('system-edit')
    expect(router.currentRoute.value.params.systemId).toBe('sys1')

    await router.push('/systems/sys1/details')
    await wrapper.find('[data-test="module-card"][data-module-id="editable"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('system-module')
    expect(router.currentRoute.value.params.moduleId).toBe('editable')

    await router.push('/systems/sys1/details')
    await wrapper.find('[data-test="module-edit-gear"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('system-module-edit')
    expect(router.currentRoute.value.params.moduleId).toBe('editable')
  })
})
