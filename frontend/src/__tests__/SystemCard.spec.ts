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
import { useSystemStore } from '@/stores/system'
import type {
  System,
  SystemPermissions,
  Membership,
  Module,
  ModulePermissions,
} from '@/types/domain'

const noSystemPermissions: SystemPermissions = {
  'system.manage': false,
  'membership.manage': false,
  'module.create': false,
}

const noModulePermissions: ModulePermissions = {
  'module.update': false,
  'module.delete': false,
  'content.view_draft': false,
  'content.view_released': true,
  'content.edit': false,
  'content.proofread': false,
  'version.publish': false,
  'version.amend_latest': false,
  'subscription.manage': false,
}

function makeModule(
  id: string,
  overrides: Partial<Omit<Module, 'permissions'>> & {
    permissions?: Partial<ModulePermissions>
  } = {},
): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name: `Module ${id}`,
    description: null,
    config: null,
    is_core: false,
    sort_order: 0,
    draft_revision: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
    permissions: { ...noModulePermissions, ...overrides.permissions },
  }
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

async function mountCard(
  membership: Membership | null = makeMembership(),
  system: System = makeSystem(),
  modules: Module[] = [],
) {
  const router = makeRouter()
  await router.push('/')
  useSystemStore().modulesBySystem = { [system.id]: modules }
  const wrapper = mount(SystemCard, {
    props: { system, membership },
    global: { plugins: [router] },
  })
  return { wrapper, router }
}

async function expandCard(wrapper: ReturnType<typeof mount>) {
  await wrapper.find('button[aria-label="Expand modules"]').trigger('click')
  await flushPromises()
}

function buttonTexts(wrapper: ReturnType<typeof mount>): string[] {
  return wrapper.findAll('button').map((button) => button.text().trim())
}

function moduleRow(wrapper: ReturnType<typeof mount>, moduleId: string) {
  return wrapper.findAll('li').find((row) => row.text().includes(`Module ${moduleId}`))!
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

  it('hides create, delete, and version actions from a plain member', async () => {
    const { wrapper } = await mountCard(makeMembership(), makeSystem(), [makeModule('mod1')])
    await expandCard(wrapper)

    const texts = buttonTexts(wrapper)
    expect(texts).not.toContain('+ New Module')
    expect(texts).not.toContain('Delete')
    expect(texts).not.toContain('Version')
  })

  it('shows New Module with module.create and opens the create dialog', async () => {
    const system = makeSystem({
      permissions: { ...noSystemPermissions, 'module.create': true },
    })
    const { wrapper } = await mountCard(makeMembership(), system, [makeModule('mod1')])
    await expandCard(wrapper)

    const create = wrapper.findAll('button').find((b) => b.text().trim() === '+ New Module')
    expect(create).toBeDefined()
    expect(buttonTexts(wrapper)).not.toContain('Delete')

    await create!.trigger('click')
    expect(wrapper.findComponent({ name: 'CreateModuleDialogStub' }).exists()).toBe(true)
  })

  it('gates each module Delete on that module permission instead of system.manage', async () => {
    const modules = [
      makeModule('deletable', { permissions: { 'module.delete': true } }),
      makeModule('locked'),
    ]
    const { wrapper } = await mountCard(makeMembership(), makeSystem(), modules)
    await expandCard(wrapper)

    expect(
      moduleRow(wrapper, 'deletable')
        .findAll('button')
        .some((b) => b.text().trim() === 'Delete'),
    ).toBe(true)
    expect(
      moduleRow(wrapper, 'locked')
        .findAll('button')
        .some((b) => b.text().trim() === 'Delete'),
    ).toBe(false)
    const headerTexts = wrapper
      .find('[data-test="system-card-header"]')
      .findAll('button')
      .map((b) => b.text().trim())
    expect(headerTexts).not.toContain('Delete')
  })

  it('shows Version only for modules with version.publish', async () => {
    const modules = [
      makeModule('publishing', { permissions: { 'version.publish': true } }),
      makeModule('plain'),
    ]
    const { wrapper } = await mountCard(makeMembership(), makeSystem(), modules)
    await expandCard(wrapper)

    expect(
      moduleRow(wrapper, 'publishing')
        .findAll('button')
        .some((b) => b.text().trim() === 'Version'),
    ).toBe(true)
    expect(
      moduleRow(wrapper, 'plain')
        .findAll('button')
        .some((b) => b.text().trim() === 'Version'),
    ).toBe(false)
  })

  it('shows the expected actions for a system admin', async () => {
    const system = makeSystem({
      permissions: {
        'system.manage': true,
        'membership.manage': true,
        'module.create': true,
      },
    })
    const modules = [
      makeModule('managed', {
        permissions: { 'module.delete': true, 'version.publish': true },
      }),
    ]
    const { wrapper } = await mountCard(makeMembership(), system, modules)
    await expandCard(wrapper)

    expect(buttonTexts(wrapper)).toContain('Delete')
    expect(buttonTexts(wrapper)).toContain('+ New Module')
    expect(buttonTexts(wrapper)).toContain('Version')
    expect(
      moduleRow(wrapper, 'managed')
        .findAll('button')
        .map((b) => b.text().trim()),
    ).toEqual(expect.arrayContaining(['Delete', 'Version']))
  })
})
