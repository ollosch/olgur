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

import EditRuleDialog from '@/components/systems/EditRuleDialog.vue'
import DiscardChangesDialog from '@/components/DiscardChangesDialog.vue'
import { useContentStore } from '@/stores/content'
import { useCacheStore } from '@/stores/cacheStore'
import { useShortcutStore } from '@/stores/shortcut'
import { useOnline } from '@/composables/useOnline'
import type { Rule } from '@/types/domain'
import { dialogStubs } from './helpers/dialogStubs'
import {
  makeRule,
  resetIndexedDb,
  seedDraft,
  seedSystem,
  selectSource,
} from './helpers/contentMutationFixtures'

const RuleSearchInputStub = defineComponent({
  name: 'RuleSearchInput',
  props: {
    moduleId: { type: String, required: true },
    excludedIds: { type: Set, default: undefined },
  },
  template: '<div data-test="rule-search" />',
})

const RuleContentStub = defineComponent({
  name: 'RuleContent',
  props: { content: { type: String, required: true } },
  template: '<span>{{ content }}</span>',
})

function mountDialog(rule: Rule) {
  return mount(EditRuleDialog, {
    props: { open: true, rule },
    global: {
      stubs: {
        ...dialogStubs(),
        RuleSearchInput: RuleSearchInputStub,
        RuleContent: RuleContentStub,
      },
    },
  })
}

async function loadDraftRules(rules: Rule[]): Promise<ReturnType<typeof useContentStore>> {
  seedSystem()
  await seedDraft({ rules })
  selectSource('draft')
  const store = useContentStore()
  await store.fetchRules('sys1', 'mod1')
  return store
}

describe('EditRuleDialog', () => {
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

  it('drives the mutation seam and keeps the live Rule and the saved copy in step', async () => {
    const store = await loadDraftRules([
      makeRule('r1', { title: 'Old title', content: 'old<br>text' }),
    ])
    const rule = store.rulesById.get('r1')!
    mockPut.mockResolvedValue({
      ok: true,
      data: { data: makeRule('r1', { title: 'New title', content: 'new<br>text' }) },
    })

    const wrapper = mountDialog(rule)
    await wrapper.find('#rule-title').setValue('New title')
    await wrapper.find('#rule-content').setValue('new\ntext')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.emitted('update:open')).toContainEqual([false]))

    expect(mockPut).toHaveBeenCalledWith('/systems/sys1/modules/mod1/rules/r1', {
      number: '1.r1',
      title: 'New title',
      content: 'new\ntext',
      parent_id: null,
      sort_order: 0,
    })

    // The reader sees display-format line breaks; the saved copy keeps the wire shape.
    expect(store.rulesById.get('r1')).toMatchObject({
      title: 'New title',
      content: 'new\ntext',
    })
    const saved = await useCacheStore().getCachedSourceContent<Rule>(
      'sys1',
      'mod1',
      'draft',
      'rules',
    )
    expect(saved?.items[0]).toMatchObject({ title: 'New title', content: 'new<br>text' })
  })

  it('excludes the edited Rule and its descendants from the parent picker', async () => {
    const store = await loadDraftRules([
      makeRule('r1', { number: '1', title: 'Parent' }),
      makeRule('r2', { number: '1.1', title: 'Child', parent_id: 'r1' }),
      makeRule('r3', { number: '1.1.1', title: 'Grandchild', parent_id: 'r2' }),
      makeRule('r4', { number: '2', title: 'Sibling' }),
    ])

    const wrapper = mountDialog(store.rulesById.get('r1')!)
    const picker = wrapper.findComponent(RuleSearchInputStub)

    expect(picker.props('excludedIds')).toEqual(new Set(['r1', 'r2', 'r3']))
  })

  it('shows the selected parent and clears it back to the search input', async () => {
    const store = await loadDraftRules([
      makeRule('r1', { number: '1', title: 'Child', parent_id: 'r2' }),
      makeRule('r2', { number: '2', title: 'Ancestor' }),
    ])

    const wrapper = mountDialog(store.rulesById.get('r1')!)
    expect(wrapper.text()).toContain('Ancestor')

    const clear = wrapper.find('button[title="Clear parent"]')
    expect(clear.exists()).toBe(true)

    await clear.trigger('click')

    expect(wrapper.text()).not.toContain('Ancestor')
    expect(wrapper.find('button[title="Clear parent"]').exists()).toBe(false)
    expect(wrapper.findComponent(RuleSearchInputStub).exists()).toBe(true)
  })

  it('renders a validation error and stays open when the write is rejected', async () => {
    const store = await loadDraftRules([makeRule('r1')])
    mockPut.mockResolvedValue({ ok: false, errors: { title: 'Title is required.' } })

    const wrapper = mountDialog(store.rulesById.get('r1')!)
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Title is required.'))
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })

  it('blocks global shortcuts while open', async () => {
    const store = await loadDraftRules([makeRule('r1')])
    const shortcutStore = useShortcutStore()

    const wrapper = mountDialog(store.rulesById.get('r1')!)
    expect(shortcutStore.modalCount).toBe(1)

    await wrapper.setProps({ open: false })
    expect(shortcutStore.modalCount).toBe(0)
  })

  it('asks for confirmation before closing a dirty form and closes after discard', async () => {
    const store = await loadDraftRules([makeRule('r1')])
    const wrapper = mountDialog(store.rulesById.get('r1')!)

    await wrapper.find('#rule-title').setValue('Changed title')
    const cancel = wrapper.findAll('button').find((button) => button.text().trim() === 'Cancel')
    await cancel!.trigger('click')

    expect(wrapper.emitted('update:open')).toBeUndefined()
    const confirmation = wrapper.findComponent(DiscardChangesDialog)
    expect(confirmation.props('open')).toBe(true)

    confirmation.vm.$emit('confirm')
    await vi.waitFor(() => expect(wrapper.emitted('update:open')).toContainEqual([false]))
  })
})
