import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'

const mockGet = vi.fn()
const mockPut = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    put: mockPut,
    loading: mockLoading,
  })),
}))

import { useMemberManagementStore } from '@/stores/memberManagement'
import { useSystemStore } from '@/stores/system'
import ManageMembersDialog from '@/components/systems/ManageMembersDialog.vue'
import { dialogStubs } from './helpers/dialogStubs'
import { makeModule } from './helpers/fakeContentSource'
import type { MembershipWithUser, SubscriptionWithUser } from '@/types/domain'

function makeMembership(overrides: Partial<MembershipWithUser> = {}): MembershipWithUser {
  return {
    id: 'mem1',
    system_id: 'sys1',
    user_id: 'user1',
    user_name: 'Test User',
    user_email: 'test@example.com',
    admin: false,
    proofreader: false,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

describe('useMemberManagementStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockPut.mockReset()
  })

  it('updates a membership admin role without changing proofreader', async () => {
    const store = useMemberManagementStore()
    store.adminMemberships = [makeMembership({ proofreader: true })]
    mockPut.mockResolvedValue({
      ok: true,
      data: { data: makeMembership({ admin: true, proofreader: true }) },
    })

    const result = await store.updateMembershipAdmin('sys1', 'mem1', true)

    expect(mockPut).toHaveBeenCalledWith('/systems/sys1/memberships/mem1', { admin: true })
    expect(result.ok).toBe(true)
    expect(store.adminMemberships[0]).toMatchObject({ admin: true, proofreader: true })
  })

  it('updates a membership proofreader role without changing admin', async () => {
    const store = useMemberManagementStore()
    store.adminMemberships = [makeMembership({ admin: true })]
    mockPut.mockResolvedValue({
      ok: true,
      data: { data: makeMembership({ admin: true, proofreader: true }) },
    })

    const result = await store.updateMembershipProofreader('sys1', 'mem1', true)

    expect(mockPut).toHaveBeenCalledWith('/systems/sys1/memberships/mem1', { proofreader: true })
    expect(result.ok).toBe(true)
    expect(store.adminMemberships[0]).toMatchObject({ admin: true, proofreader: true })
  })

  it('updates proofreader on a non-admin editor membership without changing admin', async () => {
    const store = useMemberManagementStore()
    store.adminMemberships = [makeMembership({ admin: false, proofreader: false })]
    mockPut.mockResolvedValue({
      ok: true,
      data: { data: makeMembership({ admin: false, proofreader: true }) },
    })

    const result = await store.updateMembershipProofreader('sys1', 'mem1', true)

    expect(mockPut).toHaveBeenCalledWith('/systems/sys1/memberships/mem1', { proofreader: true })
    expect(result.ok).toBe(true)
    expect(store.adminMemberships[0]).toMatchObject({ admin: false, proofreader: true })
  })

  it('leaves the membership unchanged when the proofreader update fails', async () => {
    const store = useMemberManagementStore()
    store.adminMemberships = [makeMembership()]
    const failure = { ok: false as const, errors: { proofreader: ['Invalid.'] } }
    mockPut.mockResolvedValue(failure)

    const result = await store.updateMembershipProofreader('sys1', 'mem1', true)

    expect(result).toEqual(failure)
    expect(store.adminMemberships[0]?.proofreader).toBe(false)
  })

  it('leaves both role flags unchanged when the admin update fails', async () => {
    const store = useMemberManagementStore()
    store.adminMemberships = [makeMembership({ admin: false, proofreader: true })]
    const failure = { ok: false as const, errors: { admin: ['Invalid.'] } }
    mockPut.mockResolvedValue(failure)

    const result = await store.updateMembershipAdmin('sys1', 'mem1', true)

    expect(result).toEqual(failure)
    expect(store.adminMemberships[0]).toMatchObject({ admin: false, proofreader: true })
  })
})

