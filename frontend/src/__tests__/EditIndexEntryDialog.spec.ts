import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useApi: vi.fn(() => contentSource.api()) }
})

vi.mock('@/stores/cacheStore', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useCacheStore: vi.fn(() => contentSource.cacheStore()) }
})

import EditIndexEntryDialog from '@/components/systems/EditIndexEntryDialog.vue'
import DiscardChangesDialog from '@/components/DiscardChangesDialog.vue'
import { useContentStore } from '@/stores/content'
import { useCacheStore } from '@/stores/cacheStore'
import { useShortcutStore } from '@/stores/shortcut'
import { useOnline } from '@/composables/useOnline'
import type { IndexEntry } from '@/types/domain'
import { dialogStubs } from './helpers/dialogStubs'
import { contentSource, makeIndexEntry, makeRule } from './helpers/fakeContentSource'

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
  await contentSource.seedSystem({
    modules: [
      {
        id: 'mod1',
        permissions: { 'content.view_draft': true, 'content.edit': true },
      },
    ],
  })
  contentSource.seedSavedCopy({
    source: 'draft',
    kind: 'rules',
    items: [makeRule('r1')],
  })
  contentSource.seedSavedCopy({ source: 'draft', kind: 'index', items: entries })
  const store = useContentStore()
  await Promise.all([
    store.fetchRules('sys1', 'mod1'),
    store.fetchIndexEntries('sys1', 'mod1'),
  ])
  return store
}

