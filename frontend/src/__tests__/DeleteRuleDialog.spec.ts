import { describe, it, expect, vi, beforeEach } from 'vitest'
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

import DeleteRuleDialog from '@/components/systems/DeleteRuleDialog.vue'
import { useContentStore } from '@/stores/content'
import type { Rule } from '@/types/domain'
import { dialogStubs } from './helpers/dialogStubs'
import { contentSource, makeRule } from './helpers/fakeContentSource'

function rule(id: string, overrides: Partial<Rule> = {}): Rule {
  return makeRule(id, { module_id: 'mod1', ...overrides })
}

async function mountDialog(rule: Rule, childRules: Rule[] = []) {
  await contentSource.seedSystem({
    modules: [
      {
        id: 'mod1',
        name: 'Core',
        permissions: { 'content.view_draft': true, 'content.edit': true },
      },
    ],
  })
  contentSource.seedDraftContent({ moduleId: 'mod1', rules: [rule, ...childRules] })
  const contentStore = useContentStore()
  await contentStore.fetchRules('sys1', 'mod1')

  const wrapper = mount(DeleteRuleDialog, {
    props: { open: true, rule },
    global: { stubs: dialogStubs() },
  })

  return { wrapper, contentStore }
}

describe('DeleteRuleDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
  })

  it('offers re-parent and recursive modes when the rule has children', async () => {
    const parent = rule('r1')
    const child = rule('r2', { parent_id: 'r1' })
    const { wrapper } = await mountDialog(parent, [child])

    expect(wrapper.find('[role="radio"][value="re_parent"]').exists()).toBe(true)
    expect(wrapper.find('[role="radio"][value="recursive"]').exists()).toBe(true)
  })

  it('hides the mode choice when the rule has no children', async () => {
    const { wrapper } = await mountDialog(rule('r1'))

    expect(wrapper.find('[role="radio"]').exists()).toBe(false)
  })

  it('deletes with the default re_parent mode and emits deleted', async () => {
    const parent = rule('r1')
    const child = rule('r2', { parent_id: 'r1' })
    const { wrapper, contentStore } = await mountDialog(parent, [child])
    const deleteRule = vi
      .spyOn(contentStore, 'deleteRule')
      .mockResolvedValue({ ok: true, data: undefined })

    const deleteButton = wrapper.findAll('button').find((b) => b.text().trim() === 'Delete')
    await deleteButton!.trigger('click')

    expect(deleteRule).toHaveBeenCalledWith('sys1', 'mod1', 'r1', 're_parent')
    expect(wrapper.emitted('deleted')).toHaveLength(1)
    expect(wrapper.emitted('update:open')).toContainEqual([false])
  })

  it('closes through the shared dialog interface on Cancel', async () => {
    const { wrapper } = await mountDialog(rule('r1'))

    const cancelButton = wrapper.findAll('button').find((b) => b.text().trim() === 'Cancel')
    await cancelButton!.trigger('click')

    expect(wrapper.emitted('update:open')).toContainEqual([false])
  })

  it('closes through the shared dialog interface on Escape', async () => {
    const { wrapper } = await mountDialog(rule('r1'))

    wrapper.findComponent({ name: 'Dialog' }).vm.$emit('update:open', false)

    expect(wrapper.emitted('update:open')).toContainEqual([false])
  })

  it('keeps the dialog open when the delete fails', async () => {
    const { wrapper, contentStore } = await mountDialog(rule('r1'))
    vi.spyOn(contentStore, 'deleteRule').mockResolvedValue({ ok: false, errors: { base: 'Nope' } })

    const deleteButton = wrapper.findAll('button').find((b) => b.text().trim() === 'Delete')
    await deleteButton!.trigger('click')

    expect(wrapper.emitted('deleted')).toBeUndefined()
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })

  it('deletes recursively when that mode is selected', async () => {
    const parent = rule('r1')
    const child = rule('r2', { parent_id: 'r1' })
    const { wrapper, contentStore } = await mountDialog(parent, [child])
    const deleteRule = vi
      .spyOn(contentStore, 'deleteRule')
      .mockResolvedValue({ ok: true, data: undefined })

    await wrapper.find('[role="radio"][value="recursive"]').trigger('click')
    const deleteButton = wrapper.findAll('button').find((b) => b.text().trim() === 'Delete')
    await deleteButton!.trigger('click')

    expect(deleteRule).toHaveBeenCalledWith('sys1', 'mod1', 'r1', 'recursive')
  })
})