describe('ManageMembersDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockPut.mockReset()
  })

  it('lets a system admin make and remove a proofreader', async () => {
    const systemStore = useSystemStore()
    systemStore.modulesBySystem['sys1'] = []
    mockGet.mockResolvedValue({
      ok: true,
      data: { data: [makeMembership()] },
    })
    mockPut
      .mockResolvedValueOnce({
        ok: true,
        data: { data: makeMembership({ proofreader: true }) },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { data: makeMembership({ proofreader: false }) },
      })

    const wrapper = mount(ManageMembersDialog, {
      props: { open: false, systemId: 'sys1' },
      global: { stubs: dialogStubs() },
    })
    await wrapper.setProps({ open: true })
    await flushPromises()

    const makeProofreader = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Make Proofreader')
    expect(makeProofreader).toBeDefined()

    await makeProofreader!.trigger('click')
    await flushPromises()

    expect(mockPut).toHaveBeenNthCalledWith(1, '/systems/sys1/memberships/mem1', {
      proofreader: true,
    })
    expect(wrapper.text()).toContain('Remove Proofreader')

    const removeProofreader = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Remove Proofreader')
    await removeProofreader!.trigger('click')
    await flushPromises()

    expect(mockPut).toHaveBeenNthCalledWith(2, '/systems/sys1/memberships/mem1', {
      proofreader: false,
    })
    expect(wrapper.text()).toContain('Make Proofreader')
  })

  it('offers the proofreader toggle to a non-admin editor member and updates via the API', async () => {
    const systemStore = useSystemStore()
    systemStore.modulesBySystem['sys1'] = [
      makeModule({ id: 'mod1', systemId: 'sys1', name: 'Expansion', isCore: false }),
    ]
    const editorMembership = makeMembership({
      id: 'mem-editor',
      user_name: 'Editor Member',
      admin: false,
      proofreader: false,
    })
    const editorSubscription: SubscriptionWithUser = {
      id: 'sub1',
      module_id: 'mod1',
      user_id: 'user1',
      editor: true,
      user_name: 'Editor Member',
      user_email: 'editor@example.com',
    }
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1/memberships') {
        return Promise.resolve({ ok: true, data: { data: [editorMembership] } })
      }
      if (url === '/systems/sys1/modules/mod1/subscriptions') {
        return Promise.resolve({ ok: true, data: { data: [editorSubscription] } })
      }
      return Promise.resolve({ ok: false, errors: {} })
    })
    mockPut.mockResolvedValue({
      ok: true,
      data: { data: { ...editorMembership, proofreader: true } },
    })

    const wrapper = mount(ManageMembersDialog, {
      props: { open: false, systemId: 'sys1' },
      global: { stubs: dialogStubs() },
    })
    await wrapper.setProps({ open: true })
    await flushPromises()

    const row = wrapper.find('[data-test="membership-row-mem-editor"]')
    expect(row.exists()).toBe(true)
    expect(wrapper.find('[data-test="subscription-row-sub1"]').text()).toContain('Remove Editor')

    const makeProofreader = row
      .findAll('button')
      .find((button) => button.text() === 'Make Proofreader')
    expect(makeProofreader).toBeDefined()

    await makeProofreader!.trigger('click')
    await flushPromises()

    expect(mockPut).toHaveBeenCalledWith('/systems/sys1/memberships/mem-editor', {
      proofreader: true,
    })
    expect(row.text()).toContain('Remove Proofreader')
    expect(wrapper.find('[data-test="subscription-row-sub1"]').text()).toContain('Remove Editor')
  })

  it('shows system admins as automatic proofreaders without an editable proofreader control', async () => {
    const systemStore = useSystemStore()
    systemStore.modulesBySystem['sys1'] = []
    mockGet.mockResolvedValue({
      ok: true,
      data: {
        data: [
          makeMembership({
            id: 'mem-admin',
            user_name: 'Admin Member',
            admin: true,
            proofreader: false,
          }),
        ],
      },
    })

    const wrapper = mount(ManageMembersDialog, {
      props: { open: false, systemId: 'sys1' },
      global: { stubs: dialogStubs() },
    })
    await wrapper.setProps({ open: true })
    await flushPromises()

    const row = wrapper.find('[data-test="membership-row-mem-admin"]')
    expect(row.exists()).toBe(true)
    expect(row.find('[data-test="automatic-proofreader-mem-admin"]').text()).toBe(
      'Automatic proofreader',
    )
    expect(row.text()).toContain('Remove Admin')
    expect(row.text()).not.toContain('Make Proofreader')
    expect(row.text()).not.toContain('Remove Proofreader')
  })

  it('preserves the proofreader state when the update fails', async () => {
    const systemStore = useSystemStore()
    systemStore.modulesBySystem['sys1'] = []
    mockGet.mockResolvedValue({
      ok: true,
      data: { data: [makeMembership({ id: 'mem1', proofreader: false })] },
    })
    mockPut.mockResolvedValue({ ok: false, errors: { proofreader: ['Invalid.'] } })

    const wrapper = mount(ManageMembersDialog, {
      props: { open: false, systemId: 'sys1' },
      global: { stubs: dialogStubs() },
    })
    await wrapper.setProps({ open: true })
    await flushPromises()

    const row = wrapper.find('[data-test="membership-row-mem1"]')
    const makeProofreader = row
      .findAll('button')
      .find((button) => button.text() === 'Make Proofreader')
    await makeProofreader!.trigger('click')
    await flushPromises()

    expect(mockPut).toHaveBeenCalledWith('/systems/sys1/memberships/mem1', { proofreader: true })
    expect(row.text()).toContain('Make Proofreader')
    expect(row.text()).not.toContain('Remove Proofreader')
  })
})
