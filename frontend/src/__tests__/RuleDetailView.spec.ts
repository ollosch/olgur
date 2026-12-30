import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useApi: vi.fn(() => contentSource.api()) }
})

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>()
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { ...actual, request: contentSource.request }
})

vi.mock('@/stores/cacheStore', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useCacheStore: vi.fn(() => contentSource.cacheStore()) }
})

import RuleDetailView from '@/views/RuleDetailView.vue'
import { useContentStore } from '@/stores/content'
import { useMembershipStore } from '@/stores/membership'
import { useOnline } from '@/composables/useOnline'
import { contentSource, makeMembership, makeRule } from './helpers/fakeContentSource'
import type { ModulePermissions, Rule } from '@/types/domain'

const draftReader: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.view_released': false,
}

const modules = [{ id: 'core', permissions: draftReader, isCore: true, sortOrder: 0 }]

function makeRuleFixture(
  id: string,
  number: string,
  title: string,
  overrides: Partial<Rule> = {},
): Rule {
  return makeRule(id, {
    module_id: 'core',
    number,
    title,
    content: `${title} body`,
    ...overrides,
  })
}

async function mountAtRule(ruleId: string, tocDepth: number) {
  await contentSource.seedSystem({
    modules,
    config: { global_rule_numbers: false, toc_depth: tocDepth },
  })
  useMembershipStore().setMembership('sys1', makeMembership('sys1', { selected_module_id: 'core' }))

  contentSource.seedDraftContent({
    moduleId: 'core',
    rules: [
      makeRuleFixture('root', '1', 'Root Chapter', { content: 'Root body', sort_order: 0 }),
      makeRuleFixture('child', '1.1', 'Child Chapter', {
        parent_id: 'root',
        content: 'Child body',
        sort_order: 0,
      }),
      makeRuleFixture('leaf', '1.1.1', 'Leaf Rule', {
        parent_id: 'child',
        content: 'Leaf body',
        sort_order: 0,
      }),
    ],
  })

  const contentStore = useContentStore()
  await Promise.all([
    contentStore.fetchRules('sys1', 'core'),
    contentStore.fetchIndexEntries('sys1', 'core'),
  ])

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      {
        path: '/systems/:systemId',
        name: 'system',
        component: { template: '<div />' },
      },
      {
        path: '/systems/:systemId/rule/:ruleId',
        name: 'system-rule',
        component: RuleDetailView,
      },
    ],
  })
  await router.push(`/systems/sys1/rule/${ruleId}`)
  await router.isReady()

  const wrapper = mount(RuleDetailView, { global: { plugins: [router] } })
  await flushPromises()

  return { wrapper, router }
}

describe('RuleDetailView TOC depth', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
    Element.prototype.scrollTo = vi.fn()
  })

  it('toc_depth 0 shows one level of child titles at the root and full content below it', async () => {
    const { wrapper, router } = await mountAtRule('root', 0)

    expect(wrapper.text()).toContain('Child Chapter')
    expect(wrapper.text()).toContain('1.1')
    expect(wrapper.text()).not.toContain('Root body')
    expect(wrapper.text()).not.toContain('Leaf Rule')

    await router.push('/systems/sys1/rule/child')
    await flushPromises()

    expect(wrapper.text()).toContain('Child body')
    expect(wrapper.text()).toContain('Leaf Rule')
    expect(wrapper.text()).toContain('Leaf body')

    await router.push('/systems/sys1/rule/leaf')
    await flushPromises()

    expect(wrapper.text()).toContain('Leaf Rule')
    expect(wrapper.text()).toContain('Leaf body')
  })

  it('toc_depth 1 shows two levels of titles before full content', async () => {
    const { wrapper, router } = await mountAtRule('root', 1)

    expect(wrapper.text()).toContain('Child Chapter')
    expect(wrapper.text()).not.toContain('Root body')
    expect(wrapper.text()).not.toContain('Leaf Rule')

    await router.push('/systems/sys1/rule/child')
    await flushPromises()

    expect(wrapper.text()).toContain('Leaf Rule')
    expect(wrapper.text()).not.toContain('Child body')
    expect(wrapper.text()).not.toContain('Leaf body')

    await router.push('/systems/sys1/rule/leaf')
    await flushPromises()

    expect(wrapper.text()).toContain('Leaf Rule')
    expect(wrapper.text()).toContain('Leaf body')
  })

})
