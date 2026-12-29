import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref, defineComponent, nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'

const mockGet = vi.fn()
const mockPost = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: mockPost,
    put: vi.fn(),
    del: vi.fn(),
    patch: vi.fn(),
    loading: mockLoading,
  })),
}))

vi.mock('@/components/ui/button', () => ({
  Button: defineComponent({
    name: 'ButtonStub',
    inheritAttrs: false,
    emits: ['click'],
    template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>',
  }),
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

import SystemPresentationView from '@/views/SystemPresentationView.vue'
import { toast } from 'vue-sonner'
import { useShortcutStore } from '@/stores/shortcut'
import type { Membership, PresentationSystem, Subscription } from '@/types/domain'

const passthrough = defineComponent({ template: '<div><slot /></div>' })

function makePresentation(overrides: Partial<PresentationSystem> = {}): PresentationSystem {
  return {
    id: 'sys1',
    slug: 'public-game',
    name: 'Public Game',
    description: 'A game anyone can discover.',
    cover_image: 'https://example.com/cover.png',
    modules: [
      {
        id: 'mod1',
        slug: 'core',
        name: 'Core',
        description: 'The core module.',
        cover_image: 'https://example.com/core.png',
        is_core: true,
        sort_order: 0,
        released: true,
        latest_released_version: '1.2.0',
        released_at: '2024-01-01T00:00:00+00:00',
      },
      {
        id: 'mod2',
        slug: 'expansion',
        name: 'Expansion',
        description: null,
        cover_image: null,
        is_core: false,
        sort_order: 1,
        released: false,
        latest_released_version: null,
        released_at: null,
      },
    ],
    ...overrides,
  }
}

function makeMembership(systemId: string): Membership {
  return {
    id: `mem-${systemId}`,
    system_id: systemId,
    user_id: 'user1',
    admin: false,
    proofreader: false,
    config: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeSubscription(moduleId: string): Subscription {
  return {
    id: `sub-${moduleId}`,
    module_id: moduleId,
    user_id: 'user1',
    editor: false,
  }
}

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: passthrough },
      { path: '/systems/:systemId', name: 'system', component: passthrough },
      {
        path: '/systems/:systemId/presentation',
        name: 'system-presentation',
        component: passthrough,
      },
      {
        path: '/systems/:systemId/modules/:moduleId',
        name: 'system-module',
        component: passthrough,
      },
    ],
  })
}

async function mountView() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = makeRouter()
  await router.push('/systems/sys1/presentation')
  await router.isReady()

  const wrapper = mount(SystemPresentationView, {
    global: {
      plugins: [pinia, router],
    },
  })

  await flushPromises()

  return { wrapper, router }
}

function mockEntitlementEndpoints(options: { joined: boolean }): void {
  mockGet.mockImplementation((url: string) => {
    if (url === '/systems/sys1/presentation') {
      return Promise.resolve({ ok: true, data: { data: makePresentation() } })
    }
    if (url === '/me/memberships') {
      return Promise.resolve({
        ok: true,
        data: { data: options.joined ? [makeMembership('sys1')] : [] },
      })
    }
    if (url === '/me/subscriptions') {
      return Promise.resolve({
        ok: true,
        data: { data: options.joined ? [makeSubscription('mod1')] : [] },
      })
    }
    if (url === '/systems') {
      return Promise.resolve({ ok: true, data: { data: [] } })
    }
    return Promise.resolve({ ok: false, errors: {} })
  })
}

