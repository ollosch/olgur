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
import type { MembershipWithUser } from '@/types/domain'

function makeMembership(overrides: Partial<MembershipWithUser> = {}): MembershipWithUser {
  return {
    id: 'mem1',
    system_id: 'sys1',
    user_id: 'user1',
    user_name: 'Test User',
    user_email: 'test@example.com',
    admin: false,
    proofreader: false,
    config: null,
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

  it('leaves the membership unchanged when the proofreader update fails', async () => {
    const store = useMemberManagementStore()
    store.adminMemberships = [makeMembership()]
    const failure = { ok: false as const, errors: { proofreader: ['Invalid.'] } }
    mockPut.mockResolvedValue(failure)

    const result = await store.updateMembershipProofreader('sys1', 'mem1', true)

    expect(result).toEqual(failure)
    expect(store.adminMemberships[0]?.proofreader).toBe(false)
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
})