describe('EditIndexEntryDialog', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('drives the mutation seam and keeps the live entry and the saved copy in step', async () => {
    const store = await loadDraftIndex([makeIndexEntry('e1', { term: 'Old term' })])
    const entry = store.indexEntriesById.get('e1')!
    contentSource.respondTo('put', '/systems/sys1/modules/mod1/index-entries/e1', {
      ok: true,
      data: { data: makeIndexEntry('e1', { term: 'New term' }) },
    })

    const wrapper = mountDialog(entry)
    await wrapper.find('#entry-term').setValue('New term')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.emitted('update:open')).toContainEqual([false]))

    const write = contentSource.writes('put')[0]!
    expect(write.url).toBe('/systems/sys1/modules/mod1/index-entries/e1')
    expect(write.body).toEqual({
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

  it('sends every index entry field including parent, notes, and both relation lists', async () => {
    const store = await loadDraftIndex([
      makeIndexEntry('e1', { term: 'Parent' }),
      makeIndexEntry('e2', {
        term: 'Child',
        definition: 'Child definition.',
        notes: 'Existing notes.',
        parent_id: 'e1',
        relations: { rule_refs: ['A.1'], see_also: ['Parent'] },
      }),
    ])
    const entry = store.indexEntriesById.get('e2')!
    contentSource.respondTo('put', '/systems/sys1/modules/mod1/index-entries/e2', {
      ok: true,
      data: { data: makeIndexEntry('e2', { definition: 'Edited definition.' }) },
    })

    const wrapper = mountDialog(entry)
    await wrapper.find('#entry-definition').setValue('Edited definition.')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.emitted('update:open')).toContainEqual([false]))

    expect(contentSource.writes('put')[0]?.body).toEqual({
      term: 'Child',
      definition: 'Edited definition.',
      notes: 'Existing notes.',
      parent_id: 'e1',
      relations: { rule_refs: ['A.1'], see_also: ['Parent'] },
    })
  })

  it('excludes the edited entry and its descendants from the parent picker', async () => {
    const store = await loadDraftIndex([
      makeIndexEntry('e1', { term: 'Parent' }),
      makeIndexEntry('e2', { term: 'Child', parent_id: 'e1' }),
      makeIndexEntry('e3', { term: 'Grandchild', parent_id: 'e2' }),
      makeIndexEntry('e4', { term: 'Sibling' }),
    ])

    const wrapper = mountDialog(store.indexEntriesById.get('e1')!)
    const parentPicker = wrapper
      .findAllComponents(IndexEntrySearchInputStub)
      .find((picker) => picker.props('excludedIds')?.has('e1'))

    expect(parentPicker?.props('excludedIds')).toEqual(new Set(['e1', 'e2', 'e3']))
  })

  it('renders a validation error and stays open when the write is rejected', async () => {
    const store = await loadDraftIndex([makeIndexEntry('e1', { term: 'Term' })])
    contentSource.respondTo('put', '/systems/sys1/modules/mod1/index-entries/e1', {
      ok: false,
      errors: { term: 'Term is required.' },
    })

    const wrapper = mountDialog(store.indexEntriesById.get('e1')!)
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Term is required.'))
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })

  it('shows a nested rule_refs validation error under the rule references field', async () => {
    const store = await loadDraftIndex([makeIndexEntry('e1', { term: 'Term' })])
    const message =
      'Rule range "1.2-1.1" is reversed: 1.2 comes after 1.1 in document order.'
    contentSource.respondTo('put', '/systems/sys1/modules/mod1/index-entries/e1', {
      ok: false,
      errors: { 'relations.rule_refs.1': message },
    })

    const wrapper = mountDialog(store.indexEntriesById.get('e1')!)
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.text()).toContain(message))
    expect(wrapper.find('[data-test="dialog-form-error"]').exists()).toBe(false)
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })

  it('blocks global shortcuts while open', async () => {
    const store = await loadDraftIndex([makeIndexEntry('e1', { term: 'Term' })])
    const shortcutStore = useShortcutStore()

    const wrapper = mountDialog(store.indexEntriesById.get('e1')!)
    expect(shortcutStore.modalCount).toBe(1)

    await wrapper.setProps({ open: false })
    expect(shortcutStore.modalCount).toBe(0)
  })

  it('shows the read-only notice, disables Save, and never writes while offline or signed out', async () => {
    const store = await loadDraftIndex([makeIndexEntry('e1', { term: 'Term' })])
    store.setLocalReader(true)
    const updateIndexEntry = vi.spyOn(store, 'updateIndexEntry')
    const wrapper = mountDialog(store.indexEntriesById.get('e1')!)

    expect(wrapper.text()).toContain(
      'You are offline or signed out. Your changes are kept in this window and have not been saved. Reconnect, then save.',
    )
    const save = wrapper.findAll('button').find((button) => button.text().trim() === 'Save')
    expect(save!.attributes('disabled')).toBeDefined()

    await wrapper.find('#entry-term').setValue('Offline term')
    await wrapper.find('form').trigger('submit')

    expect(updateIndexEntry).not.toHaveBeenCalled()
    expect(contentSource.writes('put')).toHaveLength(0)
  })

  it('shows non-field form and base errors and stays open when the write fails', async () => {
    const store = await loadDraftIndex([makeIndexEntry('e1', { term: 'Term' })])
    contentSource.respondTo('put', '/systems/sys1/modules/mod1/index-entries/e1', {
      ok: false,
      errors: { form: 'Could not save the entry.', base: 'The draft changed.' },
    })

    const wrapper = mountDialog(store.indexEntriesById.get('e1')!)
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Could not save the entry.'))
    expect(wrapper.text()).toContain('The draft changed.')
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })

  it('resets the form to the stored entry each time it opens', async () => {
    const store = await loadDraftIndex([
      makeIndexEntry('e1', { term: 'Stored term', definition: 'Stored definition.' }),
    ])
    const wrapper = mountDialog(store.indexEntriesById.get('e1')!)

    await wrapper.find('#entry-term').setValue('Unsaved term')
    await wrapper.setProps({ open: false })
    await wrapper.setProps({ open: true })

    expect((wrapper.find('#entry-term').element as HTMLInputElement).value).toBe('Stored term')
    expect((wrapper.find('#entry-definition').element as HTMLTextAreaElement).value).toBe(
      'Stored definition.',
    )
  })

  it('asks for confirmation before closing a dirty form and closes after discard', async () => {
    const store = await loadDraftIndex([makeIndexEntry('e1', { term: 'Term' })])
    const wrapper = mountDialog(store.indexEntriesById.get('e1')!)

    await wrapper.find('#entry-term').setValue('Changed term')
    const cancel = wrapper.findAll('button').find((button) => button.text().trim() === 'Cancel')
    await cancel!.trigger('click')

    expect(wrapper.emitted('update:open')).toBeUndefined()
    const confirmation = wrapper.findComponent(DiscardChangesDialog)
    expect(confirmation.props('open')).toBe(true)

    confirmation.vm.$emit('confirm')
    await vi.waitFor(() => expect(wrapper.emitted('update:open')).toContainEqual([false]))
  })
})
