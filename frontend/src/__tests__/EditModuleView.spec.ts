import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createMemoryHistory, type Router } from 'vue-router'
import { defineComponent } from 'vue'

const mockGet = vi.fn()
const mockPut = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: vi.fn(),
    put: mockPut,
    del: vi.fn(),
    patch: vi.fn(),
    loading: mockLoading,
  })),
}))

const { mockToastSuccess, mockToastError } = vi.hoisted(() => ({
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}))

vi.mock('vue-sonner', () => ({
  toast: { success: mockToastSuccess, error: mockToastError },
}))

import EditModuleView from '@/views/EditModuleView.vue'
import { useSystemStore } from '@/stores/system'
import type { Module, ModulePermissions, System } from '@/types/domain'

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

function makeSystem(): System {
  return {
    id: 'sys1',
    slug: 'sys-one',
    name: 'System One',
    description: null,
    config: null,
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeModule(overrides: Partial<Module> = {}): Module {
  return {
    id: 'mod1',
    system_id: 'sys1',
    slug: 'module-one',
    name: 'Module One',
    description: 'Module description',
    config: { cover_image: 'https://example.com/old.png', author_notes: 'keep me' },
    is_core: false,
    sort_order: 3,
    draft_revision: 0,
    permissions: { ...noModulePermissions, 'module.update': true },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

function mockEditApi(module: Module): void {
  mockGet.mockImplementation((url: string) => {
    if (url === '/systems/sys1') {
      return Promise.resolve({ ok: true, data: { data: makeSystem() } })
    }
    if (url === '/systems/sys1/modules') {
      return Promise.resolve({ ok: true, data: { data: [module] } })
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
        name: 'system-module-edit',
        path: '/systems/:systemId/modules/:moduleId/edit',
        component: EditModuleView,
      },
    ],
  })
}

async function mountView(): Promise<{ wrapper: ReturnType<typeof mount>; router: Router }> {
  const router = makeRouter()
  await router.push('/systems/sys1/modules/mod1/edit')
  const wrapper = mount(EditModuleView, { global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, router }
}

describe('EditModuleView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockPut.mockReset()
    mockToastSuccess.mockReset()
    mockToastError.mockReset()
  })

  it('loads the module on a deep link and prefills the form', async () => {
    mockEditApi(makeModule())

    const { wrapper } = await mountView()

    expect(mockGet).toHaveBeenCalledWith(
      '/systems/sys1',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    expect(mockGet).toHaveBeenCalledWith(
      '/systems/sys1/modules',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    expect((wrapper.find('[data-test="module-name"]').element as HTMLInputElement).value).toBe(
      'Module One',
    )
    expect(
      (wrapper.find('[data-test="module-description"]').element as HTMLTextAreaElement).value,
    ).toBe('Module description')
    expect(
      (wrapper.find('[data-test="module-cover-image"]').element as HTMLInputElement).value,
    ).toBe('https://example.com/old.png')
  })

  it('cancels a conflicting reader session before entering the system on load', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = { ...makeSystem(), id: 'old-system', name: 'Old System' }
    mockEditApi(makeModule())
    const cancel = vi.spyOn(systemStore, 'cancelSystemEntry')
    const enter = vi.spyOn(systemStore, 'enterSystem')

    const { wrapper } = await mountView()

    expect(cancel).toHaveBeenCalledTimes(1)
    expect(enter).toHaveBeenCalledWith('sys1')
    expect(cancel.mock.invocationCallOrder[0]).toBeLessThan(enter.mock.invocationCallOrder[0]!)
    expect((wrapper.find('[data-test="module-name"]').element as HTMLInputElement).value).toBe(
      'Module One',
    )
    expect(mockGet).not.toHaveBeenCalledWith('/me/memberships')
    expect(mockGet).not.toHaveBeenCalledWith('/me/subscriptions')
    expect(mockGet).not.toHaveBeenCalledWith('/systems/sys1/manifest', expect.anything())
  })

  it('re-enters an already-current system without cancelling and prefills the module', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem()
    systemStore.modulesBySystem = { sys1: [makeModule()] }
    mockEditApi(makeModule())
    const cancel = vi.spyOn(systemStore, 'cancelSystemEntry')
    const enter = vi.spyOn(systemStore, 'enterSystem')

    const { wrapper } = await mountView()

    expect(cancel).not.toHaveBeenCalled()
    expect(enter).toHaveBeenCalledWith('sys1')
    expect((wrapper.find('[data-test="module-name"]').element as HTMLInputElement).value).toBe(
      'Module One',
    )
  })

  it('renders the image preview when a cover image is set', async () => {
    mockEditApi(makeModule())

    const { wrapper } = await mountView()

    const preview = wrapper.find('[data-test="module-cover-preview"]')
    expect(preview.attributes('src')).toBe('https://example.com/old.png')
    expect(preview.attributes('alt')).toBe('Module One cover preview')
  })

  it('saves name, description and image while merging the existing module config', async () => {
    const updated = makeModule({ name: 'Renamed' })
    mockEditApi(makeModule())
    mockPut.mockResolvedValue({ ok: true, data: { data: updated } })

    const { wrapper, router } = await mountView()

    await wrapper.find('[data-test="module-name"]').setValue('Renamed')
    await wrapper.find('[data-test="module-description"]').setValue('New description')
    await wrapper.find('[data-test="module-cover-image"]').setValue('https://example.com/new.png')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockPut).toHaveBeenCalledWith('/systems/sys1/modules/mod1', {
      slug: 'module-one',
      name: 'Renamed',
      description: 'New description',
      config: {
        cover_image: 'https://example.com/new.png',
        author_notes: 'keep me',
      },
      sort_order: 3,
    })
    expect(mockToastSuccess).toHaveBeenCalledWith('Module updated.')
    expect(router.currentRoute.value.name).toBe('system-details')
  })

  it('maps server validation errors into the form', async () => {
    mockEditApi(makeModule())
    mockPut.mockResolvedValue({
      ok: false,
      errors: {
        name: 'The name field is required.',
        'config.cover_image': 'The config.cover image field must be a valid URL.',
      },
    })

    const { wrapper, router } = await mountView()

    await wrapper.find('[data-test="module-cover-image"]').setValue('not-a-url')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('The name field is required.')
    expect(wrapper.text()).toContain('The config.cover image field must be a valid URL.')
    expect(mockToastError).toHaveBeenCalledWith('Could not save the module.')
    expect(router.currentRoute.value.name).toBe('system-module-edit')
  })

  it('goes back through history from the header Back button', async () => {
    mockEditApi(makeModule())
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(2)
    const { wrapper, router } = await mountView()
    const back = vi.spyOn(router, 'back').mockImplementation(() => {})

    await wrapper.find('button[aria-label="Back"]').trigger('click')

    expect(back).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.name).toBe('system-module-edit')
    vi.restoreAllMocks()
  })

  it('falls back to system details from Cancel when there is no history', async () => {
    mockEditApi(makeModule())
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(1)
    const { wrapper, router } = await mountView()

    const cancel = wrapper.findAll('button').find((button) => button.text() === 'Cancel')
    await cancel!.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('system-details')
    expect(router.currentRoute.value.params.systemId).toBe('sys1')
  })

  it('hides the form without module.update', async () => {
    mockEditApi(makeModule({ permissions: { ...noModulePermissions } }))

    const { wrapper } = await mountView()

    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('[data-test="not-allowed"]').exists()).toBe(true)
  })

  it('shows a not-found state for an unknown module', async () => {
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem() } })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    const { wrapper } = await mountView()

    expect(wrapper.find('[data-test="not-found"]').exists()).toBe(true)
    expect(wrapper.find('form').exists()).toBe(false)
  })
})
