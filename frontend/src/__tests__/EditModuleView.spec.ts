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
import { makePermissions } from './helpers/fakeContentSource'
import type { Module, System } from '@/types/domain'

function makeSystem(permissions: Partial<System['permissions']> = {}): System {
  return {
    id: 'sys1',
    slug: 'sys-one',
    name: 'System One',
    description: null,
    config: null,
    permissions: {
      'system.manage': false,
      'membership.manage': false,
      'module.create': false,
      ...permissions,
    },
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
    permissions: makePermissions({ 'module.update': true }),
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

function mockEditApi(module: Module, system: System = makeSystem()): void {
  mockGet.mockImplementation((url: string) => {
    if (url === '/systems/sys1') {
      return Promise.resolve({ ok: true, data: { data: system } })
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

  it('hides the form without module.update', async () => {
    mockEditApi(makeModule({ permissions: makePermissions() }))

    const { wrapper } = await mountView()

    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('[data-test="not-allowed"]').text()).toBe(
      'You do not have permission to edit this module.',
    )
  })

  it('shows the reset proofreading action to system admins', async () => {
    mockEditApi(makeModule(), makeSystem({ 'system.manage': true }))

    const { wrapper } = await mountView()

    expect(wrapper.find('[data-test="reset-proofreading"]').exists()).toBe(true)
  })

  it('hides the reset proofreading action from module editors without system.manage', async () => {
    mockEditApi(makeModule(), makeSystem({ 'system.manage': false }))

    const { wrapper } = await mountView()

    expect(wrapper.find('form').exists()).toBe(true)
    expect(wrapper.find('[data-test="reset-proofreading"]').exists()).toBe(false)
  })

  it('hides the reset proofreading action from plain members', async () => {
    mockEditApi(
      makeModule({ permissions: makePermissions() }),
      makeSystem({ 'system.manage': false }),
    )

    const { wrapper } = await mountView()

    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('[data-test="reset-proofreading"]').exists()).toBe(false)
  })

  it('shows a not-found state for an unknown module', async () => {
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1') {
        return Promise.resolve({ ok: true, data: { data: makeSystem() } })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    const { wrapper } = await mountView()

    expect(wrapper.find('[data-test="not-found"]').text()).toBe('Module not found.')
    expect(wrapper.find('form').exists()).toBe(false)
  })
})
