import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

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

import { useContentStore } from '@/stores/content'
import { useMembershipStore } from '@/stores/membership'
import { useNonReaderEntryStore } from '@/stores/nonReaderEntry'
import { useSystemStore } from '@/stores/system'
import {
  makeMembership as sharedMembership,
  makeModule as sharedModule,
  makeSystem as sharedSystem,
} from './helpers/fakeContentSource'
import type { ManifestEntry, Subscription } from '@/types/domain'

function makeSubscription(moduleId = 'mod1'): Subscription {
  return { id: `sub-${moduleId}`, module_id: moduleId, user_id: 'user1', editor: false }
}

function makeManifestEntry(moduleId = 'mod1'): ManifestEntry {
  return {
    module_id: moduleId,
    version_id: 'v1',
    version_string: '1.0.0',
    released_at: '2024-05-01T12:00:00Z',
    revision: 0,
    content: null,
  }
}

function installMockApi(events: string[] = []): void {
  mockGet.mockImplementation((url: string) => {
    events.push(url)
    if (url === '/systems/sys1') {
      return Promise.resolve({ ok: true, data: { data: sharedSystem('sys1', { slug: 'sys1-slug', config: null }) } })
    }
    if (url === '/systems/sys1/modules') {
      return Promise.resolve({ ok: true, data: { data: [sharedModule({ id: 'mod1', systemId: 'sys1', name: 'mod1', isCore: false })] } })
    }
    if (url === '/me/memberships') {
      return Promise.resolve({ ok: true, data: { data: [sharedMembership('sys1', { selected_module_id: null }, { id: 'mem-sys1' })] } })
    }
    if (url === '/me/subscriptions') {
      return Promise.resolve({ ok: true, data: { data: [makeSubscription('mod1')] } })
    }
    if (url === '/systems/sys1/manifest') {
      return Promise.resolve({
        ok: true,
        data: { data: { system_id: 'sys1', modules: [makeManifestEntry('mod1')] } },
      })
    }
    return Promise.resolve({ ok: true, data: { data: [] } })
  })
}

describe('nonReaderEntry', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
  })

  it('cancels a conflicting reader session before entering, then loads requested metadata', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = sharedSystem('old-system', { slug: 'old-system-slug', config: null })
    const events: string[] = []
    installMockApi(events)
    const cancel = vi.spyOn(systemStore, 'cancelSystemEntry')
    const enter = vi.spyOn(systemStore, 'enterSystem')

    const entry = useNonReaderEntryStore()
    await entry.enter('sys1', { memberships: true, subscriptions: true, manifest: true })

    expect(cancel).toHaveBeenCalledTimes(1)
    expect(enter).toHaveBeenCalledWith('sys1')
    expect(cancel.mock.invocationCallOrder[0]).toBeLessThan(
      enter.mock.invocationCallOrder[0]!,
    )
    expect(systemStore.currentSystem?.id).toBe('sys1')

    const systemCall = events.indexOf('/systems/sys1')
    const modulesCall = events.indexOf('/systems/sys1/modules')
    const membershipsCall = events.indexOf('/me/memberships')
    const subscriptionsCall = events.indexOf('/me/subscriptions')
    const manifestCall = events.indexOf('/systems/sys1/manifest')
    expect(systemCall).toBeGreaterThanOrEqual(0)
    expect(modulesCall).toBeGreaterThanOrEqual(0)
    expect(membershipsCall).toBeGreaterThan(Math.max(systemCall, modulesCall))
    expect(subscriptionsCall).toBeGreaterThan(Math.max(systemCall, modulesCall))
    expect(manifestCall).toBeGreaterThan(Math.max(systemCall, modulesCall))

    expect(useMembershipStore().membershipsBySystem['sys1']?.id).toBe('mem-sys1')
    expect(useMembershipStore().subscriptions['mod1']?.id).toBe('sub-mod1')
    expect(useContentStore().manifestByModule['mod1']?.version_id).toBe('v1')
  })

  it('re-enters an already-current System with reload without cancelling its reader session', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = sharedSystem('sys1', { slug: 'sys1-slug', config: null })
    systemStore.modulesBySystem = { sys1: [sharedModule({ id: 'mod1', systemId: 'sys1', name: 'mod1', isCore: false })] }
    installMockApi()
    const cancel = vi.spyOn(systemStore, 'cancelSystemEntry')
    const enter = vi.spyOn(systemStore, 'enterSystem')

    const entry = useNonReaderEntryStore()
    await entry.enter('sys1', { reload: true })

    expect(cancel).not.toHaveBeenCalled()
    expect(enter).toHaveBeenCalledWith('sys1')
    expect(mockGet).toHaveBeenCalledWith(
      '/systems/sys1',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it('cancels and re-enters a current System with no Modules when requireModules is set', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = sharedSystem('sys1', { slug: 'sys1-slug', config: null })
    systemStore.modulesBySystem = {}
    installMockApi()
    const cancel = vi.spyOn(systemStore, 'cancelSystemEntry')
    const enter = vi.spyOn(systemStore, 'enterSystem')

    const entry = useNonReaderEntryStore()
    await entry.enter('sys1', { requireModules: true, manifest: true })

    expect(cancel).toHaveBeenCalledTimes(1)
    expect(enter).toHaveBeenCalledWith('sys1')
    expect(cancel.mock.invocationCallOrder[0]).toBeLessThan(
      enter.mock.invocationCallOrder[0]!,
    )
    expect(mockGet).toHaveBeenCalledWith(
      '/systems/sys1/manifest',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it('keeps a current System with Modules when requireModules is set', async () => {
    const systemStore = useSystemStore()
    systemStore.currentSystem = sharedSystem('sys1', { slug: 'sys1-slug', config: null })
    systemStore.modulesBySystem = { sys1: [sharedModule({ id: 'mod1', systemId: 'sys1', name: 'mod1', isCore: false })] }
    installMockApi()
    const cancel = vi.spyOn(systemStore, 'cancelSystemEntry')
    const enter = vi.spyOn(systemStore, 'enterSystem')

    const entry = useNonReaderEntryStore()
    await entry.enter('sys1', { requireModules: true })

    expect(cancel).not.toHaveBeenCalled()
    expect(enter).not.toHaveBeenCalled()
  })

  it('loads memberships and subscriptions in parallel', async () => {
    let resolveMemberships: (value: unknown) => void = () => {}
    mockGet.mockImplementation((url: string) => {
      if (url === '/me/memberships') {
        return new Promise((resolve) => {
          resolveMemberships = resolve
        })
      }
      if (url === '/me/subscriptions') {
        return Promise.resolve({ ok: true, data: { data: [makeSubscription('mod1')] } })
      }
      return Promise.resolve({ ok: true, data: { data: [] } })
    })

    const entry = useNonReaderEntryStore()
    const pending = entry.loadEntitlements()

    await vi.waitFor(() => {
      expect(mockGet).toHaveBeenCalledWith('/me/subscriptions')
    })
    resolveMemberships({ ok: true, data: { data: [sharedMembership('sys1', { selected_module_id: null }, { id: 'mem-sys1' })] } })
    await pending

    expect(useMembershipStore().membershipsBySystem['sys1']?.id).toBe('mem-sys1')
    expect(useMembershipStore().subscriptions['mod1']?.id).toBe('sub-mod1')
  })
})
