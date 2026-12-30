import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

// ─── Mock useApi for all stores that import it ────────────────────────────────
const mockGet = vi.fn()
const mockPost = vi.fn()
const mockDel = vi.fn()
const mockPatch = vi.fn()
const mockPut = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: mockPost,
    del: mockDel,
    patch: mockPatch,
    put: mockPut,
    loading: mockLoading,
  })),
}))

import { useMembershipStore } from '@/stores/membership'
import { useSystemStore } from '@/stores/system'
import type {
  DiscoverableSystem,
  Membership,
  MembershipWithUser,
  Subscription,
  System,
} from '@/types/domain'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeMembership(systemId: string): Membership {
  return {
    id: `mem-${systemId}`,
    system_id: systemId,
    user_id: 'user1',
    admin: false,
    proofreader: false,
    config: { bookmarks: [] },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeSystem(id: string, name: string): System {
  return {
    id,
    slug: id,
    name,
    description: null,
    config: null,
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeDiscoverable(id: string, name: string): DiscoverableSystem {
  return {
    id,
    slug: id,
    name,
    description: null,
    cover_image: null,
    release_summary: { released_module_count: 1, released_modules: [] },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeAdminMembership(overrides: Partial<MembershipWithUser> = {}): MembershipWithUser {
  return {
    id: 'mem-sys1',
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

function makeSubscription(moduleId: string, editor = false): Subscription {
  return {
    id: `sub-${moduleId}`,
    module_id: moduleId,
    user_id: 'user1',
    editor,
  }
}

// ─────────────────────────────────────────────────────────────────────────────

describe('useMembershipStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockPost.mockReset()
    mockDel.mockReset()
    mockPatch.mockReset()
    mockPut.mockReset()
  })

  describe('fetchMemberships', () => {
    it('indexes memberships by system id', async () => {
      mockGet.mockResolvedValue({ ok: true, data: { data: [makeMembership('sys1')] } })

      const membershipStore = useMembershipStore()
      await membershipStore.fetchMemberships()

      expect(mockGet).toHaveBeenCalledWith('/me/memberships')
      expect(membershipStore.membershipsBySystem['sys1']).toEqual(makeMembership('sys1'))
    })
  })

  describe('fetchSubscriptions', () => {
    it('indexes subscriptions by module id', async () => {
      mockGet.mockResolvedValue({ ok: true, data: { data: [makeSubscription('mod1')] } })

      const membershipStore = useMembershipStore()
      await membershipStore.fetchSubscriptions()

      expect(mockGet).toHaveBeenCalledWith('/me/subscriptions')
      expect(membershipStore.subscriptions['mod1']).toEqual({ id: 'sub-mod1', editor: false })
    })
  })

  describe('home system sections', () => {
    it('lists member systems from memberships', () => {
      const systemStore = useSystemStore()
      systemStore.systems = [makeSystem('sys1', 'Zebra'), makeSystem('sys2', 'Alpha')]

      const membershipStore = useMembershipStore()
      membershipStore.membershipsBySystem = {
        sys1: makeMembership('sys1'),
        sys2: makeMembership('sys2'),
      }

      expect(membershipStore.memberSystems.map((s) => s.name)).toEqual(['Zebra', 'Alpha'])
    })

    it('lists discoverable systems the user is not a member of', () => {
      const systemStore = useSystemStore()
      systemStore.systems = [makeSystem('sys1', 'Mine')]
      systemStore.discoverableSystems = [
        makeDiscoverable('sys1', 'Mine'),
        makeDiscoverable('sys3', 'Public Game'),
      ]

      const membershipStore = useMembershipStore()
      membershipStore.membershipsBySystem = { sys1: makeMembership('sys1') }

      expect(membershipStore.otherSystems.map((s) => s.id)).toEqual(['sys3'])
      expect(membershipStore.memberSystems.map((s) => s.id)).toEqual(['sys1'])
    })

    it('treats a null membership entry as not a member', () => {
      const systemStore = useSystemStore()
      systemStore.discoverableSystems = [makeDiscoverable('sys3', 'Public Game')]

      const membershipStore = useMembershipStore()
      membershipStore.membershipsBySystem = { sys1: null, sys3: null }

      expect(membershipStore.otherSystems.map((s) => s.id)).toEqual(['sys3'])
    })
  })

  describe('joinSystem', () => {
    it('posts a self-join without a payload and refreshes memberships, subscriptions, and systems without relying on the redacted join response config', async () => {
      const joinResponse = makeAdminMembership()
      const joined = makeMembership('sys1')
      const coreSubscription = makeSubscription('mod-core')

      mockPost.mockResolvedValue({ ok: true, data: { data: joinResponse } })
      mockGet.mockImplementation((url: string) => {
        if (url === '/me/memberships') {
          return Promise.resolve({ ok: true, data: { data: [joined] } })
        }
        if (url === '/me/subscriptions') {
          return Promise.resolve({ ok: true, data: { data: [coreSubscription] } })
        }
        if (url === '/systems') {
          return Promise.resolve({ ok: true, data: { data: [] } })
        }
        return Promise.resolve({ ok: false, errors: {} })
      })

      const membershipStore = useMembershipStore()
      const result = await membershipStore.joinSystem('sys1')

      expect(mockPost).toHaveBeenCalledWith('/systems/sys1/memberships')
      expect(result.ok).toBe(true)
      expect(membershipStore.membershipsBySystem['sys1']).toEqual(joined)
      expect(membershipStore.subscriptions['mod-core']).toEqual({
        id: 'sub-mod-core',
        editor: false,
      })
    })

    it('does not refresh state when the join fails', async () => {
      mockPost.mockRejectedValue(new Error('forbidden'))

      const membershipStore = useMembershipStore()

      await expect(membershipStore.joinSystem('sys1')).rejects.toThrow('forbidden')
      expect(mockGet).not.toHaveBeenCalled()
    })
  })

  describe('subscribeToModule', () => {
    it('posts a self-subscribe and refreshes memberships and subscriptions', async () => {
      const subscription = makeSubscription('mod1')

      mockPost.mockResolvedValue({ ok: true, data: { data: subscription } })
      mockGet.mockImplementation((url: string) => {
        if (url === '/me/memberships') {
          return Promise.resolve({ ok: true, data: { data: [makeMembership('sys1')] } })
        }
        if (url === '/me/subscriptions') {
          return Promise.resolve({ ok: true, data: { data: [subscription] } })
        }
        return Promise.resolve({ ok: false, errors: {} })
      })

      const membershipStore = useMembershipStore()
      const result = await membershipStore.subscribeToModule('sys1', 'mod1')

      expect(mockPost).toHaveBeenCalledWith('/systems/sys1/modules/mod1/subscriptions')
      expect(result.ok).toBe(true)
      expect(mockGet).toHaveBeenCalledWith('/me/memberships')
      expect(mockGet).toHaveBeenCalledWith('/me/subscriptions')
      expect(membershipStore.subscriptions['mod1']).toEqual({ id: 'sub-mod1', editor: false })
    })

    it('does not refresh state when the subscribe fails', async () => {
      mockPost.mockRejectedValue(new Error('forbidden'))

      const membershipStore = useMembershipStore()

      await expect(membershipStore.subscribeToModule('sys1', 'mod1')).rejects.toThrow('forbidden')
      expect(mockGet).not.toHaveBeenCalled()
    })
  })

  describe('unsubscribeFromModule', () => {
    it('deletes the self subscription and refreshes memberships and subscriptions', async () => {
      mockDel.mockResolvedValue({ ok: true, data: undefined })
      mockGet.mockImplementation((url: string) => {
        if (url === '/me/memberships') {
          return Promise.resolve({
            ok: true,
            data: {
              data: [
                {
                  ...makeMembership('sys1'),
                  config: { selected_module_id: null },
                },
              ],
            },
          })
        }
        if (url === '/me/subscriptions') {
          return Promise.resolve({ ok: true, data: { data: [] } })
        }
        return Promise.resolve({ ok: false, errors: {} })
      })

      const membershipStore = useMembershipStore()
      const result = await membershipStore.unsubscribeFromModule('sys1', 'mod1')

      expect(mockDel).toHaveBeenCalledWith('/systems/sys1/modules/mod1/subscriptions')
      expect(result.ok).toBe(true)
      expect(mockGet).toHaveBeenCalledWith('/me/memberships')
      expect(mockGet).toHaveBeenCalledWith('/me/subscriptions')
      expect(membershipStore.subscriptions['mod1']).toBeUndefined()
    })

    it('does not refresh state when the unsubscribe fails', async () => {
      mockDel.mockRejectedValue(new Error('forbidden'))

      const membershipStore = useMembershipStore()

      await expect(membershipStore.unsubscribeFromModule('sys1', 'mod1')).rejects.toThrow(
        'forbidden',
      )
      expect(mockGet).not.toHaveBeenCalled()
    })
  })

  describe('updateMembership', () => {
    it('patches the membership config and updates local state', async () => {
      const updated = {
        ...makeMembership('sys1'),
        config: { bookmarks: [{ type: 'rule', id: 'r1', mode: 'release', label: '1.1 Rule r1', sublabel: '1.1' }] },
      }
      mockPatch.mockResolvedValue({ ok: true, data: { data: updated } })

      const membershipStore = useMembershipStore()
      await membershipStore.updateMembership('sys1', {
        bookmarks: [{ type: 'rule', id: 'r1', mode: 'release', label: '1.1 Rule r1', sublabel: '1.1' }],
      })

      expect(mockPatch).toHaveBeenCalledWith('/me/memberships/sys1', {
        config: { bookmarks: [{ type: 'rule', id: 'r1', mode: 'release', label: '1.1 Rule r1', sublabel: '1.1' }] },
      })
      expect(membershipStore.membershipsBySystem['sys1']).toEqual(updated)
    })

    it('patches only terrain_chart and retains the other config keys returned by the server', async () => {
      const terrainChart = { pto: true, dto: false, bookmarks: ['b-woods'] }
      const updated = {
        ...makeMembership('sys1'),
        config: {
          bookmarks: [{ type: 'rule', id: 'r1', mode: 'release', label: '1.1 Rule r1', sublabel: '1.1' }],
          sop: { hidden_topics: ['night'] },
          terrain_chart: terrainChart,
        },
      }
      mockPatch.mockResolvedValue({ ok: true, data: { data: updated } })

      const membershipStore = useMembershipStore()
      const result = await membershipStore.updateMembership('sys1', {
        terrain_chart: terrainChart,
      })

      expect(result.ok).toBe(true)
      expect(mockPatch).toHaveBeenCalledWith('/me/memberships/sys1', {
        config: { terrain_chart: terrainChart },
      })
      expect(membershipStore.membershipsBySystem['sys1']?.config).toEqual({
        bookmarks: [{ type: 'rule', id: 'r1', mode: 'release', label: '1.1 Rule r1', sublabel: '1.1' }],
        sop: { hidden_topics: ['night'] },
        terrain_chart: terrainChart,
      })
    })

    it('patches only sop hidden_topics without sending terrain_chart', async () => {
      const terrainChart = { pto: true, dto: true, bookmarks: ['g-cave'] }
      const updated = {
        ...makeMembership('sys1'),
        config: {
          bookmarks: [],
          sop: { hidden_topics: ['night'] },
          terrain_chart: terrainChart,
        },
      }
      mockPatch.mockResolvedValue({ ok: true, data: { data: updated } })

      const membershipStore = useMembershipStore()
      await membershipStore.updateMembership('sys1', {
        sop: { hidden_topics: ['night'] },
      })

      expect(mockPatch).toHaveBeenCalledWith('/me/memberships/sys1', {
        config: { sop: { hidden_topics: ['night'] } },
      })
      expect(membershipStore.membershipsBySystem['sys1']?.config?.terrain_chart).toEqual(
        terrainChart,
      )
    })
  })

  describe('selectModule', () => {
    it('patches selected_module_id on the membership config', async () => {
      const updated = {
        ...makeMembership('sys1'),
        config: { bookmarks: [], selected_module_id: 'mod2' },
      }
      mockPatch.mockResolvedValue({ ok: true, data: { data: updated } })

      const membershipStore = useMembershipStore()
      await membershipStore.selectModule('sys1', 'mod2')

      expect(mockPatch).toHaveBeenCalledWith('/me/memberships/sys1', {
        config: { selected_module_id: 'mod2' },
      })
      expect(membershipStore.membershipsBySystem['sys1']).toEqual(updated)
    })

    it('clears selected_module_id when passed null', async () => {
      const updated = {
        ...makeMembership('sys1'),
        config: { bookmarks: [], selected_module_id: null },
      }
      mockPatch.mockResolvedValue({ ok: true, data: { data: updated } })

      const membershipStore = useMembershipStore()
      await membershipStore.selectModule('sys1', null)

      expect(mockPatch).toHaveBeenCalledWith('/me/memberships/sys1', {
        config: { selected_module_id: null },
      })
    })
  })
})
