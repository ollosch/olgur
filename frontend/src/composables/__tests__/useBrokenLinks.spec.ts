import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

const mockGet = vi.fn()
const mockPost = vi.fn()
const mockPut = vi.fn()
const mockDel = vi.fn()
const mockPatch = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: mockPost,
    put: mockPut,
    del: mockDel,
    patch: mockPatch,
    loading: mockLoading,
  })),
}))

import { useContentStore } from '@/stores/content'
import { useSystemStore } from '@/stores/system'
import { useBrokenLinks } from '@/composables/useBrokenLinks'
import { makeSystem } from '../../__tests__/helpers/fakeContentSource'
import type { BrokenReference } from '@/types/domain'

function makeBrokenReference(): BrokenReference {
  return {
    module: 'core',
    location: '1.1',
    kind: 'rule',
    reference: '{{L:9.9}}',
    reason: 'unknown_number',
  }
}

describe('useBrokenLinks', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
  })

  describe('run', () => {
    it('stores lint results on success', async () => {
      const systemStore = useSystemStore()
      systemStore.currentSystem = makeSystem('sys1', {
        slug: 'sys1',
        name: 'System',
        config: null,
        permissions: {
          'system.manage': false,
          'membership.manage': false,
          'module.create': false,
        },
      })
      systemStore.modulesBySystem['sys1'] = []

      const contentStore = useContentStore()
      const broken = makeBrokenReference()
      vi.spyOn(contentStore, 'fetchLint').mockResolvedValue({ ok: true, data: [broken] })

      const { results, run } = useBrokenLinks()
      await run('sys1')

      expect(results.value).toEqual([broken])
    })

    it('clears results when the lint request fails', async () => {
      const systemStore = useSystemStore()
      systemStore.currentSystem = makeSystem('sys1', {
        slug: 'sys1',
        name: 'System',
        config: null,
        permissions: {
          'system.manage': false,
          'membership.manage': false,
          'module.create': false,
        },
      })
      systemStore.modulesBySystem['sys1'] = []

      const contentStore = useContentStore()
      vi.spyOn(contentStore, 'fetchLint').mockRejectedValue(new Error('forbidden'))

      const { results, run } = useBrokenLinks()
      await run('sys1')

      expect(results.value).toEqual([])
    })
  })
})
