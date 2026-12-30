import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import { shallowMount } from '@vue/test-utils'

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
    patch: vi.fn(),
    loading: ref(false),
  })),
}))

import { useContentStore } from '@/stores/content'
import { useSystemStore } from '@/stores/system'
import RuleDetailChildren from '@/components/systems/RuleDetailChildren.vue'
import EditIndexEntryDialog from '@/components/systems/EditIndexEntryDialog.vue'
import IndexEntryResult from '@/components/systems/IndexEntryResult.vue'
import ProofreadToggle from '@/components/systems/ProofreadToggle.vue'
import {
  makeIndexEntry,
  makeModule,
  makeRule,
} from './helpers/fakeContentSource'
import type { IndexEntry, Rule } from '@/types/domain'

function mountRule() {
  return shallowMount(RuleDetailChildren, {
    props: {
      rule: makeRule('rule1', { module_id: 'mod1', number: '1.1', title: 'Rule 1.1', content: 'Content' }),
      childrenMap: new Map<string | null, Rule[]>(),
      depth: 0,
    },
  })
}

function mountIndex(overrides: Partial<IndexEntry> = {}, depth = 0) {
  return shallowMount(IndexEntryResult, {
    props: {
      entry: makeIndexEntry('idx1', { module_id: 'mod1', term: 'Term', definition: 'Definition', ...overrides }),
      depth,
    },
  })
}

/**
 * These specs prove each authoring control consumes one capability read. The
 * permission/read-only/displayed-source conjunction is pinned in the content
 * store's own spec; re-deriving it here would duplicate that coverage.
 */
describe('authoring controls consume capability reads', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    const systemStore = useSystemStore()
    systemStore.currentSystem = {
      id: 'sys1',
      slug: 'sys1',
      name: 'System',
      description: null,
      config: null,
      permissions: {
        'system.manage': false,
        'membership.manage': false,
        'module.create': false,
      },
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
    systemStore.modulesBySystem = { sys1: [makeModule({ id: 'mod1', name: 'Module 1', permissions: { 'content.view_draft': true, 'content.view_released': true } })] }
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('RuleDetailChildren', () => {
    it('shows edit and delete when the store grants content editing and deletion', () => {
      const contentStore = useContentStore()
      vi.spyOn(contentStore, 'canEditContent').mockReturnValue(true)
      vi.spyOn(contentStore, 'canDeleteContent').mockReturnValue(true)

      const wrapper = mountRule()

      expect(wrapper.find('button[title="Edit rule"]').exists()).toBe(true)
      expect(wrapper.find('button[title="Add rule"]').exists()).toBe(true)
      expect(wrapper.find('button[title="Delete rule"]').exists()).toBe(true)
    })

    it('hides edit and delete when the store denies content editing and deletion', () => {
      const contentStore = useContentStore()
      vi.spyOn(contentStore, 'canEditContent').mockReturnValue(false)
      vi.spyOn(contentStore, 'canDeleteContent').mockReturnValue(false)

      const wrapper = mountRule()

      expect(wrapper.find('button[title="Edit rule"]').exists()).toBe(false)
      expect(wrapper.find('button[title="Add rule"]').exists()).toBe(false)
      expect(wrapper.find('button[title="Delete rule"]').exists()).toBe(false)
    })

    it('shows the back-edit wrench only when the store grants release amendment', () => {
      const contentStore = useContentStore()
      vi.spyOn(contentStore, 'canAmendLatestRelease').mockReturnValue(true)

      expect(mountRule().find('button[title="Back-edit released version"]').exists()).toBe(true)

      vi.mocked(contentStore.canAmendLatestRelease).mockReturnValue(false)

      expect(mountRule().find('button[title="Back-edit released version"]').exists()).toBe(false)
    })

    it('shows the proofread toggle only when the store grants proofreading', () => {
      const contentStore = useContentStore()
      vi.spyOn(contentStore, 'canProofread').mockReturnValue(true)

      expect(mountRule().findComponent(ProofreadToggle).exists()).toBe(true)

      vi.mocked(contentStore.canProofread).mockReturnValue(false)

      expect(mountRule().findComponent(ProofreadToggle).exists()).toBe(false)
    })
  })

  describe('IndexEntryResult', () => {
    it('shows the edit pencil only when the store grants content editing', () => {
      const contentStore = useContentStore()
      vi.spyOn(contentStore, 'canEditContent').mockReturnValue(true)

      expect(mountIndex().find('button[title="Edit entry"]').exists()).toBe(true)

      vi.mocked(contentStore.canEditContent).mockReturnValue(false)

      expect(mountIndex().find('button[title="Edit entry"]').exists()).toBe(false)
    })

    it('mounts the edit dialog only after opening it', async () => {
      const contentStore = useContentStore()
      vi.spyOn(contentStore, 'canEditContent').mockReturnValue(true)

      const wrapper = mountIndex()
      expect(wrapper.findComponent(EditIndexEntryDialog).exists()).toBe(false)

      await wrapper.find('button[title="Edit entry"]').trigger('click')
      expect(wrapper.findComponent(EditIndexEntryDialog).exists()).toBe(true)
    })

    it('shows the proofread toggle on root Index entries only when the store grants proofreading', () => {
      const contentStore = useContentStore()
      vi.spyOn(contentStore, 'canProofread').mockReturnValue(true)

      expect(mountIndex().findComponent(ProofreadToggle).exists()).toBe(true)

      vi.mocked(contentStore.canProofread).mockReturnValue(false)

      expect(mountIndex().findComponent(ProofreadToggle).exists()).toBe(false)
    })

    it('never shows the proofread toggle on child Index entries', () => {
      const contentStore = useContentStore()
      vi.spyOn(contentStore, 'canProofread').mockReturnValue(true)

      expect(mountIndex({ parent_id: 'root' }, 0).findComponent(ProofreadToggle).exists()).toBe(false)
      expect(mountIndex({ parent_id: 'root' }, 1).findComponent(ProofreadToggle).exists()).toBe(false)
      expect(mountIndex({}, 1).findComponent(ProofreadToggle).exists()).toBe(false)
    })
  })
})
