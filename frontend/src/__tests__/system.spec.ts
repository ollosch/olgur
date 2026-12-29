import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

// ─── Mock useApi for the system store ─────────────────────────────────────────
const mockGet = vi.fn()
const mockPost = vi.fn()
const mockPut = vi.fn()
const mockDel = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: mockPost,
    put: mockPut,
    del: mockDel,
    loading: mockLoading,
  })),
}))

// ─── Mock the content store (imported dynamically inside createVersion) ───────
const { mockFetchManifest } = vi.hoisted(() => ({ mockFetchManifest: vi.fn() }))

vi.mock('@/stores/content', () => ({
  useContentStore: vi.fn(() => ({ fetchManifest: mockFetchManifest })),
}))

import { useSystemStore } from '@/stores/system'
import type { DiscoverableSystem, Module, System, SystemConfig } from '@/types/domain'

// ─── Helpers ──────────────────────────────────────────────────────────────────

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

function makeModule(id: string, overrides: Partial<Module> = {}): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name: id,
    description: null,
    config: null,
    is_core: false,
    sort_order: 0,
    draft_revision: 0,
    permissions: {
      'module.update': false,
      'module.delete': false,
      'content.view_draft': false,
      'content.view_released': false,
      'content.edit': false,
      'content.proofread': false,
      'version.publish': false,
      'version.amend_latest': false,
      'subscription.manage': false,
    },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

const completeConfig: SystemConfig = {
  global_rule_numbers: true,
  toc_depth: 4,
  proofread_threshold: 5,
  cover_image: 'https://example.com/new.png',
  collapse_examples: false,
  show_images: true,
}

// ─────────────────────────────────────────────────────────────────────────────

