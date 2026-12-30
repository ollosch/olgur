import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => (await import('./helpers/fakeContentSourceMocks')).useApiMock())

vi.mock('@/stores/cacheStore', async () => (await import('./helpers/fakeContentSourceMocks')).cacheStoreMock())

import CreateRuleDialog from '@/components/systems/CreateRuleDialog.vue'
import DiscardChangesDialog from '@/components/DiscardChangesDialog.vue'
import { useContentStore } from '@/stores/content'
import { useCacheStore } from '@/stores/cacheStore'
import { useOnline } from '@/composables/useOnline'
import type { ModulePermissions, Rule } from '@/types/domain'
import { dialogStubs } from './helpers/dialogStubs'
import { contentSource, makeRule } from './helpers/fakeContentSource'

function makeRuleSearchStub(pickRule: Rule | null) {
  return defineComponent({
    name: 'RuleSearchInput',
    props: {
      moduleId: { type: String, required: true },
      excludedIds: { type: Set, default: undefined },
    },
    emits: ['select'],
    setup(_, { emit }) {
      return {
        pick: () => {
          if (pickRule) emit('select', pickRule)
        },
      }
    },
    template:
      '<button type="button" data-test="pick-parent" @click.stop="pick">Search rules</button>',
  })
}

const RuleContentStub = defineComponent({
  name: 'RuleContent',
  props: { content: { type: String, required: true } },
  template: '<span>{{ content }}</span>',
})

function mountDialog(options: {
  moduleId?: string
  defaultParentId: string | null
  pickRule?: Rule | null
}) {
  return mount(CreateRuleDialog, {
    props: {
      open: true,
      moduleId: options.moduleId ?? 'mod1',
      defaultParentId: options.defaultParentId,
    },
    global: {
      stubs: {
        ...dialogStubs(),
        RuleSearchInput: makeRuleSearchStub(options.pickRule ?? null),
        RuleContent: RuleContentStub,
      },
    },
  })
}

async function loadDraftRules(
  rules: Rule[],
  permissions: Partial<ModulePermissions> = {},
): Promise<ReturnType<typeof useContentStore>> {
  await contentSource.seedSystem({
    modules: [
      {
        id: 'mod1',
        permissions: { 'content.view_draft': true, 'content.edit': true, ...permissions },
      },
    ],
  })
  contentSource.seedSavedCopy({ source: 'draft', kind: 'rules', items: rules })
  const store = useContentStore()
  await store.fetchRules('sys1', 'mod1')
  return store
}

