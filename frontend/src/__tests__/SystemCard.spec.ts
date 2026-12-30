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
import {
  makeMembership,
  makeModule as sharedModule,
  makeSystem as sharedSystem,
} from './helpers/fakeContentSource'
import type { System, Membership, Module } from '@/types/domain'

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
  system: System = sharedSystem('sys1'),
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
    const { wrapper } = await mountCard(makeMembership(), sharedSystem('sys1'), [sharedModule({ id: 'mod1', isCore: false })])
    await expandCard(wrapper)

    const texts = buttonTexts(wrapper)
    expect(texts).not.toContain('+ New Module')
    expect(texts).not.toContain('Delete')
    expect(texts).not.toContain('Version')
  })

  it('shows New Module with module.create and opens the create dialog', async () => {
    const system = sharedSystem('sys1', {
      permissions: { 'module.create': true },
    })
    const { wrapper } = await mountCard(makeMembership(), system, [sharedModule({ id: 'mod1', isCore: false })])
    await expandCard(wrapper)

    const create = wrapper.findAll('button').find((b) => b.text().trim() === '+ New Module')
    expect(create).toBeDefined()
    expect(buttonTexts(wrapper)).not.toContain('Delete')

    await create!.trigger('click')
    expect(wrapper.findComponent({ name: 'CreateModuleDialogStub' }).exists()).toBe(true)
  })

  it('gates each module Delete on that module permission instead of system.manage', async () => {
    const modules = [
      sharedModule({ id: 'deletable', isCore: false }, { permissions: { 'module.delete': true } }),
      sharedModule({ id: 'locked', isCore: false }),
    ]
    const { wrapper } = await mountCard(makeMembership(), sharedSystem('sys1'), modules)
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
      sharedModule({ id: 'publishing', isCore: false }, { permissions: { 'version.publish': true } }),
      sharedModule({ id: 'plain', isCore: false }),
    ]
    const { wrapper } = await mountCard(makeMembership(), sharedSystem('sys1'), modules)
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
    const system = sharedSystem('sys1', {
      permissions: {
        'system.manage': true,
        'membership.manage': true,
        'module.create': true,
      },
    })
    const modules = [
      sharedModule(
        { id: 'managed', isCore: false },
        { permissions: { 'module.delete': true, 'version.publish': true } },
      ),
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
