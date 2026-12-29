import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref, defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'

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

function passthrough(name: string) {
  return defineComponent({ name, template: '<div><slot /></div>' })
}

vi.mock('@/components/systems/CreateModuleDialog.vue', () => ({
  default: passthrough('CreateModuleDialogStub'),
}))
vi.mock('@/components/systems/DeleteConfirmDialog.vue', () => ({
  default: passthrough('DeleteConfirmDialogStub'),
}))
vi.mock('@/components/systems/ReleaseVersionDialog.vue', () => ({
  default: passthrough('ReleaseVersionDialogStub'),
}))

import SystemCard from '@/components/systems/SystemCard.vue'
import type { System, SystemPermissions, Membership } from '@/types/domain'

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

function makeMembership(): Membership {
  return {
    id: 'mem1',
    system_id: 'sys1',
    user_id: 'user1',
    admin: false,
    proofreader: false,
    config: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

const RouteStub = defineComponent({ name: 'RouteStub', template: '<div />' })

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'home', path: '/', component: RouteStub },
      { name: 'system', path: '/systems/:systemId', component: RouteStub },
      { name: 'system-details', path: '/systems/:systemId/details', component: RouteStub },
    ],
  })
}

async function mountCard(membership: Membership | null = makeMembership()) {
  const router = makeRouter()
  await router.push('/')
  const wrapper = mount(SystemCard, {
    props: { system: makeSystem(), membership },
    global: { plugins: [router] },
  })
  return { wrapper, router }
}

describe('SystemCard', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
  })

  it('opens the reader when a My System card is clicked', async () => {
    const { wrapper, router } = await mountCard()

    await wrapper.find('[data-test="system-card-header"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('system')
    expect(router.currentRoute.value.params.systemId).toBe('sys1')
  })

  it('opens System Detail from the gear without also opening the reader', async () => {
    const { wrapper, router } = await mountCard()

    const gear = wrapper.find('[data-test="system-details-gear"]')
    expect(gear.exists()).toBe(true)
    expect(gear.attributes('aria-label')).toBe('System details')

    await gear.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('system-details')
    expect(router.currentRoute.value.params.systemId).toBe('sys1')
  })

  it('does not offer the details gear on non-member cards', async () => {
    const { wrapper } = await mountCard(null)

    expect(wrapper.find('[data-test="system-details-gear"]').exists()).toBe(false)
  })
})
