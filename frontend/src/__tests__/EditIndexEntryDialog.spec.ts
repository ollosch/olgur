import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => (await import('./helpers/fakeContentSourceMocks')).useApiMock())

vi.mock('@/stores/cacheStore', async () => (await import('./helpers/fakeContentSourceMocks')).cacheStoreMock())

import EditIndexEntryDialog from '@/components/systems/EditIndexEntryDialog.vue'
import { useContentStore } from '@/stores/content'
import { useCacheStore } from '@/stores/cacheStore'
import { useMembershipStore } from '@/stores/membership'
import { useOnline } from '@/composables/useOnline'
import type { IndexEntry } from '@/types/domain'
import { dialogStubs } from './helpers/dialogStubs'
import { contentSource, makeIndexEntry, makeMembership, makeRule } from './helpers/fakeContentSource'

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

  it('normalizes stored rule references into excluded Rule ids for the picker', async () => {
    await contentSource.seedSystem({
      config: { global_rule_numbers: false },
      modules: [
        {
          id: 'core',
          slug: 'asl',
          isCore: true,
          permissions: { 'content.view_draft': true, 'content.edit': true },
        },
        {
          id: 'mod1',
          slug: 'expansion',
          isCore: false,
          permissions: { 'content.view_draft': true, 'content.edit': true },
        },
      ],
    })
    useMembershipStore().setMembership(
      'sys1',
      makeMembership('sys1', { selected_module_id: 'mod1' }),
    )
    const coreRules = [
      makeRule('r1', { module_id: 'core', number: '1.1', sort_order: 0 }),
      makeRule('r2', { module_id: 'core', number: '1.2', sort_order: 1 }),
      makeRule('r3', { module_id: 'core', number: '1.3', sort_order: 2 }),
    ]
    const moduleRules = [
      makeRule('m1', { module_id: 'mod1', number: 'A.1', sort_order: 0 }),
    ]
    const entries = [
      makeIndexEntry('e1', {
        module_id: 'mod1',
        relations: {
          rule_refs: ['core:1.2', 'a.1#Label', 'core:1.1-1.3', 'missing:9.9'],
          see_also: [],
        },
      }),
    ]
    contentSource.seedSavedCopy({ source: 'draft', kind: 'rules', moduleId: 'core', items: coreRules })
    contentSource.seedSavedCopy({ source: 'draft', kind: 'rules', moduleId: 'mod1', items: moduleRules })
    contentSource.seedSavedCopy({ source: 'draft', kind: 'index', moduleId: 'mod1', items: entries })
    const store = useContentStore()
    await Promise.all([
      store.fetchRules('sys1', 'core'),
      store.fetchRules('sys1', 'mod1'),
      store.fetchIndexEntries('sys1', 'mod1'),
    ])

    const wrapper = mountDialog(store.indexEntriesById.get('e1')!)
    const rulePicker = wrapper.findComponent(RuleSearchInputStub)
    expect(rulePicker.props('excludedIds')).toEqual(new Set(['r1', 'r2', 'r3', 'm1']))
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
})