describe('useSystemStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockPost.mockReset()
    mockPut.mockReset()
    mockFetchManifest.mockReset()
    mockFetchManifest.mockResolvedValue(undefined)
  })

  describe('fetchDiscoverableSystems', () => {
    it('loads discoverable systems from the endpoint', async () => {
      mockGet.mockResolvedValue({
        ok: true,
        data: { data: [makeDiscoverable('sys2', 'Public Game')] },
      })

      const store = useSystemStore()
      await store.fetchDiscoverableSystems()

      expect(mockGet).toHaveBeenCalledWith('/systems/discoverable')
      expect(store.discoverableSystems.map((s) => s.id)).toEqual(['sys2'])
    })

    it('keeps the previous list when the request fails', async () => {
      mockGet.mockResolvedValue({ ok: false, errors: {} })

      const store = useSystemStore()
      store.discoverableSystems = [makeDiscoverable('sys2', 'Public Game')]
      await store.fetchDiscoverableSystems()

      expect(store.discoverableSystems.map((s) => s.id)).toEqual(['sys2'])
    })
  })

  describe('init', () => {
    it('also loads discoverable systems', async () => {
      mockGet.mockImplementation((url: string) => {
        if (url === '/systems') {
          return Promise.resolve({ ok: true, data: { data: [makeSystem('sys1', 'Mine')] } })
        }
        if (url === '/systems/discoverable') {
          return Promise.resolve({
            ok: true,
            data: { data: [makeDiscoverable('sys2', 'Public Game')] },
          })
        }
        return Promise.resolve({ ok: true, data: { data: [] } })
      })

      const store = useSystemStore()
      await store.init()

      expect(mockGet).toHaveBeenCalledWith('/systems/discoverable')
      expect(store.discoverableSystems.map((s) => s.id)).toEqual(['sys2'])
    })
  })

  describe('createVersion', () => {
    const payload = {
      version_string: '1.0.0',
      notes: 'Release notes',
      expected_draft_revision: 4,
      release_notes: [{ entity_type: 'rule' as const, entity_id: 'rule1', note: 'Updated rule' }],
    }

    it('sends the provided release payload and re-fetches the manifest', async () => {
      mockPost.mockResolvedValue({ ok: true, data: {} })

      await useSystemStore().createVersion('sys1', 'mod1', payload)

      expect(mockPost).toHaveBeenCalledWith('/systems/sys1/modules/mod1/versions', payload)
      expect(mockFetchManifest).toHaveBeenCalledWith('sys1')
    })

    it('does not re-fetch the manifest when the release fails', async () => {
      mockPost.mockResolvedValue({ ok: false, errors: {} })

      await useSystemStore().createVersion('sys1', 'mod1', payload)

      expect(mockFetchManifest).not.toHaveBeenCalled()
    })
  })

  describe('updateSystem', () => {
    it('sends the complete config object without a slug', async () => {
      const system = makeSystem('sys1', 'Mine')
      const updated = {
        ...system,
        name: 'Renamed',
        description: 'New description',
        config: completeConfig,
      }
      mockPut.mockResolvedValue({ ok: true, data: { data: updated } })

      const store = useSystemStore()
      store.currentSystem = system
      store.systems = [system]

      const result = await store.updateSystem('sys1', {
        name: 'Renamed',
        description: 'New description',
        config: completeConfig,
      })

      expect(result.ok).toBe(true)
      expect(mockPut).toHaveBeenCalledWith('/systems/sys1', {
        name: 'Renamed',
        description: 'New description',
        config: completeConfig,
      })
      expect(store.currentSystem).toEqual(updated)
      expect(store.systems[0]).toEqual(updated)
    })

    it('leaves local state unchanged when the update fails validation', async () => {
      const system = makeSystem('sys1', 'Mine')
      mockPut.mockResolvedValue({
        ok: false,
        errors: { 'config.cover_image': 'The cover image must be a valid URL.' },
      })

      const store = useSystemStore()
      store.currentSystem = system

      const result = await store.updateSystem('sys1', {
        name: 'Mine',
        description: '',
        config: completeConfig,
      })

      expect(result).toEqual({
        ok: false,
        errors: { 'config.cover_image': 'The cover image must be a valid URL.' },
      })
      expect(store.currentSystem).toEqual(system)
    })
  })

  describe('updateModule', () => {
    it('sends the full slug-free module payload and replaces the stored module', async () => {
      const original = makeModule('mod1', { name: 'Original', slug: 'mod-one' })
      const updated = {
        ...original,
        name: 'Renamed',
        config: { cover_image: 'https://example.com/c.png' },
      }
      mockPut.mockResolvedValue({ ok: true, data: { data: updated } })

      const store = useSystemStore()
      store.modulesBySystem = { sys1: [original] }

      const result = await store.updateModule('sys1', 'mod1', {
        name: 'Renamed',
        description: '',
        config: { cover_image: 'https://example.com/c.png', author: 'kept' },
        sort_order: 0,
      })

      expect(result.ok).toBe(true)
      expect(mockPut).toHaveBeenCalledWith('/systems/sys1/modules/mod1', {
        name: 'Renamed',
        description: '',
        config: { cover_image: 'https://example.com/c.png', author: 'kept' },
        sort_order: 0,
      })
      expect(store.modulesBySystem['sys1']).toEqual([updated])
      expect(store.modulesBySystem['sys1']?.[0]?.slug).toBe('mod-one')
    })

    it('does not replace the stored module when the update fails', async () => {
      const original = makeModule('mod1')
      mockPut.mockResolvedValue({
        ok: false,
        errors: { 'config.cover_image': 'The cover image must be a valid URL.' },
      })

      const store = useSystemStore()
      store.modulesBySystem = { sys1: [original] }

      const result = await store.updateModule('sys1', 'mod1', {
        name: 'mod1',
        description: '',
        config: {},
        sort_order: 0,
      })

      expect(result.ok).toBe(false)
      expect(store.modulesBySystem['sys1']).toEqual([original])
    })
  })

  describe('permission capability reads', () => {
    it('reads system actions from the system permission map', () => {
      const store = useSystemStore()
      const system = makeSystem('sys1', 'Mine')
      system.permissions = { 'system.manage': true, 'membership.manage': false, 'module.create': true }

      expect(store.canManageSystem(system)).toBe(true)
      expect(store.canCreateModule(system)).toBe(true)
      expect(
        store.canManageSystem({
          ...system,
          permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
        }),
      ).toBe(false)
      expect(
        store.canCreateModule({
          ...system,
          permissions: { 'system.manage': true, 'membership.manage': false, 'module.create': false },
        }),
      ).toBe(false)
    })

    it('reads module deletion and publishing from that module permission map', () => {
      const store = useSystemStore()
      const module = makeModule('mod1', {
        permissions: {
          ...makeModule('mod1').permissions,
          'module.delete': true,
          'version.publish': false,
        },
      })

      expect(store.canDeleteModule(module)).toBe(true)
      expect(store.canPublishVersion(module)).toBe(false)
      expect(store.canDeleteModule(undefined)).toBe(false)
      expect(store.canPublishVersion(undefined)).toBe(false)
    })

    it('looks up a loaded module by system and module id for publish capability', () => {
      const store = useSystemStore()
      const publishing = makeModule('mod1', {
        permissions: { ...makeModule('mod1').permissions, 'version.publish': true },
      })
      const plain = makeModule('mod2')
      store.modulesBySystem = { sys1: [publishing, plain] }

      expect(store.canPublishVersionFor('sys1', 'mod1')).toBe(true)
      expect(store.canPublishVersionFor('sys1', 'mod2')).toBe(false)
      expect(store.canPublishVersionFor('sys1', 'missing')).toBe(false)
      expect(store.canPublishVersionFor('other-system', 'mod1')).toBe(false)
    })
  })
})
