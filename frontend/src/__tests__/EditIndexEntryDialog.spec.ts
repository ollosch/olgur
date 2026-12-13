import 'fake-indexeddb/auto'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

// ─── Mock the API so the dialog drives the real store and mutation seam ───────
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

import EditIndexEntryDialog from '@/components/systems/EditIndexEntryDialog.vue'
import { useContentStore } from '@/stores/content'
import { useCacheStore } from '@/stores/cacheStore'
import { useOnline } from '@/composables/useOnline'
import type { IndexEntry } from '@/types/domain'
import { dialogStubs } from './helpers/dialogStubs'
import {
  makeIndexEntry,
  makeRule,
  resetIndexedDb,
  seedDraft,
  seedSystem,
  selectSource,
} from './helpers/contentMutationFixtures'

const IndexEntrySearchInputStub = defineComponent({
  name: 'IndexEntrySearchInput',
  props: {
    moduleId: { type: String, required: true },
    excludedIds: { type: Set, default: undefined },
    rootOnly: { type: Boolean, default: false },
  },
  template: '<div data-test="index-search" />',
})

const RuleSearchInputStub = defineComponent({
  name: 'RuleSearchInput',
  props: {
    moduleId: { type: String, required: true },
    excludedIds: { type: Set, default: undefined },
  },
  template: '<div data-test="rule-search" />',
})

function mountDialog(entry: IndexEntry) {
  return mount(EditIndexEntryDialog, {
    props: { open: true, entry },
    global: {
      stubs: {
        ...dialogStubs(),
        IndexEntrySearchInput: IndexEntrySearchInputStub,
        RuleSearchInput: RuleSearchInputStub,
      },
    },
  })
}

async function loadDraftIndex(entries: IndexEntry[]): Promise<ReturnType<typeof useContentStore>> {
  seedSystem()
  await seedDraft({ rules: [makeRule('r1')], index: entries })
  selectSource('draft')
  const store = useContentStore()
  await store.fetchIndexEntries('sys1', 'mod1')
  return store
}

describe('EditIndexEntryDialog', () => {
  beforeEach(async () => {
    localStorage.clear()
    setActivePinia(createPinia())
    useOnline().online.value = true
    mockGet.mockReset()
    mockPost.mockReset()
    mockPut.mockReset()
    mockDel.mockReset()
    mockPatch.mockReset()
    mockGet.mockResolvedValue({ ok: true, data: { data: [] } })
    await resetIndexedDb()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await resetIndexedDb()
  })

  it('drives the mutation seam and keeps the live entry and the saved copy in step', async () => {
    const store = await loadDraftIndex([makeIndexEntry('e1', 'Old term')])
    const entry = store.indexEntriesById.get('e1')!
    mockPut.mockResolvedValue({
      ok: true,
      data: { data: makeIndexEntry('e1', 'New term') },
    })

    const wrapper = mountDialog(entry)
    await wrapper.find('#entry-term').setValue('New term')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.emitted('update:open')).toContainEqual([false]))

    expect(mockPut).toHaveBeenCalledWith('/systems/sys1/modules/mod1/index-entries/e1', {
      term: 'New term',
      definition: 'A definition.',
      notes: '',
      parent_id: null,
      relations: { rule_refs: [], see_also: [] },
    })

    expect(store.indexEntriesById.get('e1')?.term).toBe('New term')
    const saved = await useCacheStore().getCachedSourceContent<IndexEntry>(
      'sys1',
      'mod1',
      'draft',
      'index',
    )
    expect(saved?.items[0]?.term).toBe('New term')
  })

  it('excludes the edited entry and its descendants from the parent picker', async () => {
    const store = await loadDraftIndex([
      makeIndexEntry('e1', 'Parent'),
      makeIndexEntry('e2', 'Child', { parent_id: 'e1' }),
      makeIndexEntry('e3', 'Grandchild', { parent_id: 'e2' }),
      makeIndexEntry('e4', 'Sibling'),
    ])

    const wrapper = mountDialog(store.indexEntriesById.get('e1')!)
    const parentPicker = wrapper
      .findAllComponents(IndexEntrySearchInputStub)
      .find((picker) => picker.props('excludedIds')?.has('e1'))

    expect(parentPicker?.props('excludedIds')).toEqual(new Set(['e1', 'e2', 'e3']))
  })

  it('renders a validation error and stays open when the write is rejected', async () => {
    const store = await loadDraftIndex([makeIndexEntry('e1', 'Term')])
    mockPut.mockResolvedValue({ ok: false, errors: { term: 'Term is required.' } })

    const wrapper = mountDialog(store.indexEntriesById.get('e1')!)
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Term is required.'))
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})