describe('SystemPresentationView', () => {
  beforeEach(() => {
    mockGet.mockReset()
    mockPost.mockReset()
    vi.mocked(toast.success).mockClear()
    vi.mocked(toast.error).mockClear()
  })

  it('renders system metadata, cover image, and modules with release status', async () => {
    mockEntitlementEndpoints({ joined: false })

    const { wrapper } = await mountView()

    expect(mockGet).toHaveBeenCalledWith('/systems/sys1/presentation')

    const text = wrapper.text()
    expect(text).toContain('Public Game')
    expect(text).toContain('A game anyone can discover.')
    expect(text).toContain('Core')
    expect(text).toContain('Expansion')
    expect(text).toContain('1.2.0')
    expect(text).toContain('Not released')

    expect(wrapper.find('[data-test="system-cover"]').attributes('src')).toBe(
      'https://example.com/cover.png',
    )
    expect(wrapper.find('[data-test="module-cover"]').attributes('src')).toBe(
      'https://example.com/core.png',
    )
  })

  it('loads for a non-member without any editing affordances', async () => {
    mockEntitlementEndpoints({ joined: false })

    const { wrapper } = await mountView()

    expect(wrapper.find('[data-test="module-edit-gear"]').exists()).toBe(false)
    expect(wrapper.findAll('[aria-label="Edit system"]')).toHaveLength(0)
    expect(wrapper.findAll('[aria-label="Edit Core"]')).toHaveLength(0)
    expect(wrapper.find('a').exists()).toBe(false)
  })

  it('shows a join action to non-members and a reading entry point to members', async () => {
    mockEntitlementEndpoints({ joined: false })
    const { wrapper: nonMember } = await mountView()

    expect(nonMember.find('[data-test="join-button"]').exists()).toBe(true)
    expect(nonMember.find('[data-test="start-reading"]').exists()).toBe(false)

    mockGet.mockReset()
    mockEntitlementEndpoints({ joined: true })
    const { wrapper: member } = await mountView()

    expect(member.find('[data-test="join-button"]').exists()).toBe(false)
    expect(member.find('[data-test="start-reading"]').exists()).toBe(true)
  })

  it('simulates payment, joins the system, and reflects the resulting entitlement', async () => {
    let joined = false
    mockEntitlementEndpoints({ joined: false })
    mockPost.mockImplementation(async () => {
      joined = true
      mockEntitlementEndpoints({ joined })
      return { ok: true, data: { data: makeMembership('sys1') } }
    })

    const { wrapper } = await mountView()
    const shortcutStore = useShortcutStore()

    expect(shortcutStore.modalCount).toBe(0)
    await wrapper.find('[data-test="join-button"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Simulated payment')
    expect(shortcutStore.modalCount).toBe(1)

    await wrapper.find('[data-test="confirm-payment"]').trigger('click')
    await flushPromises()
    expect(shortcutStore.modalCount).toBe(0)

    await wrapper.find('[data-test="confirm-payment"]').trigger('click')
    await flushPromises()

    expect(mockPost).toHaveBeenCalledWith('/systems/sys1/memberships', { config: {} })
    expect(toast.success).toHaveBeenCalledWith(
      'Payment simulated. You now have access to this system.',
    )
    expect(wrapper.find('[data-test="start-reading"]').exists()).toBe(true)
  })

  it('disables the join actions while the join request is in flight', async () => {
    mockEntitlementEndpoints({ joined: false })
    let resolvePost: ((value: unknown) => void) | undefined
    mockPost.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePost = resolve
        }),
    )

    const { wrapper } = await mountView()

    await wrapper.find('[data-test="join-button"]').trigger('click')
    await wrapper.find('[data-test="confirm-payment"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="confirm-payment"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-test="join-button"]').attributes('disabled')).toBeDefined()

    mockEntitlementEndpoints({ joined: true })
    resolvePost?.({ ok: true, data: { data: makeMembership('sys1') } })
    await flushPromises()

    expect(wrapper.find('[data-test="confirm-payment"]').attributes('disabled')).toBeUndefined()
  })

  it('cancels the simulated payment dialog without joining', async () => {
    mockEntitlementEndpoints({ joined: false })
    const { wrapper } = await mountView()
    const shortcutStore = useShortcutStore()

    await wrapper.find('[data-test="join-button"]').trigger('click')
    await flushPromises()
    expect(shortcutStore.modalCount).toBe(1)

    const dialog = wrapper.find('[data-test="payment-dialog"]')
    const cancel = dialog.findAll('button').find((button) => button.text() === 'Cancel')
    await cancel!.trigger('click')
    await flushPromises()

    expect(shortcutStore.modalCount).toBe(0)
    expect(mockPost).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
    expect(wrapper.find('[data-test="join-button"]').exists()).toBe(true)
  })

  it('lets a non-member open a module detail from the module list', async () => {
    mockEntitlementEndpoints({ joined: false })

    const { wrapper, router } = await mountView()

    await wrapper.find('[data-test="presentation-module"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('system-module')
    expect(router.currentRoute.value.params.systemId).toBe('sys1')
    expect(router.currentRoute.value.params.moduleId).toBe('mod1')
  })

  it('shows an error when joining is refused', async () => {
    mockEntitlementEndpoints({ joined: false })
    mockPost.mockRejectedValue({ type: 'forbidden' })

    const { wrapper } = await mountView()
    const shortcutStore = useShortcutStore()

    await wrapper.find('[data-test="join-button"]').trigger('click')
    await wrapper.find('[data-test="confirm-payment"]').trigger('click')
    await flushPromises()

    expect(toast.error).toHaveBeenCalledWith(
      'Could not join this system. Self-service joining may be disabled.',
    )
    expect(shortcutStore.modalCount).toBe(1)
    expect(wrapper.find('[data-test="join-button"]').exists()).toBe(true)
  })

  it('shows a retryable error when the join response is unsuccessful', async () => {
    mockEntitlementEndpoints({ joined: false })
    mockPost.mockResolvedValue({ ok: false, errors: {} })

    const { wrapper } = await mountView()
    const shortcutStore = useShortcutStore()

    await wrapper.find('[data-test="join-button"]').trigger('click')
    await wrapper.find('[data-test="confirm-payment"]').trigger('click')
    await flushPromises()

    expect(mockPost).toHaveBeenCalledWith('/systems/sys1/memberships', { config: {} })
    expect(toast.error).toHaveBeenCalledWith('Could not join this system. Please try again.')
    expect(shortcutStore.modalCount).toBe(1)
    expect(wrapper.find('[data-test="join-button"]').exists()).toBe(true)
  })

  it('shows a not-found message when the presentation cannot be loaded', async () => {
    mockGet.mockImplementation((url: string) =>
      url === '/systems/sys1/presentation'
        ? Promise.reject(new Error('not found'))
        : Promise.resolve({ ok: true, data: { data: [] } }),
    )

    const { wrapper } = await mountView()

    expect(wrapper.text()).toContain('not available')
  })
})
