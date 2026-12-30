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

import EditRuleDialog from '@/components/systems/EditRuleDialog.vue'
import { useContentStore } from '@/stores/content'
import { useCacheStore } from '@/stores/cacheStore'
import { useOnline } from '@/composables/useOnline'
import type { ModulePermissions, Rule } from '@/types/domain'
import { dialogStubs } from './helpers/dialogStubs'
import { contentSource, makeRule } from './helpers/fakeContentSource'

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

describe('EditRuleDialog', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('drives the mutation seam and keeps the live Rule and the saved copy in step', async () => {
    const store = await loadDraftRules([
      makeRule('r1', { title: 'Old title', content: 'old\ntext' }),
    ])
    const rule = store.rulesById.get('r1')!
    contentSource.respondTo('put', '/systems/sys1/modules/mod1/rules/r1', {
      ok: true,
      data: { data: makeRule('r1', { title: 'New title', content: 'new\ntext' }) },
    })

    const wrapper = mountDialog(rule)
    expect((wrapper.find('#rule-content').element as HTMLTextAreaElement).value).toBe('old\ntext')
    await wrapper.find('#rule-title').setValue('New title')
    await wrapper.find('#rule-content').setValue('new\ntext')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.emitted('update:open')).toContainEqual([false]))

    const write = contentSource.writes('put')[0]!
    expect(write.url).toBe('/systems/sys1/modules/mod1/rules/r1')
    expect(write.body).toEqual({
      number: '1.r1',
      title: 'New title',
      content: 'new\ntext',
      parent_id: null,
      sort_order: 0,
    })
    expect((write.body as { content: string }).content).not.toContain('<br>')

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
    expect(saved?.items[0]).toMatchObject({ title: 'New title', content: 'new\ntext' })
  })

  it('shows legacy <br> text literally instead of rewriting it on display', async () => {
    const store = await loadDraftRules([
      makeRule('r1', { title: 'Legacy title', content: 'line1<br>line2' }),
    ])
    const wrapper = mountDialog(store.rulesById.get('r1')!)

    expect((wrapper.find('#rule-content').element as HTMLTextAreaElement).value).toBe(
      'line1<br>line2',
    )
  })

  it('sends every Rule field including the full selectable parent id', async () => {
    const store = await loadDraftRules([
      makeRule('r1', { number: '1', title: 'Parent' }),
      makeRule('r2', { number: '1.1', title: 'Child', parent_id: 'r1', content: 'Child content.' }),
    ])
    const rule = store.rulesById.get('r2')!
    contentSource.respondTo('put', '/systems/sys1/modules/mod1/rules/r2', {
      ok: true,
      data: { data: makeRule('r2', { title: 'Edited child', parent_id: 'r1' }) },
    })

    const wrapper = mountDialog(rule)
    await wrapper.find('#rule-title').setValue('Edited child')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.emitted('update:open')).toContainEqual([false]))

    expect(contentSource.writes('put')[0]?.body).toEqual({
      number: '1.1',
      title: 'Edited child',
      content: 'Child content.',
      parent_id: 'r1',
      sort_order: 0,
    })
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

  it('shows amendment form and base errors in the banner instead of the content field', async () => {
    const store = await loadDraftRules(
      [makeRule('r1', { rule_id: 'r1', content: 'shared\ntext' })],
      { 'content.view_released': true, 'version.amend_latest': true },
    )
    contentSource.seedManifest({ moduleId: 'mod1', versionId: 'v1', revision: 3 })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      versionId: 'v1',
      items: [makeRule('snap1', { id: 'snap1', rule_id: 'r1', content: 'shared\ntext' })],
    })
    await store.fetchManifest('sys1')
    contentSource.respondTo('put', '/systems/sys1/modules/mod1/rules/r1', {
      ok: true,
      data: { data: makeRule('r1', { content: 'updated\ntext' }) },
    })
    contentSource.respondTo('patch', '/systems/sys1/modules/mod1/versions/v1/amend', {
      ok: false,
      errors: { form: 'Could not amend the release.', base: 'The release changed.' },
    })

    const wrapper = mountDialog(store.rulesById.get('r1')!)
    await vi.waitFor(() => expect(wrapper.find('[role="checkbox"]').exists()).toBe(true))
    await wrapper.find('[role="checkbox"]').trigger('click')
    await wrapper.find('#rule-content').setValue('updated\ntext')
    await wrapper.find('form').trigger('submit')

    await vi.waitFor(() =>
      expect(wrapper.find('[data-test="dialog-form-error"]').text()).toContain(
        'Could not amend the release.',
      ),
    )
    expect(wrapper.find('[data-test="dialog-form-error"]').text()).toContain(
      'The release changed.',
    )
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })

  it('keeps amendment content errors mapped to the content field', async () => {
    const store = await loadDraftRules(
      [makeRule('r1', { rule_id: 'r1', content: 'shared\ntext' })],
      { 'content.view_released': true, 'version.amend_latest': true },
    )
    contentSource.seedManifest({ moduleId: 'mod1', versionId: 'v1', revision: 3 })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      versionId: 'v1',
      items: [makeRule('snap1', { id: 'snap1', rule_id: 'r1', content: 'shared\ntext' })],
    })
    await store.fetchManifest('sys1')
    contentSource.respondTo('put', '/systems/sys1/modules/mod1/rules/r1', {
      ok: true,
      data: { data: makeRule('r1', { content: 'updated\ntext' }) },
    })
    contentSource.respondTo('patch', '/systems/sys1/modules/mod1/versions/v1/amend', {
      ok: false,
      errors: { content: 'Released content is invalid.' },
    })

    const wrapper = mountDialog(store.rulesById.get('r1')!)
    await vi.waitFor(() => expect(wrapper.find('[role="checkbox"]').exists()).toBe(true))
    await wrapper.find('[role="checkbox"]').trigger('click')
    await wrapper.find('#rule-content').setValue('updated\ntext')
    await wrapper.find('form').trigger('submit')

    await vi.waitFor(() => expect(wrapper.text()).toContain('Released content is invalid.'))
    expect(wrapper.find('[data-test="dialog-form-error"]').exists()).toBe(false)
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})
