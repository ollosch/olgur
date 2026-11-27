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
import type { DiscoverableSystem, System } from '@/types/domain'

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

// ─────────────────────────────────────────────────────────────────────────────

describe('useSystemStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockPost.mockReset()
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
      release_notes: [
        { entity_type: 'rule' as const, entity_id: 'rule1', note: 'Updated rule' },
      ],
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
})
