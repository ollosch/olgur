import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory, type Router } from 'vue-router'
import { defineComponent } from 'vue'

const { mockToastSuccess, mockToastError } = vi.hoisted(() => ({
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}))

vi.mock('vue-sonner', () => ({
  toast: { success: mockToastSuccess, error: mockToastError },
}))

import MetadataEditForm from '@/components/systems/MetadataEditForm.vue'
import type { MetadataFormValues } from '@/components/systems/metadataForm'
import type { ApiResult } from '@/lib/http'

const RouteStub = defineComponent({ name: 'RouteStub', template: '<div />' })

function makeRouter(): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'system-details', path: '/systems/:systemId/details', component: RouteStub },
      { name: 'system-edit', path: '/systems/:systemId/edit', component: RouteStub },
    ],
  })
}

interface FormProps {
  loading: boolean
  notFound: boolean
  notFoundMessage: string
  allowed: boolean
  notAllowedMessage: string
  title: string
  description: string
  testPrefix: string
  entityName: string
  systemId: string
  initialValues: MetadataFormValues
  saving: boolean
  successMessage: string
  errorMessage: string
  save: (values: MetadataFormValues) => Promise<ApiResult<unknown>>
}

function makeProps(overrides: Partial<FormProps> = {}): FormProps {
  return {
    loading: false,
    notFound: false,
    notFoundMessage: 'System not found.',
    allowed: true,
    notAllowedMessage: 'You do not have permission to edit this system.',
    title: 'Edit System',
    description: "Update this system's name, description and cover image.",
    testPrefix: 'system',
    entityName: 'System One',
    systemId: 'sys1',
    initialValues: {
      name: 'System One',
      description: 'System description',
      cover_image: 'https://example.com/old.png',
    },
    saving: false,
    successMessage: 'System updated.',
    errorMessage: 'Could not save the system.',
    save: vi.fn(async () => ({ ok: true as const, data: null })),
    ...overrides,
  }
}

async function mountForm(overrides: Partial<FormProps> = {}) {
  const router = makeRouter()
  await router.push('/systems/sys1/edit')
  await router.isReady()
  const props = makeProps(overrides)
  const wrapper = mount(MetadataEditForm, {
    props,
    global: { plugins: [router] },
  })
  return { wrapper, router, props }
}

describe('MetadataEditForm', () => {
  beforeEach(() => {
    mockToastSuccess.mockReset()
    mockToastError.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('prefills the fields, previews the image, and saves through the supplied operation', async () => {
    const save = vi.fn(async () => ({ ok: true as const, data: null }))
    const { wrapper, router } = await mountForm({ save })

    expect((wrapper.find('[data-test="system-name"]').element as HTMLInputElement).value).toBe(
      'System One',
    )
    expect(
      (wrapper.find('[data-test="system-description"]').element as HTMLTextAreaElement).value,
    ).toBe('System description')
    expect(
      (wrapper.find('[data-test="system-cover-image"]').element as HTMLInputElement).value,
    ).toBe('https://example.com/old.png')

    const preview = wrapper.find('[data-test="system-cover-preview"]')
    expect(preview.attributes('src')).toBe('https://example.com/old.png')
    expect(preview.attributes('alt')).toBe('System One cover preview')

    await wrapper.find('[data-test="system-name"]').setValue('Renamed')
    await wrapper.find('[data-test="system-description"]').setValue('New description')
    await wrapper.find('[data-test="system-cover-image"]').setValue('https://example.com/new.png')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(save).toHaveBeenCalledWith({
      name: 'Renamed',
      description: 'New description',
      cover_image: 'https://example.com/new.png',
    })
    expect(mockToastSuccess).toHaveBeenCalledWith('System updated.')
    expect(router.currentRoute.value.name).toBe('system-details')
    expect(router.currentRoute.value.params.systemId).toBe('sys1')
  })

  it('maps server validation errors and reports the error message', async () => {
    const save = vi.fn(async (): Promise<ApiResult<unknown>> => ({
      ok: false,
      errors: {
        name: 'The name field is required.',
        'config.cover_image': 'The config.cover image field must be a valid URL.',
      },
    }))
    const { wrapper, router } = await mountForm({ save })

    await wrapper.find('[data-test="system-cover-image"]').setValue('not-a-url')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('The name field is required.')
    expect(wrapper.text()).toContain('The config.cover image field must be a valid URL.')
    expect(mockToastError).toHaveBeenCalledWith('Could not save the system.')
    expect(router.currentRoute.value.name).toBe('system-edit')
  })

  it('goes back through history from the header Back button', async () => {
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(2)
    const { wrapper, router } = await mountForm()
    const back = vi.spyOn(router, 'back').mockImplementation(() => {})

    await wrapper.find('button[aria-label="Back"]').trigger('click')

    expect(back).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.name).toBe('system-edit')
  })

  it('falls back to system details from Cancel when there is no history', async () => {
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(1)
    const { wrapper, router } = await mountForm()

    const cancel = wrapper.findAll('button').find((button) => button.text() === 'Cancel')
    await cancel!.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('system-details')
    expect(router.currentRoute.value.params.systemId).toBe('sys1')
  })

  it('shows the loading, not-found, and not-allowed states instead of the form', async () => {
    const { wrapper } = await mountForm({ loading: true })

    expect(wrapper.text()).toContain('Loading...')
    expect(wrapper.find('form').exists()).toBe(false)

    await wrapper.setProps({ loading: false, notFound: true })
    expect(wrapper.find('[data-test="not-found"]').text()).toBe('System not found.')
    expect(wrapper.find('form').exists()).toBe(false)

    await wrapper.setProps({ notFound: false, allowed: false })
    expect(wrapper.find('[data-test="not-allowed"]').text()).toBe(
      'You do not have permission to edit this system.',
    )
    expect(wrapper.find('form').exists()).toBe(false)
  })
})