describe('CreateRuleDialog', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('creates a child under the default parent with the next sibling sort_order', async () => {
    const store = await loadDraftRules([
      makeRule('r1', { number: '1', title: 'Parent', sort_order: 0 }),
      makeRule('r2', { number: '1.1', title: 'Child A', parent_id: 'r1', sort_order: 2 }),
      makeRule('r3', { number: '1.2', title: 'Child B', parent_id: 'r1', sort_order: 7 }),
    ])
    const created = makeRule('new1', {
      module_id: 'mod1',
      number: '1.3',
      title: 'New child',
      content: 'new\ntext',
      parent_id: 'r1',
      sort_order: 8,
    })
    contentSource.respondTo('post', '/systems/sys1/modules/mod1/rules', {
      ok: true,
      data: { data: created },
    })

    const wrapper = mountDialog({ defaultParentId: 'r1' })
    expect(wrapper.text()).toContain('Parent')
    expect(wrapper.find('[data-test="pick-parent"]').exists()).toBe(false)

    await wrapper.find('#rule-number').setValue('1.3')
    await wrapper.find('#rule-title').setValue('New child')
    await wrapper.find('#rule-content').setValue('new\r\ntext')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.emitted('update:open')).toContainEqual([false]))

    expect(contentSource.writes('post')).toEqual([
      {
        method: 'post',
        url: '/systems/sys1/modules/mod1/rules',
        body: {
          number: '1.3',
          title: 'New child',
          content: 'new\ntext',
          parent_id: 'r1',
          sort_order: 8,
        },
        config: undefined,
      },
    ])
    expect(wrapper.emitted('created')).toEqual([[created]])
    expect(store.rulesById.get('new1')).toMatchObject({
      parent_id: 'r1',
      sort_order: 8,
      title: 'New child',
    })
    const saved = await useCacheStore().getCachedSourceContent<Rule>(
      'sys1',
      'mod1',
      'draft',
      'rules',
    )
    expect(saved?.items.map((rule) => rule.id)).toEqual(['r1', 'r2', 'r3', 'new1'])
  })

  it('defaults to a root Rule with sort_order 0 when no siblings exist', async () => {
    const store = await loadDraftRules([])
    const created = makeRule('new1', {
      module_id: 'mod1',
      number: '1',
      title: 'First root',
      content: 'root content',
      parent_id: null,
      sort_order: 0,
    })
    contentSource.respondTo('post', '/systems/sys1/modules/mod1/rules', {
      ok: true,
      data: { data: created },
    })

    const wrapper = mountDialog({ defaultParentId: null })
    expect(wrapper.find('[data-test="pick-parent"]').exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'RuleSearchInput' }).props('excludedIds')).toEqual(
      new Set(),
    )

    await wrapper.find('#rule-number').setValue('1')
    await wrapper.find('#rule-title').setValue('First root')
    await wrapper.find('#rule-content').setValue('root content')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.emitted('update:open')).toContainEqual([false]))

    expect(contentSource.writes('post')[0]?.body).toEqual({
      number: '1',
      title: 'First root',
      content: 'root content',
      parent_id: null,
      sort_order: 0,
    })
    expect(wrapper.emitted('created')).toEqual([[created]])
    expect(store.rulesById.get('new1')).toBeDefined()
  })

  it('clears and changes the parent and computes sort_order for the chosen parent and root', async () => {
    await loadDraftRules([
      makeRule('r1', { number: '1', title: 'Parent', sort_order: 0 }),
      makeRule('r2', { number: '1.1', title: 'Child', parent_id: 'r1', sort_order: 5 }),
      makeRule('r4', { number: '1.1.1', title: 'Grandchild', parent_id: 'r2', sort_order: 5 }),
      makeRule('r3', { number: '2', title: 'Root sibling', sort_order: 10 }),
    ])
    contentSource.respondTo('post', '/systems/sys1/modules/mod1/rules', {
      ok: true,
      data: { data: makeRule('new1', { parent_id: 'r2', sort_order: 6 }) },
    })

    const wrapper = mountDialog({ defaultParentId: 'r1', pickRule: null })
    await wrapper.find('button[title="Clear parent"]').trigger('click')
    expect(wrapper.find('[data-test="pick-parent"]').exists()).toBe(true)

    // Re-pick a parent through the shared search input.
    await wrapper.find('#rule-number').setValue('1.1.1')
    await wrapper.find('#rule-title').setValue('Grandchild')
    const picked = mountDialog({
      defaultParentId: null,
      pickRule: makeRule('r2', { number: '1.1', title: 'Child', parent_id: 'r1' }),
    })
    await picked.find('[data-test="pick-parent"]').trigger('click')
    expect(picked.text()).toContain('Child')

    await picked.find('#rule-number').setValue('1.1.1')
    await picked.find('#rule-title').setValue('Grandchild')
    await picked.find('#rule-content').setValue('body')
    await picked.find('form').trigger('submit')
    await vi.waitFor(() => expect(picked.emitted('update:open')).toContainEqual([false]))
    expect(contentSource.writes('post')[0]?.body).toMatchObject({
      parent_id: 'r2',
      sort_order: 6,
    })

    contentSource.respondTo('post', '/systems/sys1/modules/mod1/rules', {
      ok: true,
      data: { data: makeRule('new2', { parent_id: null, sort_order: 11 }) },
    })
    await wrapper.find('#rule-number').setValue('3')
    await wrapper.find('#rule-title').setValue('New root')
    await wrapper.find('#rule-content').setValue('body')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.emitted('update:open')).toContainEqual([false]))
    expect(contentSource.writes('post')[1]?.body).toMatchObject({
      parent_id: null,
      sort_order: 11,
    })
  })

  it('shows field and form validation errors and keeps the dialog open', async () => {
    await loadDraftRules([])
    contentSource.respondTo('post', '/systems/sys1/modules/mod1/rules', {
      ok: false,
      errors: {
        number: 'Number is required.',
        content: 'Content is required.',
        form: 'Could not create the rule.',
      },
    })

    const wrapper = mountDialog({ defaultParentId: null })
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Number is required.'))

    expect(wrapper.text()).toContain('Content is required.')
    expect(wrapper.find('[data-test="dialog-form-error"]').text()).toContain(
      'Could not create the rule.',
    )
    expect(wrapper.emitted('created')).toBeUndefined()
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })

  it('asks for discard confirmation before closing a dirty dialog', async () => {
    await loadDraftRules([])
    const wrapper = mountDialog({ defaultParentId: null })
    await wrapper.find('#rule-title').setValue('Unsaved title')

    const cancel = wrapper.findAll('button').find((button) => button.text() === 'Cancel')
    await cancel!.trigger('click')

    expect(wrapper.emitted('update:open')).toBeUndefined()
    const confirmation = wrapper.findComponent(DiscardChangesDialog)
    expect(confirmation.props('open')).toBe(true)

    confirmation.vm.$emit('confirm')
    await vi.waitFor(() => expect(wrapper.emitted('update:open')).toEqual([[false]]))
    expect(contentSource.writes()).toEqual([])
  })

  it('disables submission and shows the shared read-only notice while offline or signed out', async () => {
    await loadDraftRules([])
    useOnline().online.value = false

    const wrapper = mountDialog({ defaultParentId: null })
    expect(wrapper.find('[data-test="dialog-read-only-notice"]').exists()).toBe(true)
    const submit = wrapper.find('button[type="submit"]')
    expect(submit.attributes('disabled')).toBeDefined()

    await wrapper.find('#rule-number').setValue('1')
    await wrapper.find('#rule-title').setValue('Title')
    await wrapper.find('#rule-content').setValue('Content')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.emitted('update:open')).toBeUndefined())
    expect(contentSource.writes()).toEqual([])
  })
})
