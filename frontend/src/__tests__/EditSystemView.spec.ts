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

import EditSystemView from '@/views/EditSystemView.vue'
import { useSystemStore } from '@/stores/system'
import type { System, SystemConfig } from '@/types/domain'

const fullConfig: SystemConfig = {
  global_rule_numbers: true,
  toc_depth: 4,
  proofread_threshold: 5,
  cover_image: 'https://example.com/old.png',
  collapse_examples: false,
  show_images: true,
}

function makeSystem(overrides: Partial<System> = {}): System {
  return {
    id: 'sys1',
    slug: 'sys-one',
    name: 'System One',
    description: 'System description',
    config: fullConfig,
    permissions: { 'system.manage': true, 'membership.manage': true, 'module.create': true },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

function mockEditApi(system: System): void {
  mockGet.mockImplementation((url: string) => {
    if (url === '/systems/sys1') {
      return Promise.resolve({ ok: true, data: { data: system } })
    }
    if (url === '/systems/sys1/modules') {
      return Promise.resolve({ ok: true, data: { data: [] } })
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
      { name: 'system-edit', path: '/systems/:systemId/edit', component: EditSystemView },
    ],
  })
}

async function mountView(): Promise<{ wrapper: ReturnType<typeof mount>; router: Router }> {
  const router = makeRouter()
  await router.push('/systems/sys1/edit')
  const wrapper = mount(EditSystemView, { global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, router }
}

describe('EditSystemView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockPut.mockReset()
    mockToastSuccess.mockReset()
    mockToastError.mockReset()
  })

  it('loads the system on a deep link and prefills the form', async () => {
    mockEditApi(makeSystem())

    const { wrapper } = await mountView()

    expect(mockGet).toHaveBeenCalledWith(
      '/systems/sys1',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    expect((wrapper.find('[data-test="system-name"]').element as HTMLInputElement).value).toBe(
      'System One',
    )
    expect(
      (wrapper.find('[data-test="system-description"]').element as HTMLTextAreaElement).value,
    ).toBe('System description')
    expect(
      (wrapper.find('[data-test="system-cover-image"]').element as HTMLInputElement).value,
    ).toBe('https://example.com/old.png')
    expect(
      (wrapper.find('[data-test="system-toc-depth"]').element as HTMLInputElement).value,
    ).toBe('4')
    expect(wrapper.find('[data-test="system-toc-depth"]').attributes('min')).toBe('0')
    expect(
      wrapper.find('[data-test="system-collapse-examples"]').attributes('data-state'),
    ).toBe('unchecked')
    expect(wrapper.find('[data-test="system-show-images"]').attributes('data-state')).toBe(
      'checked',
    )
  })

  it('cancels a conflicting reader session before entering the system on load', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem({ id: 'old-system', name: 'Old System' })
    mockEditApi(makeSystem())
    const cancel = vi.spyOn(systemStore, 'cancelSystemEntry')
    const enter = vi.spyOn(systemStore, 'enterSystem')

    const { wrapper } = await mountView()

    expect(cancel).toHaveBeenCalledTimes(1)
    expect(enter).toHaveBeenCalledWith('sys1')
    expect(cancel.mock.invocationCallOrder[0]).toBeLessThan(enter.mock.invocationCallOrder[0]!)
    expect((wrapper.find('[data-test="system-name"]').element as HTMLInputElement).value).toBe(
      'System One',
    )
    expect(mockGet).not.toHaveBeenCalledWith('/me/memberships')
    expect(mockGet).not.toHaveBeenCalledWith('/me/subscriptions')
    expect(mockGet).not.toHaveBeenCalledWith('/systems/sys1/manifest', expect.anything())
  })

  it('re-enters an already-current system without cancelling and prefills the form', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem()
    mockEditApi(makeSystem())
    const cancel = vi.spyOn(systemStore, 'cancelSystemEntry')
    const enter = vi.spyOn(systemStore, 'enterSystem')

    const { wrapper } = await mountView()

    expect(cancel).not.toHaveBeenCalled()
    expect(enter).toHaveBeenCalledWith('sys1')
    expect((wrapper.find('[data-test="system-name"]').element as HTMLInputElement).value).toBe(
      'System One',
    )
  })

  it('renders the image preview when a cover image is set', async () => {
    mockEditApi(makeSystem())

    const { wrapper } = await mountView()

    const preview = wrapper.find('[data-test="system-cover-preview"]')
    expect(preview.attributes('src')).toBe('https://example.com/old.png')
    expect(preview.attributes('alt')).toBe('System One cover preview')
  })

  it('submits the complete config so unrelated keys are preserved', async () => {
    const updated = makeSystem({ name: 'Renamed' })
    mockEditApi(makeSystem())
    mockPut.mockResolvedValue({ ok: true, data: { data: updated } })

    const { wrapper, router } = await mountView()

    await wrapper.find('[data-test="system-name"]').setValue('Renamed')
    await wrapper.find('[data-test="system-description"]').setValue('New description')
    await wrapper.find('[data-test="system-cover-image"]').setValue('https://example.com/new.png')
    await wrapper.find('[data-test="system-collapse-examples"]').trigger('click')
    await wrapper.find('[data-test="system-show-images"]').trigger('click')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockPut).toHaveBeenCalledWith('/systems/sys1', {
      name: 'Renamed',
      description: 'New description',
      config: {
        global_rule_numbers: true,
        toc_depth: 4,
        proofread_threshold: 5,
        cover_image: 'https://example.com/new.png',
        collapse_examples: true,
        show_images: false,
      },
    })
    expect(mockToastSuccess).toHaveBeenCalledWith('System updated.')
    expect(router.currentRoute.value.name).toBe('system-details')
  })

  it('defaults toc_depth to 0 when config is missing', async () => {
    mockEditApi(makeSystem({ config: null }))
    mockPut.mockResolvedValue({ ok: true, data: { data: makeSystem() } })

    const { wrapper } = await mountView()
    const tocDepth = wrapper.find('[data-test="system-toc-depth"]')
    expect((tocDepth.element as HTMLInputElement).value).toBe('0')
    expect(tocDepth.attributes('min')).toBe('0')

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockPut).toHaveBeenCalledWith(
      '/systems/sys1',
      expect.objectContaining({
        config: expect.objectContaining({ toc_depth: 0 }),
      }),
    )
  })

  it('accepts toc_depth 0 from the edit form input', async () => {
    mockEditApi(makeSystem())
    mockPut.mockResolvedValue({ ok: true, data: { data: makeSystem() } })

    const { wrapper } = await mountView()
    await wrapper.find('[data-test="system-toc-depth"]').setValue('0')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockPut).toHaveBeenCalledWith(
      '/systems/sys1',
      expect.objectContaining({
        config: expect.objectContaining({ toc_depth: 0 }),
      }),
    )
  })

  it('submits an edited toc_depth value', async () => {
    mockEditApi(makeSystem())
    mockPut.mockResolvedValue({ ok: true, data: { data: makeSystem() } })

    const { wrapper } = await mountView()
    await wrapper.find('[data-test="system-toc-depth"]').setValue('1')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockPut).toHaveBeenCalledWith(
      '/systems/sys1',
      expect.objectContaining({
        config: expect.objectContaining({ toc_depth: 1 }),
      }),
    )
  })

  it('maps server validation errors into the form', async () => {
    mockEditApi(makeSystem())
    mockPut.mockResolvedValue({
      ok: false,
      errors: {
        name: 'The name field is required.',
        'config.cover_image': 'The config.cover image field must be a valid URL.',
      },
    })

    const { wrapper, router } = await mountView()

    await wrapper.find('[data-test="system-cover-image"]').setValue('not-a-url')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('The name field is required.')
    expect(wrapper.text()).toContain('The config.cover image field must be a valid URL.')
    expect(mockToastError).toHaveBeenCalledWith('Could not save the system.')
    expect(router.currentRoute.value.name).toBe('system-edit')
  })

  it('goes back through history from the header Back button', async () => {
    mockEditApi(makeSystem())
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(2)
    const { wrapper, router } = await mountView()
    const back = vi.spyOn(router, 'back').mockImplementation(() => {})

    await wrapper.find('button[aria-label="Back"]').trigger('click')

    expect(back).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.name).toBe('system-edit')
    vi.restoreAllMocks()
  })

  it('falls back to system details from Cancel when there is no history', async () => {
    mockEditApi(makeSystem())
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(1)
    const { wrapper, router } = await mountView()

    const cancel = wrapper.findAll('button').find((button) => button.text() === 'Cancel')
    await cancel!.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('system-details')
    expect(router.currentRoute.value.params.systemId).toBe('sys1')
  })

  it('shows a not-found state for an unknown system', async () => {
    mockGet.mockImplementation((url: string) =>
      url === '/systems/sys1'
        ? Promise.resolve({ ok: false, errors: {} })
        : Promise.resolve({ ok: true, data: { data: [] } }),
    )

    const { wrapper } = await mountView()

    expect(wrapper.find('[data-test="not-found"]').exists()).toBe(true)
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('hides the form without system.manage', async () => {
    mockEditApi(
      makeSystem({
        permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
      }),
    )

    const { wrapper } = await mountView()

    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('[data-test="not-allowed"]').exists()).toBe(true)
  })
})
